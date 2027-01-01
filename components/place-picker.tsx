import { useId, type RefObject } from "react";
import { Field } from "@/components/field";
import { CARD, INPUT_CLASS } from "@/components/form-styles";
import { Option } from "@/components/option";
import { useKeptState } from "@/hooks/use-studio";
import { openingOf, openingsFor, type Duration, type Opening } from "@/lib/appointments";
import { formatMinutes } from "@/lib/settings";
import { minutesToTime } from "@/lib/slots";
import type { Appointment, DateKey, Professional } from "@/types/pilates";

const MAX_OPENINGS = 8;

/** O lugar escolhido. `search` marca o que veio sozinho: vale só para aquele serviço e dia. */
type Wanted = { professionalId: string; start: number; search?: string };

type Search = {
  /** Quanto dura o que vai ser marcado, e a pausa dele. */
  duration: Duration;
  date: DateKey;
  items: Appointment[];
  professionals: Professional[];
  /** Minutos de agora quando o dia é hoje: não oferece hora que já passou. */
  now: number | null;
  /** O lugar que já vem escolhido. */
  from: { professionalId: string; start: number } | null;
};

/**
 * O lugar que já vem escolhido pode ficar no meio de um espaço livre (quem é o segundo da
 * fila, a hora atual de quem vai mudar). `null` se não cabe nele ou se já é o começo.
 */
const middleOpening = ({ professionalId, start }: { professionalId: string; start: number }, found: Opening[]) => {
  const around = found.find(
    (o) => o.professional.id === professionalId && o.start < start && start <= o.start + o.rest,
  );
  return around ? { professional: around.professional, start, rest: around.start + around.rest - start } : null;
};

/** O lugar escolhido para um atendimento: um espaço livre do dia ou outro horário. */
export const usePlace = ({ duration, date, items, professionals, now, from }: Search) => {
  const [wanted, setWanted] = useKeptState<Wanted | null>("appointment", "place", from);
  const [typing, setTyping] = useKeptState("appointment", "typing", false);
  const [pickedPro, setOtherPro] = useKeptState<string | null>("appointment", "otherPro", null);
  const [otherStart, setOtherStart] = useKeptState("appointment", "otherStart", from ? minutesToTime(from.start) : "");
  const found = openingsFor(duration, date, professionals, items, now ?? 0);
  const middle = from ? middleOpening(from, found) : null;
  const openings = (middle ? [...found, middle].sort((a, b) => a.start - b.start) : found).map((o) => ({
    ...o,
    key: `${o.start}/${o.professional.id}`,
  }));
  const search = `${date}/${duration.minutes}/${duration.gap?.after ?? ""}/${duration.gap?.minutes ?? ""}`;
  const first = openings[0];
  // ninguém escolheu ainda: vale o primeiro espaço, guardado para não virar o de outro
  // profissional quando a hora passar
  const suggest = !wanted || (wanted.search !== undefined && wanted.search !== search);
  if (suggest && first) setWanted({ professionalId: first.professional.id, start: first.start, search });
  const kept = suggest ? first : openingOf(wanted, openings);
  const other = typing || openings.length === 0;
  const chosen = other ? null : (kept ?? null);
  const nameOf = (id: string) => professionals.find((p) => p.id === id)?.name ?? "O profissional escolhido";
  const passed = chosen && wanted && !suggest && now !== null && wanted.start < now && chosen.start !== wanted.start;
  const notice =
    other || !wanted
      ? null
      : !chosen
        ? `${nameOf(wanted.professionalId)} não tem espaço livre para este atendimento. Escolha outro lugar.`
        : passed
          ? `A hora que estava escolhida já passou. Agora é ${minutesToTime(chosen.start)} com ${chosen.professional.name}.`
          : null;
  const otherPro = pickedPro ?? wanted?.professionalId ?? professionals[0]?.id ?? "";

  /** Abre os campos já com o lugar que estava escolhido, para mudar só a hora. */
  const pickOther = () => {
    setTyping(true);
    if (!chosen) return;
    setOtherPro(chosen.professional.id);
    setOtherStart(minutesToTime(chosen.start));
  };

  return {
    minutes: duration.minutes,
    professionals,
    openings,
    chosen,
    // o espaço tocado na agenda aparece mesmo que haja muitos antes dele
    listed: openings.filter((o, index) => index < MAX_OPENINGS || o === chosen),
    pick: (o: Opening) => {
      setTyping(false);
      setWanted({ professionalId: o.professional.id, start: o.start });
    },
    other,
    pickOther,
    /** O que mudou sozinho no lugar escolhido, ou `null`. */
    notice,
    /** Por que ainda não dá para marcar, ou `null`. */
    problem: other || chosen ? null : "Escolha um dos espaços livres ou informe outro horário.",
    otherPro,
    setOtherPro,
    otherStart,
    setOtherStart,
    professionalId: chosen ? chosen.professional.id : other ? otherPro : "",
    start: chosen ? minutesToTime(chosen.start) : other ? otherStart : "",
  };
};

type Props = {
  place: ReturnType<typeof usePlace>;
  /** Erro do campo "Hora". */
  error: string | null;
  startRef: RefObject<HTMLInputElement | null>;
};

export const PlacePicker = ({ place, error, startRef }: Props) => {
  const id = useId();
  const { minutes, openings, chosen, listed, other, notice } = place;
  return (
    <fieldset className={`${CARD} flex flex-col gap-3 p-4 sm:p-5`}>
      <legend className="px-1 font-display text-lg font-semibold">Onde cabe</legend>
      {openings.length === 0 ? (
        <p className="text-sm text-muted">
          Nenhum espaço livre de {formatMinutes(minutes)} neste dia. Dá para marcar fora do expediente informando a
          hora.
        </p>
      ) : null}
      <p role="status" className={notice ? "rounded-lg bg-warn-soft px-3 py-2 text-sm wrap-anywhere text-warn-soft-fg" : "sr-only"}>
        {notice ?? ""}
      </p>
      {listed.map((o) => (
        <Option
          key={o.key}
          name={`${id}-place`}
          checked={o === chosen}
          onChange={() => place.pick(o)}
          label={`${minutesToTime(o.start)} com ${o.professional.name}`}
          detail={o.rest ? `sobram ${formatMinutes(o.rest)}` : "encaixe exato"}
        />
      ))}
      <Option name={`${id}-place`} checked={other} onChange={place.pickOther} label="Outro horário" />
      {other ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Profissional">
            <select className={INPUT_CLASS} value={place.otherPro} onChange={(e) => place.setOtherPro(e.target.value)}>
              {place.professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Hora" required error={error}>
            <input
              ref={startRef}
              type="time"
              className={INPUT_CLASS}
              value={place.otherStart}
              onChange={(e) => place.setOtherStart(e.target.value)}
            />
          </Field>
        </div>
      ) : null}
    </fieldset>
  );
};
