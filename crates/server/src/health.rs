//! `/api/health`, the `healthcheck` subcommand used by the Docker `HEALTHCHECK`, and the YDB
//! watchdog.
//!
//! The watchdog exists because a process can lose YDB for good while the network is fine: once
//! every IAM token request from the process timed out for hours, and a restart fixed it. Docker
//! does not restart unhealthy containers by itself, so the process exits and the `restart` policy
//! of the compose file starts it again.

use std::net::SocketAddr;
use std::time::Duration;

use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::get;
use bodyweight_storage::Storage;

use crate::AppState;

/// How long `/api/health` waits for YDB.
const PING_TIMEOUT: Duration = Duration::from_secs(5);
/// How long the `healthcheck` subcommand waits for `/api/health`.
const HEALTHCHECK_TIMEOUT: Duration = Duration::from_secs(8);
/// How often the watchdog pings YDB.
const WATCHDOG_INTERVAL: Duration = Duration::from_secs(30);
/// The watchdog exits the process after this many failed pings in a row, about 3 minutes.
const WATCHDOG_MAX_FAILURES: u32 = 6;

pub fn routes() -> Router<AppState> {
    Router::new().route("/health", get(health))
}

/// 200 when YDB answers, 503 otherwise.
async fn health(State(state): State<AppState>) -> (StatusCode, &'static str) {
    match ping(&state.storage).await {
        Ok(()) => (StatusCode::OK, "ok"),
        Err(error) => {
            tracing::warn!("health check failed: {error}");
            (StatusCode::SERVICE_UNAVAILABLE, "ydb unavailable")
        }
    }
}

async fn ping(storage: &Storage) -> Result<(), String> {
    match tokio::time::timeout(PING_TIMEOUT, storage.ping()).await {
        Ok(Ok(())) => Ok(()),
        Ok(Err(error)) => Err(format!("{error:#}")),
        Err(_) => Err(format!("YDB did not answer in {PING_TIMEOUT:?}")),
    }
}

/// Pings YDB forever and exits the process when it has been unreachable for a while.
pub async fn watchdog(storage: std::sync::Arc<Storage>) {
    let mut failures = 0;
    let mut interval = tokio::time::interval(WATCHDOG_INTERVAL);
    interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
    loop {
        interval.tick().await;
        match ping(&storage).await {
            Ok(()) => failures = 0,
            Err(error) => {
                failures += 1;
                tracing::warn!(
                    "watchdog: YDB ping {failures}/{WATCHDOG_MAX_FAILURES} failed: {error}"
                );
                if failures >= WATCHDOG_MAX_FAILURES {
                    tracing::error!(
                        "watchdog: YDB is unreachable, exiting so the process is restarted"
                    );
                    std::process::exit(1);
                }
            }
        }
    }
}

/// `bodyweight-server healthcheck`: exit code 0 if `/api/health` of the server listening on
/// `listen` answers 200. The runtime image has no shell or curl, so Docker runs this.
pub async fn healthcheck(listen: SocketAddr) -> std::process::ExitCode {
    let url = format!("http://127.0.0.1:{}/api/health", listen.port());
    match get_status(&url).await {
        Ok(status) if status.is_success() => std::process::ExitCode::SUCCESS,
        Ok(status) => {
            eprintln!("{url}: {status}");
            std::process::ExitCode::FAILURE
        }
        Err(error) => {
            eprintln!("{url}: {error}");
            std::process::ExitCode::FAILURE
        }
    }
}

async fn get_status(url: &str) -> reqwest::Result<reqwest::StatusCode> {
    let client = reqwest::Client::builder().timeout(HEALTHCHECK_TIMEOUT).build()?;
    Ok(client.get(url).send().await?.status())
}
