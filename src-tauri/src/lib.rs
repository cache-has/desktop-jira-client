mod error;
mod jira;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            jira::save_token,
            jira::delete_token,
            jira::has_token,
            jira::jira_request,
            jira::upload_attachments,
            jira::write_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
