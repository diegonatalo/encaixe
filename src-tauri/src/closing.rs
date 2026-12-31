//! Closing the window asks first when the page has something not saved yet, as a browser tab does.
//! The app runs the question in the page: the site gets no new access, and cannot hold the window
//! without the person agreeing.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::Duration;

use tauri::{WebviewWindow, WindowEvent};

const UNSAVED: &str = include_str!("unsaved.js");
const CONFIRM: &str = include_str!("confirm.js");

/// A page that does not answer by then is stuck, and must not keep the window open.
const PATIENCE: Duration = Duration::from_secs(3);

/// Closing again while the question is on the screen does not ask twice.
static ASKING: AtomicBool = AtomicBool::new(false);

/// The answer of a script that returns `true` or `false`. `None`: the page did not say.
fn answer(window: &WebviewWindow, script: &str, patience: Option<Duration>) -> Option<bool> {
    let (sender, receiver) = mpsc::channel();
    let sent = window.eval_with_callback(script, move |json| {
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

pub fn watch(window: &WebviewWindow) {
    let target = window.clone();
    window.on_window_event(move |event| {
        let WindowEvent::CloseRequested { api, .. } = event else { return };
        api.prevent_close();
        if ASKING.swap(true, Ordering::SeqCst) {
            return;
        }
        let window = target.clone();
        // Off the main thread, which is the one that runs the scripts.
        std::thread::spawn(move || {
            let close = may_close(
                || answer(&window, UNSAVED, Some(PATIENCE)),
                || answer(&window, CONFIRM, None),
            );
            ASKING.store(false, Ordering::SeqCst);
            if close {
                let _ = window.destroy();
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
}
