use base64::Engine;
use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// Keychain service name under which all account API tokens are stored.
/// Each account's token is keyed by its (frontend-generated) account id.
const KEYCHAIN_SERVICE: &str = "com.cachemcclure.jiradesktop";

fn entry(account_id: &str) -> Result<keyring::Entry, AppError> {
    Ok(keyring::Entry::new(KEYCHAIN_SERVICE, account_id)?)
}

/// Persist an account's Jira API token in the OS keychain.
#[tauri::command]
pub fn save_token(account_id: String, token: String) -> Result<(), AppError> {
    entry(&account_id)?.set_password(&token)?;
    Ok(())
}

/// Remove an account's token from the keychain. Missing entries are a no-op.
#[tauri::command]
pub fn delete_token(account_id: String) -> Result<(), AppError> {
    match entry(&account_id)?.delete_credential() {
        Ok(()) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.into()),
    }
}

/// Whether a token is stored for the given account.
#[tauri::command]
pub fn has_token(account_id: String) -> Result<bool, AppError> {
    match entry(&account_id)?.get_password() {
        Ok(_) => Ok(true),
        Err(keyring::Error::NoEntry) => Ok(false),
        Err(e) => Err(e.into()),
    }
}

/// Write raw bytes to an absolute path on disk. Used by the timeline feature to
/// save an exported chart (PNG) to a location the user picks via the save dialog.
#[tauri::command]
pub fn write_file(path: String, bytes: Vec<u8>) -> Result<(), AppError> {
    std::fs::write(&path, &bytes).map_err(|e| AppError::Other(e.to_string()))
}

/// A single authenticated request against a Jira Cloud REST endpoint.
/// The token never leaves the Rust side — only the account id is sent from JS.
#[derive(Deserialize)]
pub struct JiraRequest {
    pub account_id: String,
    /// e.g. "https://your-domain.atlassian.net"
    pub base_url: String,
    /// Account email, used as the Basic-auth username.
    pub email: String,
    /// HTTP method: GET, POST, PUT, DELETE, ...
    pub method: String,
    /// Path beginning with "/", e.g. "/rest/api/3/myself".
    pub path: String,
    #[serde(default)]
    pub query: Option<Vec<(String, String)>>,
    #[serde(default)]
    pub body: Option<serde_json::Value>,
}

#[derive(Serialize)]
pub struct JiraResponse {
    pub status: u16,
    pub ok: bool,
    /// Parsed JSON body, or a JSON string for non-JSON payloads, or null for empty.
    pub body: serde_json::Value,
}

/// Upload one or more local files as attachments on an issue. Files are read
/// from disk in Rust and posted as multipart with Jira's required no-check token.
#[tauri::command]
pub async fn upload_attachments(
    account_id: String,
    base_url: String,
    email: String,
    issue_key: String,
    paths: Vec<String>,
) -> Result<(), AppError> {
    let token = entry(&account_id)?
        .get_password()
        .map_err(|_| AppError::NoCredential(account_id.clone()))?;
    let credentials = base64::engine::general_purpose::STANDARD
        .encode(format!("{email}:{token}"));

    let url = format!(
        "{}/rest/api/3/issue/{}/attachments",
        base_url.trim_end_matches('/'),
        issue_key
    );

    let mut form = reqwest::multipart::Form::new();
    for p in paths {
        let path = std::path::Path::new(&p);
        let filename = path
            .file_name()
            .and_then(|f| f.to_str())
            .unwrap_or("file")
            .to_string();
        let bytes = std::fs::read(path).map_err(|e| AppError::Other(e.to_string()))?;
        form = form.part(
            "file",
            reqwest::multipart::Part::bytes(bytes).file_name(filename),
        );
    }

    let resp = reqwest::Client::new()
        .post(&url)
        .header("Authorization", format!("Basic {credentials}"))
        .header("X-Atlassian-Token", "no-check")
        .header("Accept", "application/json")
        .multipart(form)
        .send()
        .await?;

    if !resp.status().is_success() {
        let status = resp.status().as_u16();
        let text = resp.text().await.unwrap_or_default();
        return Err(AppError::Other(format!("upload failed ({status}): {text}")));
    }
    Ok(())
}

/// Perform an authenticated Jira REST request. Resolves for any HTTP status
/// (inspect `ok`/`status`); rejects only on transport/keychain failures.
#[tauri::command]
pub async fn jira_request(req: JiraRequest) -> Result<JiraResponse, AppError> {
    let token = entry(&req.account_id)?
        .get_password()
        .map_err(|_| AppError::NoCredential(req.account_id.clone()))?;

    let credentials = base64::engine::general_purpose::STANDARD
        .encode(format!("{}:{}", req.email, token));

    let base = req.base_url.trim_end_matches('/');
    let url = format!("{}{}", base, req.path);

    let method = reqwest::Method::from_bytes(req.method.to_uppercase().as_bytes())
        .map_err(|e| AppError::Other(format!("invalid HTTP method: {e}")))?;

    let client = reqwest::Client::new();
    let mut builder = client
        .request(method, &url)
        .header("Authorization", format!("Basic {credentials}"))
        .header("Accept", "application/json");

    if let Some(query) = &req.query {
        builder = builder.query(query);
    }
    if let Some(body) = &req.body {
        builder = builder.json(body);
    }

    let response = builder.send().await?;
    let status = response.status();
    let text = response.text().await?;

    let body = if text.trim().is_empty() {
        serde_json::Value::Null
    } else {
        serde_json::from_str(&text).unwrap_or(serde_json::Value::String(text))
    };

    Ok(JiraResponse {
        status: status.as_u16(),
        ok: status.is_success(),
        body,
    })
}
