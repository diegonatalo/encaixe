//! Files the site exports go to the Downloads folder, which then opens with the file selected.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::webview::DownloadEvent;
use tauri::{Manager, Webview, Wry};
use tauri_plugin_opener::OpenerExt;

use crate::window::test_profile;

/// Where the last download went: macOS does not say it when the download ends.
static LAST: Mutex<Option<PathBuf>> = Mutex::new(None);

/// `name.csv`, or `name (1).csv` when it exists: a download never replaces a file.
fn free_path(folder: &Path, name: &OsStr) -> PathBuf {
    let wanted = folder.join(name);
    let stem = wanted.file_stem().unwrap_or(name).to_string_lossy().into_owned();
    let extension =
        wanted.extension().map(|e| format!(".{}", e.to_string_lossy())).unwrap_or_default();
    std::iter::once(wanted)
        .chain((1..).map(|n| folder.join(format!("{stem} ({n}){extension}"))))
        .find(|path| !path.exists())
        .expect("the numbers never end")
}

fn folder(webview: &Webview) -> Option<PathBuf> {
    match test_profile() {
        Some(profile) => Some(profile.join("downloads")),
        None => webview.path().download_dir().ok(),
    }
}

pub fn handle(webview: Webview<Wry>, event: DownloadEvent<'_>) -> bool {
    crate::window::trace(match &event {
        DownloadEvent::Requested { url, destination } => format!("download requested {url} {}", destination.display()),
        DownloadEvent::Finished { url, path, success } => format!("download finished {url} {path:?} {success}"),
        _ => "download ?".into(),
    });
    match event {
        DownloadEvent::Requested { destination, .. } => {
            let Some(folder) = folder(&webview) else { return false };
            if std::fs::create_dir_all(&folder).is_err() {
                return false;
            }
            let name = destination.file_name().unwrap_or(OsStr::new("encaixe")).to_owned();
            *destination = free_path(&folder, &name);
            *LAST.lock().unwrap() = Some(destination.clone());
        }
        DownloadEvent::Finished { path, success: true, .. } => {
            let saved = path.or_else(|| LAST.lock().unwrap().clone());
            if let (Some(saved), None) = (saved, test_profile()) {
                let _ = webview.opener().reveal_item_in_dir(saved);
            }
        }
        _ => {}
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_replaces_a_file() {
        let folder = tempfile::tempdir().unwrap();
        let next = || free_path(folder.path(), OsStr::new("ficha ana.csv"));
        for expected in ["ficha ana.csv", "ficha ana (1).csv", "ficha ana (2).csv"] {
            assert_eq!(next(), folder.path().join(expected));
            std::fs::write(next(), "").unwrap();
        }
    }

    #[test]
    fn accepts_a_name_without_extension() {
        let folder = tempfile::tempdir().unwrap();
        std::fs::write(folder.path().join("dados"), "").unwrap();
        assert_eq!(free_path(folder.path(), OsStr::new("dados")), folder.path().join("dados (1)"));
    }
}
