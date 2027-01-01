//! Closing the window asks first when the page has something not saved yet, as a browser tab does.
//! The app runs the question in the page: the site gets no new access, and cannot hold the window
//! without the person agreeing.

use std::sync::{Mutex, mpsc};
use std::time::Duration;

use tauri::{WebviewWindow, WindowEvent};

const UNSAVED: &str = include_str!("unsaved.js");
const CONFIRM: &str = include_str!("confirm.js");

/// A page that does not answer by then is stuck, and must not keep the window open.
const PATIENCE: Duration = Duration::from_secs(3);

/// The page cannot run it while the question is on the screen.
const PROBE: &str = "true";

#[derive(Clone, Copy, Debug, PartialEq)]
enum Stage {
    Idle,
    /// Finding out whether the page has something to lose.
    Checking,
    /// The question was sent to the page.
    Asking,
}

/// The tries to close, one at a time. The question takes as long as the person does, so nothing
/// limits that wait; but a page that is gone never answers, and closing again finds that out.
struct Closing {
    turn: u32,
    stage: Stage,
}

/// What closing the window has to do now.
#[derive(Debug, PartialEq)]
enum Press {
    Start(u32),
    /// See if the page that should be showing the question of this turn is running instead.
    Probe(u32),
    Ignore,
}

impl Closing {
    const fn new() -> Self {
        Self { turn: 0, stage: Stage::Idle }
    }

    fn start(&mut self) -> u32 {
        self.turn = self.turn.wrapping_add(1);
        self.stage = Stage::Checking;
        self.turn
    }

    fn press(&mut self) -> Press {
        match self.stage {
            Stage::Idle => Press::Start(self.start()),
            Stage::Checking => Press::Ignore,
            Stage::Asking => Press::Probe(self.turn),
        }
    }

    fn ask(&mut self, turn: u32) {
        if self.turn == turn {
            self.stage = Stage::Asking;
        }
    }

    /// This turn is over. One that was given up does not end the turn that took its place.
    fn settle(&mut self, turn: u32) {
        if self.turn == turn {
            self.stage = Stage::Idle;
        }
    }

    /// The page runs scripts, so it is not showing the question: a new turn, if it was still waiting.
    fn restart(&mut self, turn: u32) -> Option<u32> {
        (self.turn == turn && self.stage == Stage::Asking).then(|| self.start())
    }
}

static CLOSING: Mutex<Closing> = Mutex::new(Closing::new());

fn closing<T>(change: impl FnOnce(&mut Closing) -> T) -> T {
    change(&mut CLOSING.lock().unwrap_or_else(|poisoned| poisoned.into_inner()))
}

/// The answer of a script that returns `true` or `false`. `None`: the page did not say.
/// `answered` runs before anything the page does next.
fn answer(
    window: &WebviewWindow,
    script: &str,
    patience: Option<Duration>,
    answered: impl Fn() + Send + 'static,
) -> Option<bool> {
    let (sender, receiver) = mpsc::channel();
    let sent = window.eval_with_callback(script, move |json| {
        answered();
        let _ = sender.send(json);
    });
    sent.ok()?;
    let json = match patience {
        Some(limit) => receiver.recv_timeout(limit).ok()?,
        None => receiver.recv().ok()?,
    };
    json.parse().ok()
}

/// `unsaved` says whether the page has something to lose, and `confirm` asks the person.
fn may_close(
    unsaved: impl FnOnce() -> Option<bool>,
    confirm: impl FnOnce() -> Option<bool>,
) -> bool {
    // An error in the question keeps the window: closing again asks again.
    unsaved() != Some(true) || confirm() == Some(true)
}

/// Checks, asks if needed and closes. Off the main thread, which is the one that runs the scripts.
fn try_to_close(window: &WebviewWindow, turn: u32) {
    let close = may_close(
        || answer(window, UNSAVED, Some(PATIENCE), || ()),
        || {
            closing(|state| state.ask(turn));
            answer(window, CONFIRM, None, move || closing(|state| state.settle(turn)))
        },
    );
    closing(|state| state.settle(turn));
    if close {
        let _ = window.destroy();
    }
}

pub fn watch(window: &WebviewWindow) {
    let target = window.clone();
    window.on_window_event(move |event| {
        let WindowEvent::CloseRequested { api, .. } = event else { return };
        api.prevent_close();
        let press = closing(Closing::press);
        if press == Press::Ignore {
            return;
        }
        let window = target.clone();
        std::thread::spawn(move || {
            let turn = match press {
                Press::Start(turn) => Some(turn),
                Press::Probe(turn) => (answer(&window, PROBE, Some(PATIENCE), || ()) == Some(true))
                    .then(|| closing(|state| state.restart(turn)))
                    .flatten(),
                Press::Ignore => None,
            };
            if let Some(turn) = turn {
                try_to_close(&window, turn);
            }
        });
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn closes_without_asking_when_nothing_is_unsaved_or_the_page_is_stuck() {
        for unsaved in [Some(false), None] {
            assert!(may_close(|| unsaved, || panic!("asked")), "{unsaved:?}");
        }
    }

    #[test]
    fn unsaved_changes_close_only_when_the_person_agrees() {
        assert!(may_close(|| Some(true), || Some(true)));
        assert!(!may_close(|| Some(true), || Some(false)));
        assert!(!may_close(|| Some(true), || None));
    }

    #[test]
    fn closing_again_does_not_ask_twice() {
        let mut closing = Closing::new();
        assert_eq!(closing.press(), Press::Start(1));
        assert_eq!(closing.press(), Press::Ignore);
        closing.ask(1);
        assert_eq!(closing.press(), Press::Probe(1));
        // The person answered before the probe ran.
        closing.settle(1);
        assert_eq!(closing.restart(1), None);
        assert_eq!(closing.press(), Press::Start(2));
    }

    #[test]
    fn a_question_lost_with_its_page_is_asked_again() {
        let mut closing = Closing::new();
        closing.press();
        closing.ask(1);
        assert_eq!(closing.press(), Press::Probe(1));
        assert_eq!(closing.press(), Press::Probe(1));
        assert_eq!(closing.restart(1), Some(2));
        // The other probe, and the lost question ending late, change nothing.
        assert_eq!(closing.restart(1), None);
        closing.settle(1);
        assert_eq!(closing.press(), Press::Ignore);
        closing.ask(2);
        closing.settle(2);
        assert_eq!(closing.press(), Press::Start(3));
    }
}
