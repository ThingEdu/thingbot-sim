// Mô hình dữ liệu Workshop cơ cấu (thuần, không phụ thuộc three.js).
export type JointKind = 'revolute' | 'slider' | 'fixed';
export type Vec3 = [number, number, number];

export interface Joint {
  id: string;
  kind: JointKind;
  /** chi tiết cha */
  a: string;
  /** chi tiết con (chi tiết chuyển động) */
  b: string;
  /** điểm đặt khớp, hệ toạ độ đã lắp (khung GLB), m */
  origin: Vec3;
  axis: Vec3;
  /** rad (quay) hoặc m (trượt) */
  limit?: [number, number];
  /** giá trị khớp ở tư thế trong GLB (mặc định 0) */
  at?: number;
  /** giá trị = at + ratio × (giá trị khớp `from` − at của `from`) (rad/rad, m/rad hoặc rad/m) */
  drive?: { from: string; ratio: number };
  /** chỉ cho đổi theo dấu này, trừ khi nhả cóc */
  ratchet?: 1 | -1;
}

export interface Part {
  id: string;
  ten: string;
  node: string;
  vatLieu: string;
  soLuong: number;
  explode: Vec3;
}

export interface Buoc {
  parts: string[];
  truoc?: string[];
  viSaoSai: string;
}

export interface ModuleDef {
  id: string;
  so: number;
  ten: string;
  nhom: 'du' | 'thu' | 'tha' | 'co';
  viecTrenSan: string;
  ghiChu?: string;
  input: { joint: string; nhan: string; min: number; max: number };
  parts: Part[];
  joints: Joint[];
  order: Buoc[];
  readouts: { nhan: string; joint: string; donVi: 'deg' | 'mm'; heSo?: number }[];
}

export type KiemTra =
  | { kieu: 'daRa' }
  | { kieu: 'daGhep' }
  | { kieu: 'quayToi'; joint: string; giaTri: number }
  | { kieu: 'chon'; cauHoi: string; luaChon: string[]; dapAn: number };

export interface NhiemVu {
  id: string;
  module: string;
  cauHoiLon: string;
  buoc: string[];
  kiemTra: KiemTra[];
  goiY: string[];
}

export interface Robot7 {
  id: string;
  ten: string;
  manhNhat: string;
  sucChua: string;
  nang: string;
  /** Động cơ và servo; bỏ trống thì thẻ không hiện dòng này. */
  dongCo?: string;
  luuY: string;
  modules: number[];
  video: string;
}

export interface TrangThaiCoc {
  coc: Record<string, number>;
  nhaCoc: boolean;
}
