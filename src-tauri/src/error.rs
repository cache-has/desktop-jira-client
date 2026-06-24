use serde::Serialize;

/// Application-wide error type. Serializes to a plain string so it can cross
/// the Tauri command boundary and surface as a rejected promise on the JS side.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("keychain error: {0}")]
    Keyring(#[from] keyring::Error),

    #[error("network error: {0}")]
    Http(#[from] reqwest::Error),

    #[error("no stored credential for account \"{0}\"")]
    NoCredential(String),

    #[error("{0}")]
    Other(String),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}
