use std::fs;
use std::path::Path;

use lettre::message::{
    header::ContentType, Attachment, Mailbox, MultiPart, SinglePart,
};
use lettre::transport::smtp::authentication::Credentials;
use lettre::{Message, SmtpTransport, Transport};
use mail_parser::{MessageParser, MimeHeaders};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GmailSendPayload {
    pub from_email: String,
    pub from_name: Option<String>,
    pub app_password: String,
    pub to: Vec<String>,
    pub cc: Option<Vec<String>>,
    pub subject: String,
    pub html_body: String,
    pub text_body: String,
    pub attachment_paths: Option<Vec<String>>,
    pub in_reply_to: Option<String>,
    pub references: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImapAuthPayload {
    pub email: String,
    pub app_password: String,
    pub folder: Option<String>,
    pub limit: Option<u32>,
    pub offset: Option<u32>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImapMessageQuery {
    pub email: String,
    pub app_password: String,
    pub folder: Option<String>,
    pub uid: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImapAttachmentQuery {
    pub email: String,
    pub app_password: String,
    pub folder: Option<String>,
    pub uid: u32,
    pub index: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImapFlagPayload {
    pub email: String,
    pub app_password: String,
    pub folder: Option<String>,
    pub uid: u32,
    pub action: String, // "read", "unread", "star", "unstar", "delete"
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImapLabelPayload {
    pub email: String,
    pub app_password: String,
    pub folder: Option<String>,
    pub uid: u32,
    pub label: String,
    pub enabled: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MailSummary {
    pub uid: u32,
    pub subject: String,
    pub from: String,
    pub to: String,
    pub date: String,
    pub is_read: bool,
    pub is_starred: bool,
    pub message_id: String,
    pub labels: Vec<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MailFolderPage {
    pub messages: Vec<MailSummary>,
    pub total: u32,
    pub has_more: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MailUnreadSummary {
    pub unread_count: u32,
    pub latest_messages: Vec<MailSummary>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MailAttachmentMeta {
    pub filename: String,
    pub content_type: String,
    pub size: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MailDetail {
    pub uid: u32,
    pub subject: String,
    pub from: String,
    pub to: String,
    pub cc: String,
    pub date: String,
    pub message_id: String,
    pub references: String,
    pub html_body: String,
    pub text_body: String,
    pub attachments: Vec<MailAttachmentMeta>,
}

fn clean_app_password(raw: &str) -> String {
    raw.chars().filter(|c| !c.is_whitespace()).collect()
}

fn parse_gm_labels_map(raw: &[u8]) -> std::collections::HashMap<u32, Vec<String>> {
    let mut map = std::collections::HashMap::new();
    let text = String::from_utf8_lossy(raw);
    for line in text.lines() {
        let Some(uid_pos) = line.find("UID ") else {
            continue;
        };
        let after_uid = &line[uid_pos + 4..];
        let uid_str: String = after_uid.chars().take_while(|c| c.is_ascii_digit()).collect();
        let Ok(uid) = uid_str.parse::<u32>() else {
            continue;
        };
        let Some(lbl_pos) = line.find("X-GM-LABELS (") else {
            continue;
        };
        let rest = &line[lbl_pos + "X-GM-LABELS (".len()..];
        let Some(end_paren) = rest.find(')') else {
            continue;
        };
        let inner = &rest[..end_paren];
        let mut labels = Vec::new();
        let mut chars = inner.chars().peekable();
        while let Some(&ch) = chars.peek() {
            if ch.is_whitespace() {
                chars.next();
                continue;
            }
            let token = if ch == '"' {
                chars.next();
                let mut buf = String::new();
                while let Some(c) = chars.next() {
                    if c == '\\' {
                        if let Some(esc) = chars.next() {
                            buf.push(esc);
                        }
                    } else if c == '"' {
                        break;
                    } else {
                        buf.push(c);
                    }
                }
                buf
            } else {
                let mut buf = String::new();
                while let Some(&c) = chars.peek() {
                    if c.is_whitespace() {
                        break;
                    }
                    buf.push(c);
                    chars.next();
                }
                buf
            };
            if !token.is_empty() && !token.starts_with('\\') {
                labels.push(token);
            }
        }
        map.insert(uid, labels);
    }
    map
}

fn validate_credentials(email: &str, app_password: &str) -> Result<(String, String), String> {
    let clean_email = email.trim().to_string();
    let clean_pass = clean_app_password(app_password);
    if clean_email.is_empty() {
        return Err("Gmail address is not configured. Add it in Settings → Email (Gmail).".to_string());
    }
    if clean_pass.is_empty() {
        return Err("Gmail App Password is not configured. Add it in Settings → Email (Gmail).".to_string());
    }
    Ok((clean_email, clean_pass))
}

fn connect_imap(email: &str, app_password: &str) -> Result<imap::Session<native_tls::TlsStream<std::net::TcpStream>>, String> {
    let tls = native_tls::TlsConnector::builder()
        .build()
        .map_err(|e| format!("Failed to initialize TLS: {e}"))?;
    let client = imap::connect(("imap.gmail.com", 993), "imap.gmail.com", &tls)
        .map_err(|e| format!("Failed to connect to Gmail IMAP: {e}"))?;
    client
        .login(email, app_password)
        .map_err(|(e, _)| format!("Gmail IMAP login failed: {e}"))
}

fn resolve_gmail_folder(
    session: &mut imap::Session<native_tls::TlsStream<std::net::TcpStream>>,
    requested: &str,
) -> String {
    let trimmed = requested.trim();
    if trimmed.eq_ignore_ascii_case("INBOX") || !trimmed.starts_with("[Gmail]/") {
        return trimmed.to_string();
    }
    let Ok(list) = session.list(Some(""), Some("*")) else {
        return trimmed.to_string();
    };
    let want = trimmed.strip_prefix("[Gmail]/").unwrap_or(trimmed);
    for name in list.iter() {
        let folder_name = name.name();
        if folder_name.eq_ignore_ascii_case(trimmed) {
            return folder_name.to_string();
        }
        let attrs = name.attributes();
        let matched_attr = attrs.iter().any(|a| {
            let imap::types::NameAttribute::Custom(attr) = a else {
                return false;
            };
            match want {
                "Starred" => attr.eq_ignore_ascii_case("\\Flagged"),
                "Sent Mail" => attr.eq_ignore_ascii_case("\\Sent"),
                "All Mail" => attr.eq_ignore_ascii_case("\\All"),
                "Trash" => attr.eq_ignore_ascii_case("\\Trash"),
                _ => false,
            }
        });
        if matched_attr {
            return folder_name.to_string();
        }
        let lower = folder_name.to_lowercase();
        let matched_suffix = match want {
            "Starred" => lower.ends_with("/starred"),
            "Sent Mail" => lower.ends_with("/sent mail") || lower.ends_with("/sent"),
            "All Mail" => lower.ends_with("/all mail"),
            "Trash" => lower.ends_with("/trash") || lower.ends_with("/bin"),
            _ => false,
        };
        if matched_suffix {
            return folder_name.to_string();
        }
    }
    trimmed.to_string()
}

fn format_addr_list(addrs: Option<&mail_parser::Address>) -> String {
    let Some(addr) = addrs else {
        return String::new();
    };
    addr.iter()
        .filter_map(|a| match (a.name(), a.address()) {
            (Some(name), Some(email)) if !name.trim().is_empty() => {
                Some(format!("{} <{}>", name.trim(), email.trim()))
            }
            (_, Some(email)) => Some(email.trim().to_string()),
            _ => None,
        })
        .collect::<Vec<_>>()
        .join(", ")
}

fn parse_mailbox(raw: &str, display_name: Option<&str>) -> Result<Mailbox, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("Email address cannot be empty.".to_string());
    }
    let addr: lettre::Address = trimmed
        .parse()
        .map_err(|_| format!("Invalid email address: {trimmed}"))?;
    let name = display_name
        .map(str::trim)
        .filter(|n| !n.is_empty())
        .map(str::to_string);
    Ok(Mailbox::new(name, addr))
}

fn build_email_message(payload: &GmailSendPayload) -> Result<Message, String> {
    let from_mb = parse_mailbox(&payload.from_email, payload.from_name.as_deref())?;
    let mut builder = Message::builder()
        .from(from_mb)
        .subject(payload.subject.trim());

    if let Some(reply_to) = payload.in_reply_to.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        builder = builder.in_reply_to(reply_to.to_string());
    }
    if let Some(refs) = payload.references.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        builder = builder.references(refs.to_string());
    }

    let mut recipient_count = 0usize;
    for raw_to in &payload.to {
        let trimmed = raw_to.trim();
        if trimmed.is_empty() {
            continue;
        }
        builder = builder.to(parse_mailbox(trimmed, None)?);
        recipient_count += 1;
    }
    if recipient_count == 0 {
        return Err("Please enter at least one recipient in the To field.".to_string());
    }

    if let Some(cc_list) = &payload.cc {
        for raw_cc in cc_list {
            let trimmed = raw_cc.trim();
            if trimmed.is_empty() {
                continue;
            }
            builder = builder.cc(parse_mailbox(trimmed, None)?);
        }
    }

    let alt_body = MultiPart::alternative()
        .singlepart(
            SinglePart::builder()
                .header(ContentType::TEXT_PLAIN)
                .body(payload.text_body.clone()),
        )
        .singlepart(
            SinglePart::builder()
                .header(ContentType::TEXT_HTML)
                .body(payload.html_body.clone()),
        );

    let attachments = payload
        .attachment_paths
        .as_deref()
        .unwrap_or(&[])
        .iter()
        .map(|p| p.trim())
        .filter(|p| !p.is_empty())
        .collect::<Vec<_>>();

    if attachments.is_empty() {
        builder
            .multipart(alt_body)
            .map_err(|e| format!("Failed to build email: {e}"))
    } else {
        let mut mixed = MultiPart::mixed().multipart(alt_body);
        for path_str in attachments {
            let path = Path::new(path_str);
            let bytes = fs::read(path)
                .map_err(|e| format!("Failed to read attachment '{}': {e}", path.display()))?;
            let filename = path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("attachment")
                .to_string();
            let content_type = ContentType::parse("application/octet-stream")
                .map_err(|e| format!("Invalid attachment content type: {e}"))?;
            mixed = mixed.singlepart(Attachment::new(filename).body(bytes, content_type));
        }
        builder
            .multipart(mixed)
            .map_err(|e| format!("Failed to build email with attachments: {e}"))
    }
}

#[tauri::command]
pub async fn send_gmail_smtp(payload: GmailSendPayload) -> Result<String, String> {
    let (from_email, app_password) = validate_credentials(&payload.from_email, &payload.app_password)?;
    let message = build_email_message(&payload)?;

    tauri::async_runtime::spawn_blocking(move || {
        let creds = Credentials::new(from_email, app_password);
        let mailer = SmtpTransport::relay("smtp.gmail.com")
            .map_err(|e| format!("Failed to connect to Gmail SMTP: {e}"))?
            .credentials(creds)
            .build();

        mailer
            .send(&message)
            .map_err(|e| format!("Gmail SMTP send failed: {e}"))?;

        Ok("Email sent successfully.".to_string())
    })
    .await
    .map_err(|e| format!("Email task failed: {e}"))?
}

#[tauri::command]
pub async fn fetch_gmail_messages(payload: ImapAuthPayload) -> Result<MailFolderPage, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;
    let folder = payload.folder.unwrap_or_else(|| "INBOX".to_string());
    let limit = payload.limit.unwrap_or(100).clamp(1, 200);
    let offset = payload.offset.unwrap_or(0);

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let resolved_folder = resolve_gmail_folder(&mut session, &folder);
        let mailbox = session
            .select(&resolved_folder)
            .map_err(|e| format!("Failed to open folder '{resolved_folder}': {e}"))?;

        let total = mailbox.exists;
        let end = total.saturating_sub(offset);
        if total == 0 || end == 0 {
            let _ = session.logout();
            return Ok(MailFolderPage {
                messages: Vec::new(),
                total,
                has_more: false,
            });
        }

        let start = if end > limit { end - limit + 1 } else { 1 };
        let has_more = start > 1;
        let range = format!("{start}:{end}");
        let fetches = session
            .fetch(&range, "(UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)])")
            .map_err(|e| format!("Failed to fetch message headers: {e}"))?;

        let labels_map = session
            .run_command_and_read_response(&format!("FETCH {range} (UID X-GM-LABELS)"))
            .map(|bytes| parse_gm_labels_map(&bytes))
            .unwrap_or_default();

        let parser = MessageParser::default();
        let mut items = Vec::new();
        for fetch in fetches.iter() {
            let Some(uid) = fetch.uid else {
                continue;
            };
            let flags = fetch.flags();
            let is_read = flags.iter().any(|f| matches!(f, imap::types::Flag::Seen));
            let is_starred = flags.iter().any(|f| matches!(f, imap::types::Flag::Flagged));

            let header_bytes = fetch.header().unwrap_or(&[]);
            let parsed = parser.parse(header_bytes);

            let (subject, from, to, date, message_id) = if let Some(msg) = parsed {
                (
                    msg.subject().unwrap_or("(No Subject)").to_string(),
                    format_addr_list(msg.from()),
                    format_addr_list(msg.to()),
                    msg.date().map(|d| d.to_rfc3339()).unwrap_or_default(),
                    msg.message_id().unwrap_or("").to_string(),
                )
            } else {
                ("(No Subject)".to_string(), String::new(), String::new(), String::new(), String::new())
            };

            let labels = labels_map.get(&uid).cloned().unwrap_or_default();

            items.push(MailSummary {
                uid,
                subject,
                from,
                to,
                date,
                is_read,
                is_starred,
                message_id,
                labels,
            });
        }

        let _ = session.logout();
        items.reverse();
        Ok(MailFolderPage {
            messages: items,
            total,
            has_more,
        })
    })
    .await
    .map_err(|e| format!("IMAP fetch task failed: {e}"))?
}

#[tauri::command]
pub async fn fetch_gmail_message_detail(payload: ImapMessageQuery) -> Result<MailDetail, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;
    let folder = payload.folder.unwrap_or_else(|| "INBOX".to_string());
    let uid = payload.uid;

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let resolved_folder = resolve_gmail_folder(&mut session, &folder);
        session
            .select(&resolved_folder)
            .map_err(|e| format!("Failed to open folder '{resolved_folder}': {e}"))?;

        let fetches = session
            .uid_fetch(uid.to_string(), "(UID BODY.PEEK[])")
            .map_err(|e| format!("Failed to fetch message {uid}: {e}"))?;

        let fetch = fetches
            .iter()
            .next()
            .ok_or_else(|| format!("Message {uid} not found."))?;
        let raw_body = fetch
            .body()
            .ok_or_else(|| "Message body was empty.".to_string())?;

        let msg = MessageParser::default()
            .parse(raw_body)
            .ok_or_else(|| "Failed to parse email MIME content.".to_string())?;

        let html_body = msg
            .body_html(0)
            .map(|c| c.to_string())
            .unwrap_or_default();
        let text_body = msg
            .body_text(0)
            .map(|c| c.to_string())
            .unwrap_or_default();

        let attachments = msg
            .attachments()
            .map(|att| MailAttachmentMeta {
                filename: att.attachment_name().unwrap_or("attachment").to_string(),
                content_type: att
                    .content_type()
                    .map(|ct| ct.ctype().to_string())
                    .unwrap_or_else(|| "application/octet-stream".to_string()),
                size: att.len(),
            })
            .collect();

        let references = msg
            .header_values("References")
            .filter_map(|v| v.as_text())
            .collect::<Vec<_>>()
            .join(" ");

        let detail = MailDetail {
            uid,
            subject: msg.subject().unwrap_or("(No Subject)").to_string(),
            from: format_addr_list(msg.from()),
            to: format_addr_list(msg.to()),
            cc: format_addr_list(msg.cc()),
            date: msg.date().map(|d| d.to_rfc3339()).unwrap_or_default(),
            message_id: msg.message_id().unwrap_or("").to_string(),
            references,
            html_body,
            text_body,
            attachments,
        };

        let _ = session.logout();
        Ok(detail)
    })
    .await
    .map_err(|e| format!("IMAP detail task failed: {e}"))?
}

