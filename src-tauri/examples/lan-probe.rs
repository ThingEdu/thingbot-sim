//! Thử LAN hai máy thật bằng đúng mã của app (lan.rs: hub, đèn hiệu, dò phòng, ống nối), không cần mở giao diện.
//!   Máy chủ:  cargo run --example lan-probe -- host "Phòng thử"
//!   Máy khách: lan-probe guest            (tự dò phòng qua đèn hiệu)
//!             lan-probe guest 192.168.1.5 (nhập IP tay, như ô IP của app)
//! Máy chủ đóng vai trang Host: nối hub qua 127.0.0.1, trả lại mọi thư. Máy khách đo đèn hiệu, thời gian nối, độ trễ
//! khứ hồi 300 thư, một thư nhị phân 64 KiB, rồi thử khách thứ hai (phải bị từ chối "full").
use app_lib::lan;
use futures_util::{SinkExt, StreamExt};
use std::time::{Duration, Instant};
use tokio_tungstenite::{connect_async, tungstenite::Message};

const PROTO: u32 = 1;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let rt = tokio::runtime::Runtime::new().unwrap();
    match a.first().map(String::as_str) {
        Some("host") => rt.block_on(host(a.get(1).cloned().unwrap_or("Phòng thử LAN".into()))),
        Some("guest") => rt.block_on(guest(a.get(1).cloned())),
        _ => eprintln!("dùng: lan-probe host [tên] | lan-probe guest [ip]"),
    }
}

async fn host(name: String) {
    let hub = lan::start_hub(([0, 0, 0, 0], lan::HUB_PORT).into()).await.expect("không mở được cổng 47290");
    let _beacon = lan::start_beacon(name.clone(), hub.addr.port(), PROTO);
    println!("HOST '{name}' nghe {} · IP máy này: {:?}", hub.addr, lan::local_addrs());
    let (ws, _) = connect_async(format!("ws://127.0.0.1:{}", hub.addr.port())).await.unwrap();
    let (mut tx, mut rx) = ws.split();
    let t0 = Instant::now();
    while let Some(Ok(m)) = rx.next().await {
        match m {
            Message::Text(t) if t.contains("\"peer\"") => println!("[{:>6.1}s] {t}", t0.elapsed().as_secs_f32()),
            Message::Text(_) | Message::Binary(_) => {
                let _ = tx.send(m).await;
            }
            Message::Close(_) => break,
            _ => {}
        }
    }
}

async fn guest(ip: Option<String>) {
    let t0 = Instant::now();
    let list = lan::RoomList::default();
    let _l = lan::start_listener(list.clone(), lan::BEACON_PORT);
    let mut first = None;
    let mut rooms = vec![];
    while t0.elapsed() < Duration::from_secs(8) {
        rooms = list.list();
        if !rooms.is_empty() && first.is_none() {
            first = Some(t0.elapsed());
        }
        if first.is_some_and(|f| t0.elapsed() > f + Duration::from_secs(4)) {
            break;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    match first {
        Some(f) => println!("ĐÈN HIỆU: thấy phòng sau {:.1}s: {rooms:?}", f.as_secs_f32()),
        None => println!("ĐÈN HIỆU: 8s không thấy phòng nào (broadcast UDP {} bị chặn?)", lan::BEACON_PORT),
    }
    let addr = match ip.or_else(|| rooms.first().map(|r| r.addr.clone())) {
        Some(a) => a,
        None => return println!("Không có địa chỉ để nối."),
    };
    let remote = lan::parse_addr(&addr).expect("địa chỉ sai");
    let proxy = lan::start_proxy(remote).await.unwrap();
    let tc = Instant::now();
    let (ws, _) = match tokio::time::timeout(Duration::from_secs(5), connect_async(format!("ws://127.0.0.1:{}", proxy.port))).await {
        Ok(Ok(w)) => w,
        e => return println!("NỐI {remote}: HỎNG {e:?}"),
    };
    println!("NỐI {remote}: được sau {} ms", tc.elapsed().as_millis());
    let (mut tx, mut rx) = ws.split();
    let mut rtt = vec![];
    for i in 0..300 {
        let s = Instant::now();
        tx.send(Message::text(format!("{{\"t\":\"ping\",\"i\":{i}}}"))).await.unwrap();
        loop {
            match tokio::time::timeout(Duration::from_secs(3), rx.next()).await {
                Ok(Some(Ok(Message::Text(t)))) if t.contains(&format!("\"i\":{i}}}")) => break,
                Ok(Some(Ok(Message::Text(_) | Message::Ping(_) | Message::Pong(_)))) => continue,
                other => return println!("thư {i}: lỗi {other:?}"),
            }
        }
        rtt.push(s.elapsed().as_secs_f64() * 1000.0);
        tokio::time::sleep(Duration::from_millis(16)).await; // ~60 thư/giây như ảnh chụp trận
    }
    rtt.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let p = |q: f64| rtt[((rtt.len() - 1) as f64 * q) as usize];
    println!("KHỨ HỒI 300 thư: p50 {:.1} ms · p95 {:.1} ms · max {:.1} ms", p(0.5), p(0.95), p(1.0));
    let big = vec![7u8; 64 * 1024];
    let s = Instant::now();
    tx.send(Message::binary(big.clone())).await.unwrap();
    match tokio::time::timeout(Duration::from_secs(5), rx.next()).await {
        Ok(Some(Ok(Message::Binary(b)))) if b.len() == big.len() => println!("NHỊ PHÂN 64 KiB: về đủ sau {} ms", s.elapsed().as_millis()),
        o => println!("NHỊ PHÂN 64 KiB: lỗi {o:?}"),
    }
    // Khách thứ hai phải bị từ chối.
    let p2 = lan::start_proxy(remote).await.unwrap();
    match connect_async(format!("ws://127.0.0.1:{}", p2.port)).await {
        Ok((mut w, _)) => match tokio::time::timeout(Duration::from_secs(3), w.next()).await {
            Ok(Some(Ok(Message::Text(t)))) => println!("KHÁCH THỨ HAI: {t}"),
            o => println!("KHÁCH THỨ HAI: {o:?}"),
        },
        Err(e) => println!("KHÁCH THỨ HAI: không nối {e}"),
    }
    let _ = tx.send(Message::Close(None)).await;
    tokio::time::sleep(Duration::from_millis(300)).await;
}
