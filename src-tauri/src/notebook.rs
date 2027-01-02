//! Đăng nhập TiFa bằng tài khoản Thing Notebook, theo đúng cách UrSim bản Tre Việt làm (tuanln/UrSim-rev,
//! server/cuMentor.ts `login`): mật khẩu gửi tới Notebook một lần (`POST /api/auth/login`, cùng thân cho cả hai cách
//! Notebook đăng nhập: tài khoản riêng của Notebook và dịch vụ tài khoản ThingEdu / Rogo theo `mode`), rồi hỏi
//! `GET /api/auth/me` bằng cookie phiên vừa nhận để biết ai (học sinh / mentor / admin) và mã Notebook của họ.
//! Mật khẩu và cookie phiên KHÔNG được giữ lại: trang chỉ nhận { kind, username, notebookId }.
//!
//! Tre Việt chạy bước này trên máy chủ game (trình duyệt không đọc được cookie httpOnly của Notebook). TiFa là app
//! desktop, chưa có máy chủ trung tâm, nên bước này chạy ở phần Rust của app (không bị CORS, đọc được Set-Cookie).

use serde::Serialize;
use std::time::Duration;

/// Notebook thật; đổi bằng biến môi trường TIFA_NOTEBOOK_URL (thử với Notebook chạy trên máy dev).
pub const NOTEBOOK_URL: &str = "https://notebook.thing.ai.vn";
const TIMEOUT: Duration = Duration::from_secs(15);
const KINDS: [&str; 3] = ["admin", "mentor", "student"];

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NotebookUser {
    /// "student" | "mentor" | "admin"
    pub kind: String,
    pub username: String,
    /// studentId / mentorId / "admin:<username>" (như notebookIdOf của Tre Việt)
    pub notebook_id: Option<String>,
}

/// Lỗi đã viết sẵn cho học sinh đọc (cùng lời với Tre Việt).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LoginError(pub String);

fn err<T>(s: &str) -> Result<T, LoginError> {
    Err(LoginError(s.to_string()))
}

/// Mã Notebook từ câu trả lời /api/auth/me (admin không có mã riêng).
pub fn notebook_id_of(who: &serde_json::Value, username: &str) -> Option<String> {
    let s = |k: &str| who.get(k).and_then(|v| v.as_str()).map(str::to_string);
    match who.get("kind").and_then(|v| v.as_str()) {
        Some("student") => s("studentId"),
        Some("mentor") => s("mentorId"),
        Some("admin") => Some(format!("admin:{username}")),
        _ => None,
    }
}

/// Thân gửi /api/auth/login: có "@" là người lớn (mentor, email), không thì học sinh (tên đăng nhập hoặc mã tb…).
pub fn login_body(username: &str, password: &str) -> serde_json::Value {
    if username.contains('@') {
        serde_json::json!({ "mode": "adult", "email": username, "username": username, "password": password })
    } else {
        serde_json::json!({ "mode": "student", "login": username, "username": username, "password": password })
    }
}

/// Cookie phiên trong các dòng Set-Cookie: tn_session / tn_access / tn_refresh, bỏ dòng xoá cookie (giá trị rỗng).
pub fn session_cookies<'a>(set_cookies: impl IntoIterator<Item = &'a str>) -> Vec<String> {
    set_cookies
        .into_iter()
        .filter_map(|c| {
            let pair = c.split(';').next()?.trim();
            let (name, value) = pair.split_once('=')?;
            (matches!(name, "tn_session" | "tn_access" | "tn_refresh") && !value.is_empty()).then(|| pair.to_string())
        })
        .collect()
}