#[tauri::command]
pub async fn set_gmail_message_flag(payload: ImapFlagPayload) -> Result<(), String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;
    let folder = payload.folder.unwrap_or_else(|| "INBOX".to_string());
    let uid = payload.uid;
    let action = payload.action;

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let resolved_folder = resolve_gmail_folder(&mut session, &folder);
        session
            .select(&resolved_folder)
            .map_err(|e| format!("Failed to open folder '{resolved_folder}': {e}"))?;

        let uid_str = uid.to_string();
        match action.as_str() {
            "read" => {
                session
                    .uid_store(&uid_str, "+FLAGS.SILENT (\\Seen)")
                    .map_err(|e| format!("Failed to mark read: {e}"))?;
            }
            "unread" => {
                session
                    .uid_store(&uid_str, "-FLAGS.SILENT (\\Seen)")
                    .map_err(|e| format!("Failed to mark unread: {e}"))?;
            }
            "star" => {
                session
                    .uid_store(&uid_str, "+FLAGS.SILENT (\\Flagged)")
                    .map_err(|e| format!("Failed to star message: {e}"))?;
            }
            "unstar" => {
                session
                    .uid_store(&uid_str, "-FLAGS.SILENT (\\Flagged)")
                    .map_err(|e| format!("Failed to unstar message: {e}"))?;
            }
            "delete" => {
                let trash_folder = resolve_gmail_folder(&mut session, "[Gmail]/Trash");
                session
                    .uid_mv(&uid_str, &trash_folder)
                    .or_else(|_| {
                        session
                            .uid_store(&uid_str, "+FLAGS.SILENT (\\Deleted)")
                            .map(|_| ())
                    })
                    .map_err(|e| format!("Failed to delete message: {e}"))?;
                let _ = session.expunge();
            }
            other => return Err(format!("Unknown action: {other}")),
        }

        let _ = session.logout();
        Ok(())
    })
    .await
    .map_err(|e| format!("IMAP flag task failed: {e}"))?
}

