// Dữ liệu Workshop cơ cấu: 10 module, 10 nhiệm vụ, 10 robot mẫu (3 bản Sample + 7 robot của Doc tổng hợp).
// Câu chữ nhiệm vụ: nháp, chờ anh Tuấn duyệt.
// Khớp (origin / axis / limit / at / drive) chép nguyên từ scripts/workshop/joints.json — xem README ở đó.
import m01 from './data/m01.json' with { type: 'json' };
import m02 from './data/m02.json' with { type: 'json' };
import m03 from './data/m03.json' with { type: 'json' };
import m04 from './data/m04.json' with { type: 'json' };
import m05 from './data/m05.json' with { type: 'json' };
import m06 from './data/m06.json' with { type: 'json' };
import m07 from './data/m07.json' with { type: 'json' };
import m08 from './data/m08.json' with { type: 'json' };
import m09 from './data/m09.json' with { type: 'json' };
import m10 from './data/m10.json' with { type: 'json' };
import missions from './data/missions.json' with { type: 'json' };
import robots7 from './data/robots7.json' with { type: 'json' };
import type { ModuleDef, NhiemVu, Robot7 } from './types.ts';

// JSON được suy kiểu rộng (string, number[]); hình dạng đúng do data.test.ts + validateModule kiểm.
export const MODULES: ModuleDef[] = [m01, m02, m03, m04, m05, m06, m07, m08, m09, m10] as unknown as ModuleDef[];
export const NHIEM_VU: NhiemVu[] = missions as unknown as NhiemVu[];
export const ROBOTS7: Robot7[] = robots7 as unknown as Robot7[];

/** Trạng thái chung của mọi robot mẫu (7 robot theo Doc «Tổng hợp robot mẫu FanRoc», 3 bản Sample theo bản thiết kế). */
export const TRANG_THAI_ROBOT7 = 'Bản thiết kế 3D, chưa làm thật';