/// Đăng nhập Notebook ở `base`. Trả người đã đăng nhập, hoặc lời báo lỗi cho học sinh.
pub async fn login(client: &reqwest::Client, base: &str, username: &str, password: &str) -> Result<NotebookUser, LoginError> {
    let username = username.trim().to_lowercase();
    let adult = username.contains('@');
    let max = if adult { 254 } else { 50 };
    if username.chars().count() < 2 || username.chars().count() > max || password.is_empty() || password.chars().count() > 200 {
        return err("Nhập tên đăng nhập và mật khẩu Thing Notebook.");
    }
    let base = base.trim_end_matches('/');
    let r = match client.post(format!("{base}/api/auth/login")).json(&login_body(&username, password)).timeout(TIMEOUT).send().await {
        Ok(r) => r,
        Err(_) => return err("Không kết nối được Thing Notebook, thử lại sau nhé."),
    };
    let status = r.status().as_u16();
    if status == 400 || status == 401 {
        return err(if adult {
            "Sai email hoặc mật khẩu Thing Notebook."
        } else {
            "Sai tên đăng nhập hoặc mật khẩu Thing Notebook. Mentor đăng nhập bằng email."
        });
    }
    if status == 403 || status == 429 {
        let said: serde_json::Value = r.json().await.unwrap_or_default();
        let msg = said.get("error").and_then(|v| v.as_str()).filter(|s| !s.is_empty());
        return Err(LoginError(msg.unwrap_or("Thing Notebook không cho đăng nhập lúc này.").to_string()));
    }
    if !r.status().is_success() {
        return err("Thing Notebook đang bảo trì, thử lại sau ít phút nhé.");
    }
    let cookies = session_cookies(r.headers().get_all(reqwest::header::SET_COOKIE).iter().filter_map(|v| v.to_str().ok()));
    if cookies.is_empty() {
        let said: serde_json::Value = r.json().await.unwrap_or_default();
        if said.get("status").and_then(|v| v.as_str()) == Some("password_change_required") {
            return err("Thing Notebook yêu cầu em đổi mật khẩu: vào notebook.thing.ai.vn đăng nhập và đổi mật khẩu, rồi quay lại đây.");
        }
        return err("Thing Notebook trả lời lạ, thử lại sau nhé.");
    }
    let who: serde_json::Value = match client
        .get(format!("{base}/api/auth/me"))
        .header(reqwest::header::COOKIE, cookies.join("; "))
        .timeout(TIMEOUT)
        .send()
        .await
    {
        Ok(me) => me.json().await.unwrap_or_default(),
        Err(_) => return err("Không kết nối được Thing Notebook, thử lại sau nhé."),
    };
    let name = who.get("username").and_then(|v| v.as_str()).filter(|s| !s.is_empty()).unwrap_or(&username).to_lowercase();
    match who.get("kind").and_then(|v| v.as_str()) {
        Some(k) if KINDS.contains(&k) => Ok(NotebookUser { kind: k.to_string(), notebook_id: notebook_id_of(&who, &name), username: name }),
        _ => err("Sai tên đăng nhập hoặc mật khẩu Thing Notebook."),
    }
}