#[tauri::command]
pub async fn empty_gmail_trash(payload: ImapAuthPayload) -> Result<u32, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let trash_folder = resolve_gmail_folder(&mut session, "[Gmail]/Trash");
        let mailbox = session
            .select(&trash_folder)
            .map_err(|e| format!("Failed to open Trash folder: {e}"))?;

        let count = mailbox.exists;
        if count > 0 {
            session
                .store("1:*", "+FLAGS.SILENT (\\Deleted)")
                .map_err(|e| format!("Failed to mark Trash messages deleted: {e}"))?;
            session
                .expunge()
                .map_err(|e| format!("Failed to empty Trash: {e}"))?;
        }

        let _ = session.logout();
        Ok(count)
    })
    .await
    .map_err(|e| format!("IMAP empty Trash task failed: {e}"))?
}

#[tauri::command]
pub async fn fetch_gmail_labels(payload: ImapAuthPayload) -> Result<Vec<String>, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let list = session
            .list(Some(""), Some("*"))
            .map_err(|e| format!("Failed to list Gmail labels: {e}"))?;

        let mut labels = Vec::new();
        for name in list.iter() {
            let folder_name = name.name();
            if folder_name.eq_ignore_ascii_case("INBOX")
                || folder_name.starts_with("[Gmail]")
                || folder_name.starts_with("[Google Mail]")
            {
                continue;
            }
            let is_noselect = name
                .attributes()
                .iter()
                .any(|a| matches!(a, imap::types::NameAttribute::NoSelect));
            if is_noselect {
                continue;
            }
            labels.push(folder_name.to_string());
        }

        let _ = session.logout();
        labels.sort_by_key(|a| a.to_lowercase());
        Ok(labels)
    })
    .await
    .map_err(|e| format!("IMAP labels task failed: {e}"))?
}

