//! When the site cannot load, the bundled page takes the place of the browser's error page.
//! On macOS there is nothing to replace: the webview keeps the page it was showing.

use tauri::WebviewWindow;

/// The hash tells the page not to try again by itself, or the two could take turns forever.
#[cfg(windows)]
const PAGE: &str = "http://tauri.localhost/index.html#sem-conexao";
#[cfg(target_os = "linux")]
const PAGE: &str = "tauri://localhost/index.html#sem-conexao";

#[cfg(any(windows, target_os = "linux"))]
fn show(window: &WebviewWindow) {
    if let Ok(url) = PAGE.parse() {
        let _ = window.navigate(url);
    }
}

#[cfg(windows)]
pub fn watch(window: &WebviewWindow) -> tauri::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::*;
    use webview2_com::NavigationCompletedEventHandler;

    // Only the failures of the connection: a refused link or a 404 also "fail".
    const CONNECTION: [COREWEBVIEW2_WEB_ERROR_STATUS; 7] = [
        COREWEBVIEW2_WEB_ERROR_STATUS_CANNOT_CONNECT,
        COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED,
        COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_RESET,
        COREWEBVIEW2_WEB_ERROR_STATUS_DISCONNECTED,
        COREWEBVIEW2_WEB_ERROR_STATUS_HOST_NAME_NOT_RESOLVED,
        COREWEBVIEW2_WEB_ERROR_STATUS_SERVER_UNREACHABLE,
        COREWEBVIEW2_WEB_ERROR_STATUS_TIMEOUT,
    ];

    let target = window.clone();
    window.with_webview(move |webview| {
        let handler = NavigationCompletedEventHandler::create(Box::new(move |_, args| {
            if let Some(args) = args {
                let mut status = COREWEBVIEW2_WEB_ERROR_STATUS::default();
                // SAFETY: the pointer is valid during the call.
                unsafe { args.WebErrorStatus(&mut status)? };
                if CONNECTION.contains(&status) {
                    show(&target);
                }
            }
            Ok(())
        }));
        // SAFETY: plain WebView2 calls, on the thread that owns the webview.
        let watched = unsafe {
            webview
                .controller()
                .CoreWebView2()
                .and_then(|core| core.add_NavigationCompleted(&handler, &mut 0))
        };
        if let Err(e) = watched {
            eprintln!("could not watch the connection: {e}");
        }
    })
}

#[cfg(target_os = "linux")]
pub fn watch(window: &WebviewWindow) -> tauri::Result<()> {
    use webkit2gtk::{NetworkError, PolicyError, WebViewExt};

    let target = window.clone();
    window.with_webview(move |webview| {
        webview.inner().connect_load_failed(move |_, _, address, error| {
            // A refused link or a stopped load is not a lost connection.
            let refused =
                error.matches(NetworkError::Cancelled) || error.kind::<PolicyError>().is_some();
            let failed = !refused && address.parse().is_ok_and(|url| crate::window::is_site(&url));
            if failed {
                show(&target);
            }
            failed
        });
    })
}

#[cfg(not(any(windows, target_os = "linux")))]
pub fn watch(_: &WebviewWindow) -> tauri::Result<()> {
    Ok(())
}
