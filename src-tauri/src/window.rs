//! The window: it shows the site and the bundled page, and sends any other address to the browser.

use std::path::PathBuf;

use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{AppHandle, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use crate::{downloads, offline};

/// The published app. `desktop/config.test.ts` keeps it equal to `lib/site.ts`.
pub const SITE: &str = "https://dn-encaixe.vercel.app";

/// Throwaway profile of the tests, so they never touch the user's session.
pub fn test_profile() -> Option<PathBuf> {
    std::env::var_os("ENCAIXE_USER_DATA_DIR").filter(|v| !v.is_empty()).map(PathBuf::from)
}

pub fn trace(line: String) {
    use std::io::Write;
    if let Some(profile) = test_profile() {
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(profile.join("trace.txt")) {
            let _ = writeln!(f, "{line}");
        }
    }
}

#[derive(Debug, PartialEq)]
enum Destination {
    /// Stays in the window.
    Window,
    /// Opens outside: the browser, or the e-mail or phone app.
    Outside,
    Nowhere,
}

pub fn is_site(url: &Url) -> bool {
    Url::parse(SITE).is_ok_and(|site| site.origin() == url.origin())
}

fn destination(url: &Url) -> Destination {
    let bundled = matches!(
        (url.scheme(), url.host_str(), url.port()),
        ("tauri", Some("localhost"), None) | ("http" | "https", Some("tauri.localhost"), None)
    );
    // The origin of a `blob:` is the page that made it.
    if bundled || is_site(url) || url.as_str() == "about:blank" {
        return Destination::Window;
    }
    match url.scheme() {
        "http" | "https" | "mailto" | "tel" => Destination::Outside,
        _ => Destination::Nowhere,
    }
}

fn open_outside(app: &AppHandle, url: &Url) {
    // The tests read what would open, instead of opening the browser.
    let opened = match test_profile() {
        Some(profile) => {
            std::fs::write(profile.join("opened.txt"), url.as_str()).map_err(|e| e.to_string())
        }
        None => app.opener().open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string()),
    };
    if let Err(e) = opened {
        eprintln!("could not open the link: {e}");
    }
}

pub fn open(app: &AppHandle) -> tauri::Result<()> {
    let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Encaixe")
        .inner_size(1280.0, 860.0)
        .min_inner_size(360.0, 560.0)
        .center()
        .zoom_hotkeys_enabled(true)
        // Shown once the first page is drawn, so it never flashes white.
        .visible(false)
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Finished {
                let _ = window.show();
            }
        })
        .on_download(downloads::handle);

    let handle = app.clone();
    builder = builder.on_navigation(move |url| match { trace(format!("nav {url}")); destination(url) } {
        Destination::Window => true,
        Destination::Outside => {
            open_outside(&handle, url);
            false
        }
        Destination::Nowhere => false,
    });

    // One window only: what the site opens in a new tab goes to the browser.
    let handle = app.clone();
    builder = builder.on_new_window(move |url, _| {
        trace(format!("new window {url}"));
        if is_site(&url) || destination(&url) == Destination::Outside {
            open_outside(&handle, &url);
        }
        NewWindowResponse::Deny
    });

    if let Some(profile) = test_profile() {
        builder = builder.data_directory(profile.join("webview"));
        #[cfg(windows)]
        if let Some(args) = debug_args(std::env::var("ENCAIXE_DEBUG_PORT").ok().as_deref()) {
            builder = builder.additional_browser_args(&args);
        }
    }

    offline::watch(&builder.build()?)
}

/// The debugging port the E2E drives the app through. Only read with a throwaway profile.
#[cfg(windows)]
fn debug_args(port: Option<&str>) -> Option<String> {
    let port = port?.parse::<u16>().ok()?;
    // What wry turns off by default: passing any argument replaces its own.
    Some(format!(
        "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --remote-debugging-port={port}"
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn goes(url: &str) -> Destination {
        destination(&Url::parse(url).unwrap())
    }

    #[test]
    fn keeps_the_site_and_the_bundled_page_in_the_window() {
        for url in [
            "https://dn-encaixe.vercel.app/app",
            "https://dn-encaixe.vercel.app/entrar?de=%2Fapp",
            "blob:https://dn-encaixe.vercel.app/4f0c",
            "http://tauri.localhost/index.html#sem-conexao",
            "tauri://localhost/index.html",
            "about:blank",
        ] {
            assert_eq!(goes(url), Destination::Window, "{url}");
        }
    }

    #[test]
    fn sends_other_addresses_to_the_browser() {
        for url in [
            "https://wa.me/5511999999999",
            "mailto:someone@example.com",
            "http://dn-encaixe.vercel.app/app",
            "https://dn-encaixe.vercel.app.example.com/",
            "https://dn-encaixe.vercel.app:8443/",
            "http://tauri.localhost.example.com/",
        ] {
            assert_eq!(goes(url), Destination::Outside, "{url}");
        }
    }

    #[test]
    fn refuses_what_could_reach_the_computer() {
        for url in [
            "file:///C:/x.html",
            "data:text/html,x",
            "ms-settings:privacy",
            "blob:https://example.com/1",
        ] {
            assert_eq!(goes(url), Destination::Nowhere, "{url}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn accepts_only_a_port_number() {
        assert!(debug_args(Some("9333")).unwrap().ends_with(" --remote-debugging-port=9333"));
        assert_eq!(debug_args(Some("9333 --no-sandbox")), None);
        assert_eq!(debug_args(None), None);
    }
}