#[tauri::command]
pub async fn set_gmail_message_label(payload: ImapLabelPayload) -> Result<(), String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;
    let folder = payload.folder.unwrap_or_else(|| "INBOX".to_string());
    let uid = payload.uid;
    let label = payload.label.trim().to_string();
    let enabled = payload.enabled;

    if label.is_empty() {
        return Err("Label name cannot be empty.".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let resolved_folder = resolve_gmail_folder(&mut session, &folder);
        session
            .select(&resolved_folder)
            .map_err(|e| format!("Failed to open folder '{resolved_folder}': {e}"))?;

        if enabled {
            let _ = session.create(&label);
        }

        let escaped = label.replace('\\', "\\\\").replace('"', "\\\"");
        let op = if enabled { "+X-GM-LABELS" } else { "-X-GM-LABELS" };
        let cmd = format!("{op} (\"{escaped}\")");
        session
            .uid_store(uid.to_string(), &cmd)
            .map_err(|e| format!("Failed to update label '{label}': {e}"))?;

        let _ = session.logout();
        Ok(())
    })
    .await
    .map_err(|e| format!("IMAP label update task failed: {e}"))?
}

#[tauri::command]
pub async fn fetch_gmail_unread_summary(payload: ImapAuthPayload) -> Result<MailUnreadSummary, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;

    tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        session
            .select("INBOX")
            .map_err(|e| format!("Failed to open INBOX: {e}"))?;

        let unseen = session
            .uid_search("UNSEEN")
            .map_err(|e| format!("Failed to search unread messages: {e}"))?;

        let unread_count = unseen.len() as u32;
        let mut latest_uids: Vec<u32> = unseen.into_iter().collect();
        latest_uids.sort_unstable();
        let top_uids: Vec<u32> = latest_uids.into_iter().rev().take(5).collect();
        let mut latest_messages = Vec::new();

        if !top_uids.is_empty() {
            let uid_set = top_uids
                .iter()
                .map(|u| u.to_string())
                .collect::<Vec<_>>()
                .join(",");
            if let Ok(fetches) = session.uid_fetch(
                uid_set,
                "(UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)])",
            ) {
                let parser = MessageParser::default();
                for fetch in fetches.iter() {
                    let Some(uid) = fetch.uid else {
                        continue;
                    };
                    let header_bytes = fetch.header().unwrap_or(&[]);
                    let parsed = parser.parse(header_bytes);
                    let (subject, from, to, date, message_id) = if let Some(msg) = parsed {
                        (
                            msg.subject().unwrap_or("(No Subject)").to_string(),
                            format_addr_list(msg.from()),
                            format_addr_list(msg.to()),
                            msg.date().map(|d| d.to_rfc3339()).unwrap_or_default(),
                            msg.message_id().unwrap_or("").to_string(),
                        )
                    } else {
                        ("(No Subject)".to_string(), String::new(), String::new(), String::new(), String::new())
                    };
                    latest_messages.push(MailSummary {
                        uid,
                        subject,
                        from,
                        to,
                        date,
                        is_read: false,
                        is_starred: false,
                        message_id,
                        labels: Vec::new(),
                    });
                }
                latest_messages.sort_by(|a, b| b.uid.cmp(&a.uid));
            }
        }

        let _ = session.logout();
        Ok(MailUnreadSummary {
            unread_count,
            latest_messages,
        })
    })
    .await
    .map_err(|e| format!("IMAP unread summary task failed: {e}"))?
}