/// Lệnh của trang: đăng nhập Thing Notebook. Lỗi là câu đọc được cho học sinh.
#[tauri::command]
pub async fn notebook_login(username: String, password: String) -> Result<NotebookUser, String> {
    let base = std::env::var("TIFA_NOTEBOOK_URL").ok().filter(|s| !s.trim().is_empty()).unwrap_or_else(|| NOTEBOOK_URL.to_string());
    // Mỗi lần một client mới, không giữ cookie: phiên Notebook chỉ dùng cho câu hỏi /api/auth/me ngay sau đó.
    let client = reqwest::Client::builder().user_agent(concat!("TiFa/", env!("CARGO_PKG_VERSION"))).build().map_err(|e| e.to_string())?;
    login(&client, &base, &username, &password).await.map_err(|e| e.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};

    #[test]
    fn body_by_kind_of_account() {
        assert_eq!(login_body("tb100001", "x")["mode"], "student");
        assert_eq!(login_body("tb100001", "x")["login"], "tb100001");
        assert_eq!(login_body("co@truong.vn", "x")["mode"], "adult");
        assert_eq!(login_body("co@truong.vn", "x")["email"], "co@truong.vn");
    }

    #[test]
    fn only_session_cookies_with_values() {
        let got = session_cookies(["tn_session=abc; Path=/; HttpOnly", "other=1", "tn_refresh=; Max-Age=0", "tn_access=xyz"]);
        assert_eq!(got, vec!["tn_session=abc".to_string(), "tn_access=xyz".to_string()]);
    }

    #[test]
    fn ids_by_kind() {
        let s = serde_json::json!({ "kind": "student", "studentId": "s1" });
        let m = serde_json::json!({ "kind": "mentor", "mentorId": "m1" });
        let a = serde_json::json!({ "kind": "admin" });
        assert_eq!(notebook_id_of(&s, "an").as_deref(), Some("s1"));
        assert_eq!(notebook_id_of(&m, "co").as_deref(), Some("m1"));
        assert_eq!(notebook_id_of(&a, "boss").as_deref(), Some("admin:boss"));
    }

    /// Notebook giả: /api/auth/login trả `login` (dòng trạng thái + header + thân), /api/auth/me trả `me` khi có cookie.
    async fn fake_notebook(login: &'static str, me: &'static str) -> String {
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let addr = l.local_addr().unwrap();
        tokio::spawn(async move {
            loop {
                let Ok((mut s, _)) = l.accept().await else { return };
                let mut buf = vec![0u8; 8192];
                let n = s.read(&mut buf).await.unwrap_or(0);
                let req = String::from_utf8_lossy(&buf[..n]).to_string();
                let reply = if req.starts_with("POST /api/auth/login") {
                    login.to_string()
                } else if req.starts_with("GET /api/auth/me") && req.to_lowercase().contains("cookie: tn_session=abc") {
                    format!("HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{me}", me.len())
                } else {
                    "HTTP/1.1 401 Unauthorized\r\ncontent-length: 0\r\nconnection: close\r\n\r\n".to_string()
                };
                let _ = s.write_all(reply.as_bytes()).await;
            }
        });
        format!("http://{addr}")
    }

    const OK_LOGIN: &str = "HTTP/1.1 200 OK\r\nset-cookie: tn_session=abc; Path=/; HttpOnly\r\ncontent-type: application/json\r\ncontent-length: 2\r\nconnection: close\r\n\r\n{}";

    #[tokio::test]
    async fn student_signs_in() {
        let base = fake_notebook(OK_LOGIN, r#"{"kind":"student","username":"An.Nguyen","studentId":"s-42"}"#).await;
        let u = login(&reqwest::Client::new(), &base, " TB100001 ", "pw").await.unwrap();
        assert_eq!(u, NotebookUser { kind: "student".into(), username: "an.nguyen".into(), notebook_id: Some("s-42".into()) });
    }

    #[tokio::test]
    async fn wrong_password() {
        let base = fake_notebook("HTTP/1.1 401 Unauthorized\r\ncontent-length: 0\r\nconnection: close\r\n\r\n", "{}").await;
        let e = login(&reqwest::Client::new(), &base, "co@truong.vn", "pw").await.unwrap_err();
        assert_eq!(e.0, "Sai email hoặc mật khẩu Thing Notebook.");
    }

    #[tokio::test]
    async fn password_change_required() {
        let body = r#"{"status":"password_change_required"}"#;
        let resp: &'static str = Box::leak(format!("HTTP/1.1 200 OK\r\ncontent-type: application/json\r\ncontent-length: {}\r\nconnection: close\r\n\r\n{body}", body.len()).into_boxed_str());
        let base = fake_notebook(resp, "{}").await;
        let e = login(&reqwest::Client::new(), &base, "tb100001", "pw").await.unwrap_err();
        assert!(e.0.contains("đổi mật khẩu"));
    }

    #[tokio::test]
    async fn notebook_down() {
        let e = login(&reqwest::Client::new(), "http://127.0.0.1:9", "tb100001", "pw").await.unwrap_err();
        assert_eq!(e.0, "Không kết nối được Thing Notebook, thử lại sau nhé.");
    }

    #[tokio::test]
    async fn too_short() {
        let e = login(&reqwest::Client::new(), "http://127.0.0.1:9", "a", "pw").await.unwrap_err();
        assert_eq!(e.0, "Nhập tên đăng nhập và mật khẩu Thing Notebook.");
    }
}
