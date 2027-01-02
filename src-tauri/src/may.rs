// CPU / RAM của cả máy cho nhật ký mạng sau trận (0.9.11, R222): trang web không tự đo được. Chỉ đọc ba con số, không đọc
// tên tiến trình hay thông tin người dùng.
use std::sync::Mutex;
use sysinfo::System;

#[derive(Default)]
pub struct MayState(Mutex<System>);

#[derive(serde::Serialize)]
pub struct May {
    /// Phần trăm CPU cả máy từ lần hỏi trước (lần đầu: 0).
    cpu: f32,
    ram_mb: u64,
    tong_mb: u64,
}

fn doc(s: &mut System) -> May {
    s.refresh_cpu_usage();
    s.refresh_memory();
    May { cpu: s.global_cpu_usage(), ram_mb: s.used_memory() >> 20, tong_mb: s.total_memory() >> 20 }
}

#[tauri::command]
pub fn may_tai(state: tauri::State<'_, MayState>) -> Result<May, String> {
    Ok(doc(&mut *state.0.lock().map_err(|e| e.to_string())?))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_plausible_numbers() {
        let mut s = System::new();
        doc(&mut s);
        std::thread::sleep(sysinfo::MINIMUM_CPU_UPDATE_INTERVAL);
        let m = doc(&mut s);
        assert!((0.0..=100.5).contains(&m.cpu));
        assert!(m.tong_mb > 0 && m.ram_mb > 0 && m.ram_mb <= m.tong_mb);
    }
}
