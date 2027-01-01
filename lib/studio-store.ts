import { countChanges, diffStudio, type StudioChanges, type StudioState } from "@/lib/studio-changes";

/**
 * Nothing of the batch was saved when it is not `saved`:
 * - `conflict`: another device changed the same data;
 * - `full`: no seat or makeup credit left for it (taken on another device, or
 *   the screen was out of date);
 * - `limit`: the account reached a record cap (`ACCOUNT_LIMITS`);
 * - `invalid`: the server did not accept the data;
 * - `busy`: the account sent more saves than `SAVE_RATE` allows in a minute;
 * - `signed-out`: this browser is no longer signed in to the account of the screen.
 */
export type SaveResult = "saved" | "conflict" | "full" | "limit" | "invalid" | "busy" | "signed-out";

/** Why the first batch in line is waiting. All of these pass with time, so it is sent again. */
export type SaveFailure = "network" | "busy" | "signed-out";

/** Why the last refused batch was not saved. Sending it again would get the same answer. */
export type Refusal = Exclude<SaveResult, "saved" | SaveFailure>;

/** Where each change goes. In the app it is the `saveChanges` Server Action. */
export type SaveChanges = (changes: StudioChanges) => Promise<SaveResult | void>;

/** Reads what is saved now, or `null` when it cannot be shown on this screen. */
export type LoadStudio = () => Promise<StudioState | null>;

export type SyncStatus = {
  /** There is something not saved yet: on its way or waiting for another try. */
  saving: boolean;
  /** The first batch was not saved and waits for the next try. */
  failed: SaveFailure | null;
  /** It failed `STUCK_AFTER` times in a row: it may not be the connection. */
  stuck: boolean;
  refused: Refusal | null;
};

/** Waits between tries of a batch that failed (the last one repeats). */
export const RETRY_DELAYS_MS = [1_000, 2_000, 5_000, 10_000, 30_000] as const;
export const STUCK_AFTER = 5;
/** Reading again brings the whole account, so coming back to the tab reads at most this often. */
export const RELOAD_EVERY_MS = 10_000;

const IDLE: SyncStatus = { saving: false, failed: null, stuck: false, refused: null };

const waits = (result: SaveResult | void): result is "busy" | "signed-out" =>
  result === "busy" || result === "signed-out";

/**
 * The account's data in memory, saved in the background. `update` changes the
 * screen at once and sends only what changed; saves go one after another, in
 * the order they happened, so a later change never lands before an earlier one.
 *
 * A batch that fails (no signal, for example) stays first in line and is sent
 * again, by itself or with `retryNow`; the next ones wait for it. Sending twice a
 * batch the server had already saved is safe: rows go by id, and the merge with
 * `before` sees they are the same. It lives only in memory: `saving` stays on
 * while something is left, and the screen warns before the tab is closed.
 */
export const createStudioStore = (initial: StudioState, save: SaveChanges, load?: LoadStudio) => {
  let state = initial;
  let status = IDLE;
  const queue: StudioChanges[] = [];
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let sending = false;
  let sent: Promise<void> = Promise.resolve();
  /** Open forms with a draft based on the current data (see `hold`). */
  const held = new Set<string>();
  /** Which of them have something typed that is not in the data yet (see `markDraft`). */
  const drafts = new Set<string>();
  /**
   * What is typed in each open form, by form and field. The router throws away the screens
   * visited longest ago, with their state; this lives above the routes, and only in memory.
   */
  const kept = new Map<string, Map<string, unknown>>();
  let reading = false;
  let lastRead = Date.now();
  const listeners = new Set<() => void>();

  const notify = () => listeners.forEach((listener) => listener());

  const setStatus = (change: Partial<SyncStatus>) => {
    const next = { ...status, ...change };
    if ((Object.keys(next) as (keyof SyncStatus)[]).every((key) => next[key] === status[key])) return;
    status = next;
    notify();
  };

  const retryLater = (failed: SaveFailure) => {
    failures += 1;
    setStatus({ failed, stuck: failed === "network" && failures >= STUCK_AFTER });
    timer = setTimeout(retryNow, RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length) - 1]);
  };

  const sendAll = async () => {
    // never inside the click (or the `flushSync`) that made the change
    await null;
    while (queue.length > 0) {
      let result: SaveResult | void;
      try {
        result = await save(queue[0]);
      } catch (error) {
        console.error(error);
        sending = false;
        return retryLater("network");
      }
      if (waits(result)) {
        sending = false;
        return retryLater(result);
      }
      queue.shift();
      failures = 0;
      setStatus({
        saving: queue.length > 0,
        failed: null,
        stuck: false,
        ...(result && result !== "saved" ? { refused: result } : {}),
      });
    }
    sending = false;
  };

  const drain = () => {
    if (sending) return;
    sending = true;
    sent = sendAll();
  };

  /** Sends what is waiting now (the button, or the connection is back). */
  function retryNow() {
    clearTimeout(timer);
    timer = undefined;
    drain();
  }

  const update = (change: (current: StudioState) => StudioState) => {
    const next = change(state);
    const changes = diffStudio(state, next);
    state = next;
    notify();
    if (countChanges(changes) === 0) return;
    queue.push(changes);
    setStatus({ saving: true });
    if (timer === undefined) drain();
  };

  /**
   * What is on screen may be replaced: nothing is waiting to be saved, no refused
   * change is still there to be copied and no form has a draft based on it.
   */
  const canReload = () => queue.length === 0 && !status.refused && held.size === 0;

  /** Brings what other devices saved, when that loses nothing of this screen. */
  const reload = async () => {
    if (!load || reading || !canReload() || Date.now() - lastRead < RELOAD_EVERY_MS) return;
    reading = true;
    const before = state;
    try {
      const saved = await load();
      // something changed here while reading: what came may not have it
      if (!saved || state !== before || !canReload()) return;
      state = saved;
      notify();
    } catch {
      // without connection the screen keeps what it has; the next return tries again
    } finally {
      reading = false;
      lastRead = Date.now();
    }
  };

  const setDraft = (name: string, dirty: boolean) => {
    if (drafts.has(name) === dirty) return;
    if (dirty) drafts.add(name);
    else drafts.delete(name);
    notify();
  };

  return {
    getState: () => state,
    getStatus: () => status,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    update,
    retryNow,
    reload,
    /** While a form called `name` is open with a draft, `reload` does not change the data under it. */
    hold: (name: string, open: boolean) => {
      if (open) held.add(name);
      else {
        // closed (saved or given up): what was typed goes with it
        if (held.delete(name)) kept.delete(name);
        setDraft(name, false);
      }
    },
    /** Keeps the value of a field of the form called `name`, for when its screen is built again. */
    keep: (name: string, field: string, value: unknown) => {
      const fields = kept.get(name) ?? new Map<string, unknown>();
      kept.set(name, fields.set(field, value));
    },
    isKept: (name: string, field: string) => kept.get(name)?.has(field) ?? false,
    getKept: (name: string, field: string) => kept.get(name)?.get(field),
    /** Forgets what was typed in the form called `name`, when another takes its place. */
    forget: (name: string) => {
      kept.delete(name);
    },
    /** The form called `name` has something typed that closing the tab would lose. */
    markDraft: setDraft,
    hasDraft: () => drafts.size > 0,
    /** Resolves when every change made so far has been saved, or is waiting for another try. */
    flush: async () => {
      while (sending) await sent;
    },
  };
};

export type StudioStore = ReturnType<typeof createStudioStore>;