fn sanitize_attachment_name(raw: &str) -> String {
    let base = Path::new(raw)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("attachment");
    let cleaned: String = base
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            c if c.is_control() => '_',
            c => c,
        })
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        "attachment".to_string()
    } else {
        trimmed.to_string()
    }
}

#[tauri::command]
pub async fn open_gmail_attachment(payload: ImapAttachmentQuery) -> Result<String, String> {
    let (email, app_password) = validate_credentials(&payload.email, &payload.app_password)?;
    let folder = payload.folder.unwrap_or_else(|| "INBOX".to_string());
    let uid = payload.uid;
    let index = payload.index;

    let saved_path = tauri::async_runtime::spawn_blocking(move || {
        let mut session = connect_imap(&email, &app_password)?;
        let resolved_folder = resolve_gmail_folder(&mut session, &folder);
        session
            .select(&resolved_folder)
            .map_err(|e| format!("Failed to open folder '{resolved_folder}': {e}"))?;

        let fetches = session
            .uid_fetch(uid.to_string(), "(UID BODY.PEEK[])")
            .map_err(|e| format!("Failed to fetch message {uid}: {e}"))?;
        let fetch = fetches
            .iter()
            .next()
            .ok_or_else(|| format!("Message {uid} not found."))?;
        let raw_body = fetch
            .body()
            .ok_or_else(|| "Message body was empty.".to_string())?;

        let msg = MessageParser::default()
            .parse(raw_body)
            .ok_or_else(|| "Failed to parse email MIME content.".to_string())?;

        let att = msg
            .attachments()
            .nth(index)
            .ok_or_else(|| "Attachment not found in message.".to_string())?;

        let filename = sanitize_attachment_name(att.attachment_name().unwrap_or("attachment"));
        let dir = std::env::temp_dir().join("flowsuite-attachments");
        fs::create_dir_all(&dir).map_err(|e| format!("Failed to create temp folder: {e}"))?;
        let out_path = dir.join(format!("{uid}-{index}-{filename}"));
        fs::write(&out_path, att.contents())
            .map_err(|e| format!("Failed to save attachment: {e}"))?;

        let _ = session.logout();
        Ok::<String, String>(out_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("IMAP attachment task failed: {e}"))??;

    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &saved_path])
            .spawn()
            .map_err(|e| format!("Failed to open attachment: {e}"))?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&saved_path)
            .spawn()
            .map_err(|e| format!("Failed to open attachment: {e}"))?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(&saved_path)
            .spawn()
            .map_err(|e| format!("Failed to open attachment: {e}"))?;
    }

    Ok(saved_path)
}
