// 4 robot mẫu FANROC, cách ghép cổng ThingBot theo đế bánh / cơ cấu và kiểm tra theo luật (spec 4.3).
// Đơn vị: mét. Kích thước theo bản dựng thử 3D, sẽ thay khi có STEP.
import type { PortValues } from './ports.ts'
import type { Ps2Button } from './programs.ts'
import { BALL_R, ZONES } from './layout.ts'
import { HOOK_LABEL, HOOK_LABEL_WINCH, HOOK_TIP, hookTop } from './ladder.ts'

export type RobotType = 'maker' | 'makerLift' | 'makerIntake' | 'makerPro' | 'ui' | 'co' | 'sort' | 'loCuon' | 'mangNghieng' | 'thungLat' | 'thangTruot' | 'cuuHoa' | 'sample' | 'sampleLeo' | 'sampleDaNang'
export type Drive = 'diff2' | 'omni' | 'mecanum'
export type Actuator = 'tt' | 's360'

export interface RobotDef {
  type: RobotType
  name: string
  /** w ngang, l dài, h cao. */
  size: { w: number; l: number; h: number }
  drives: Drive[]
  /** Cơ cấu gắn vào M3 / M4 khi dùng động cơ TT (hoặc S4 / S5 khi dùng servo 360). */
  mech: Partial<Record<'M3' | 'M4', string>>
  /** Servo cố định của robot. */
  servos: Partial<Record<'S1' | 'S2' | 'S3' | 'S4' | 'S5', string>>
  /** Sức chứa bóng (Xe Phân Loại: 5 + 5 hai ngăn). */
  storage: number
  /** Có chở được bóng nhẹ hai (HP) không. */
  hpLoad: boolean
  /** Có tay kẹp cờ không. */
  flag: boolean
  /**
   * Móc leo Thang Cứu Hỏa (luật V4): servo ở cổng `port`, giữ nút `button` của mẫu TeleOp là giơ móc (180°), nhả là hạ
   * (0°, kéo robot lên xà). Móc đặt ở tâm thân xe, mọi mẫu như nhau. Bỏ trống: robot không leo được (Sample).
   */
  hook?: { port: 'S1' | 'S2' | 'S4' | 'S5'; button: Ps2Button }
  /** Điểm nhả bóng: độ cao y và tầm với reach phía trước. */
  release: { y: number; reach: number }
  /** Mức mở rộng tối đa ra khỏi kích thước xuất phát. */
  maxExtend: number
  /**
   * Tay kẹp cờ do S1 điều khiển (ruling R17): ở S1 = 180° điểm kẹp vươn thêm `reach` tới trước và cao thêm `up`
   * (tuyến tính theo S1 / 180). Không có thì S1 không làm gì.
   */
  arm?: { reach: number; up: number }
  /**
   * Tay cờ quay (Sample đa năng): servo MG996R ở S4 quay cả tay dài `len` quanh trục cách tâm xe `z` tới trước, cao `y`:
   * S4 = 0° dựng đứng (lúc xuất phát, cờ nằm ngang phía sau), 180° nằm ngang tới trước để cắm. Kẹp lệch phải `side`.
   */
  swing?: { z: number; y: number; len: number; side: number }
  /**
   * Gàu xúc (Sample đa năng): S1 (MG996R) nâng tay gàu dài `len` quanh trục cách tâm xe `z`, cao `y`, từ góc `min` (S1 = 0°,
   * môi gàu sát sân) tới `max` (S1 = 180°, thu gọn lúc xuất phát); S3 (SG90) nghiêng gàu: < 90° ngửa giữ bóng, ≥ 90° úp đổ
   * bóng, `lanes` quả một lượt. Gàu hạ + xe tiến thì bóng lăn vào. Môi gàu cách trục nghiêng `lip`, lòng rộng `width`.
   */
  scoop?: { z: number; y: number; len: number; min: number; max: number; lip: number; width: number; lanes: number }
  /**
   * Mép trước của thân va chạm cách tâm xe, m; bỏ trống: `size.l` / 2. Sample đa năng: gàu thu gọn nhô ở trên cao, khung xe lùi
   * 3 cm phía dưới nên mũi khung tì sát được gờ núi.
   */
  hullFront?: number
  /** Đế 4 bánh thường, 4 động cơ TT lái kiểu xe tăng (drive diff2): M1 M3 hai bánh trái, M2 M4 hai bánh phải. */
  tank4?: boolean
  /**
   * Điểm kẹp cờ cách mũi khung lúc tay thu (S1 = 0), m; âm = lùi vào trong thân (R166, anh Tuấn 12/11: lúc xuất phát không
   * cơ cấu nào thò khỏi khung — cả lá cờ đang kẹp: đế Ø42, lá 90 mm). Tay S1 vươn thêm `arm.reach` từ đây. Bỏ trống:
   * dùng `release.reach` (điểm xả bóng).
   */
  flagGrip?: number
  /**
   * Bóng ra ở cửa máng thay cho `release` (Mẫu Maker: lồng ống cong xuống vòng cửa ra trước thân, servo S3 chặn cửa; không
   * có cơ cấu nâng hạ nên chỉ tới Rãnh 1). `reach` tính từ mũi khung (âm = lùi vào trong thân), `y` là tâm bóng so với sàn.
   */
  chute?: { reach: number; y: number; side?: number }
  /**
   * Cửa ra của lồng ở ĐUÔI xe (Mẫu Maker vẽ quay đầu, anh Tuấn chốt 10/11: hai càng lõm ủn bóng ở mũi, vòng cửa ra ở
   * đuôi): điểm xả là `chute` lật ra sau tâm xe — `reach` khi đó tính từ mép đuôi; bóng lăn ra phía sau.
   */
  chuteBehind?: boolean
  /**
   * Cửa ra của lồng ở S1 = 180° khi có servo MG996R nâng cửa lồng (mẫu Maker Nâng / Maker Pro): cửa ra đi thẳng từ `chute`
   * (S1 = 0°) tới đây theo S1 / 180 — với tới Rãnh 2–3. Phần vượt mũi khung tính vào mức mở rộng.
   */
  chuteLift?: { reach: number; y: number }
  /**
   * Thanh răng M4 trượt ngang trên nóc (họ Maker, CAD "Bộ thingbot mới"; luật V4 không còn giá cờ trên thanh): `end` = đầu
   * thanh cách tâm xe lúc thu hết, `front` = phần đầu kia nhô khỏi mép khung lúc thu (đẩy thanh thì đầu đó ngắn lại tối đa
   * chừng này), `forward` = thanh đẩy ra mũi (Mẫu Maker vẽ quay đầu, anh Tuấn chốt 10/11) thay vì lùi ra đuôi.
   */
  rack?: { end: number; front: number; forward: boolean }
  /** Dựng hình từ CAD Mẫu Maker (thân, lồng ống, thanh răng, bánh) và các phần cải tiến của nó. */
  cad?: 'maker'
  /**
   * Khung lô nghiêng ở mũi (Ver1 "Bộ thingbot mới", anh Tuấn 22/11): servo MG996R ở S1 xoay khung quanh trục ở mép mũi,
   * cao `pivotY`; đầu khung dài `len` đi từ góc `min` (S1 = 0°, hạ sát sân để lô cuốn bóng) tới `max` (S1 = 180°, dựng
   * đứng — lúc xuất phát). Lô dây chun quay bằng servo 360: quay vào là cuốn bóng (chỉ khi khung hạ), quay ra là nhả
   * bóng ở đầu khung — góc khung chọn độ cao đổ bóng. Thay cho `chute` / cửa xả S3.
   */
  tilt?: { len: number; pivotY: number; min: number; max: number }
  /**
   * Máng chữ V nằm chéo trên nóc (Onshape "Chốt đi", anh Tuấn 26/11): bóng Human Player bỏ vào đầu cao `rear` lăn xuống
   * đầu thấp `exit` ở mũi, servo SG90 (S3) chặn cửa. Toạ độ trong hình robot (m): x dương = bên trái, z dương = tới
   * trước; `y0` / `y1` là tâm bóng ở cửa ra / đầu cao. `chute` lấy cửa ra từ đây.
   */
  trough?: { exit: { x: number; z: number }; rear: { x: number; z: number }; y0: number; y1: number }
  /**
   * Thùng lật (Thùng Lật): servo MG996R ở S1 xoay cả thùng quanh bản lề ở đáy thành trước, góc thùng = góc S1. Bản lề
   * cách mũi khung `pivotReach` (âm = lùi vào thân), cao `pivotY`; thành trước cao `lip`, nghiêng quá `open` (độ) là
   * thành máng dốc cho bóng lăn ra ở mép thành, `lanes` quả một lượt trên bề ngang `width`. TeleOp lật tới `full` độ.
   */
  dump?: { pivotReach: number; pivotY: number; lip: number; open: number; full: number; lanes: number; width: number }
  /** Cửa xả S3 mở ra thành máng dốc vươn tới `release.reach` trước mũi (Thang Trượt): chỉ nhô khỏi khung lúc cửa mở. */
  ramp?: boolean
  /** Cơ cấu M3 / M4 mặc định của mẫu (không có: động cơ TT). */
  actuator?: Actuator
}

const MAKER: RobotDef = {
  type: 'maker', name: 'Mẫu Maker',
  size: { w: 0.24, l: 0.3, h: 0.216 },
  drives: ['diff2', 'omni', 'mecanum'],
  // Không xúc bóng trên sân (anh Tuấn chốt 06/11): về Khu Tiếp Tế để Human Player bỏ bóng vào lồng ống, 4 bóng là đầy;
  // servo S3 mở cửa ra cuối lồng; robot mẫu không có cơ cấu nâng hạ lồng nên chỉ tới Rãnh 1 (bậc thấp nhất).
  // Luật V4 (anh Tuấn chốt 12/11): họ Maker bỏ cắm cờ, cổng S2 (trước là kẹp cờ) làm móc leo xà.
  mech: { M4: 'Thanh trượt răng' },
  // S1 trống (luật V4: "nâng tay" chỉ nâng điểm kẹp cờ, họ Maker không còn cờ ⇒ bỏ hẳn, rà soát cuối 12/11).
  servos: { S2: HOOK_LABEL, S3: 'Cửa xả' },
  storage: 4, hpLoad: false, flag: false,
  hook: { port: 'S2', button: 'SQUARE' },
  // Thanh răng 300 mm, bánh răng giữa xe: lùi được ~200 mm (CAD) — đúng trần mở rộng 500 mm của luật.
  release: { y: 0.2, reach: 0.05 }, maxExtend: 0.2,
  // Thanh răng: lúc thu đầu thanh ngang mép khung (CAD 150 mm), đầu kia nhô 39 mm; đẩy hết thì nhô thêm 200 mm.
  rack: { end: 0.15, front: 0.039, forward: true },
  // Vòng cửa ra của lồng (CAD: tâm 68 mm trước tâm khung, cao 93 mm); bóng qua vòng rơi ra ở ~100 mm trước tâm.
  chute: { reach: -0.05, y: 0.093 },
  chuteBehind: true,
  cad: 'maker',
}

/** Cửa ra lồng nâng bằng servo MG996R ở S1 (thay "nâng tay"): S1 = 180° ⇒ cửa ra cao 210 mm, vượt mũi khung 130 mm. */
const CHUTE_LIFT = { reach: 0.13, y: 0.21 }
/** Ống lồng nối dài (in 3D / ống nhựa cùng cỡ) cho 8 bóng: miệng ống cao 350 mm (luật cho tới 850 mm). */
const TALL_H = 0.35

/** Khung lô nghiêng của Mẫu Lô Cuốn: dài 190 mm, trục cao 50 mm, từ −10° (đầu khung chạm sân) tới 90° (dựng đứng). */
const LO_TILT = { len: 0.19, pivotY: 0.05, min: (-10 * Math.PI) / 180, max: Math.PI / 2 }

/**
 * Máng Nghiêng theo CAD "Chốt đi" (đế 240 × 245, máng thò 35 mm khỏi mép trước tấm đế ⇒ dài 283; cao 137): cửa ra lệch
 * phải 57 mm, đầu cao lệch trái 44 mm, máng dài ~236 mm ⇒ 5 bóng; đáy máng dâng 40 mm từ cửa ra tới đầu cao.
 */
const MANG = { exit: { x: -0.057, z: 0.138 }, rear: { x: 0.044, z: -0.073 }, y0: 0.072, y1: 0.112 }
const MANG_L = 0.283

/**
 * Thùng Lật (CAD tham số cad/fanroc, 19/12): thùng 180 × 100 × 70 sau con lăn, bản lề 30 mm sau mũi. So với CAD, thùng dời
 * lên trước 50 mm để chừa tâm xe cho cần móc leo xà.
 */
const THUNG = { pivotReach: -0.03, pivotY: 0.069, lip: 0.07, open: 95, full: 120, lanes: 4, width: 0.18 }

export const ROBOTS: Record<RobotType, RobotDef> = {
  maker: MAKER,
  // Ba mẫu cải tiến chỉ dùng linh kiện có trong CAD "Bộ thingbot mới" (servo MG996R, động cơ TT, bánh D65, thanh răng).
  makerLift: {
    ...MAKER, chuteBehind: false, rack: { ...MAKER.rack!, forward: false }, type: 'makerLift', name: 'Maker Nâng',
    servos: { S1: 'Nâng cửa lồng (MG996R)', S2: HOOK_LABEL, S3: 'Cửa xả' },
    chuteLift: CHUTE_LIFT,
  },
  makerIntake: {
    ...MAKER, chuteBehind: false, rack: { ...MAKER.rack!, forward: false }, type: 'makerIntake', name: 'Maker Hút',
    size: { ...MAKER.size, h: TALL_H },
    mech: { M3: 'Con lăn hút', M4: 'Thanh trượt răng' },
    storage: 8,
  },
  makerPro: {
    ...MAKER, chuteBehind: false, rack: { ...MAKER.rack!, forward: false }, type: 'makerPro', name: 'Maker Pro',
    size: { ...MAKER.size, h: TALL_H },
    drives: ['omni', 'mecanum', 'diff2'],
    mech: { M3: 'Con lăn hút', M4: 'Thanh trượt răng' },
    servos: { S1: 'Nâng cửa lồng (MG996R)', S2: HOOK_LABEL, S3: 'Cửa xả' },
    storage: 8,
    chuteLift: CHUTE_LIFT,
  },
  ui: {
    type: 'ui', name: 'Xe Ủi',
    size: { w: 0.18, l: 0.24, h: 0.15 },
    drives: ['diff2'],
    mech: {},
    servos: { S1: 'Gàu hớt', S2: HOOK_LABEL },
    storage: 15, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
  },
  co: {
    type: 'co', name: 'Xe Cắm Cờ',
    size: { w: 0.185, l: 0.28, h: 0.25 },
    drives: ['diff2', 'omni'],
    mech: { M4: 'Nâng thùng' },
    servos: { S1: 'Vươn tay cờ', S2: 'Kẹp cờ', S3: 'Cửa thùng' },
    storage: 12, hpLoad: true, flag: true,
    // S1–S3 đã dùng cho cờ / thùng: móc ở S4 (bảng cổng ghi "S4: Móc leo xà (lò xo bật móc)"), nút R1 (□ vẫn là kẹp cờ).
    hook: { port: 'S4', button: 'R1' },
    release: { y: 0.2, reach: 0.05 }, maxExtend: 0.08,
    // Tay S1 vươn 0,215 m từ chỗ kẹp lúc thu (0,025 trong mũi) ⇒ duỗi hết, điểm kẹp ở mũi + 0,19 như trước R166.
    arm: { reach: 0.215, up: 0 },
    flagGrip: -0.025,
  },
  sort: {
    type: 'sort', name: 'Xe Phân Loại',
    size: { w: 0.24, l: 0.26, h: 0.16 },
    drives: ['diff2', 'mecanum', 'omni'],
    mech: { M3: 'Con lăn hút' },
    // S2 chọn ngăn (< 90° ngăn cam, ≥ 90° ngăn xanh), S3 là cửa xả của ngăn đang chọn.
    servos: { S1: HOOK_LABEL, S2: 'Chọn ngăn', S3: 'Cửa xả ngăn' },
    storage: 10, hpLoad: false, flag: false,
    hook: { port: 'S1', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
  },
  // Bản thử từ Onshape Ver1 (22/11): đế 4 bánh D65 như họ Maker, lô dây chun (servo 360) trên khung nghiêng MG996R, máng
  // cam chứa bóng sau khung. Mô phỏng dùng đế 2 bánh (4 bánh thường lái kiểu xe tăng như 2 bánh).
  loCuon: {
    type: 'loCuon', name: 'Lô Cuốn',
    size: { w: 0.24, l: 0.28, h: LO_TILT.pivotY + LO_TILT.len },
    drives: ['diff2'],
    actuator: 's360',
    mech: { M3: 'Lô cuốn' },
    servos: { S1: 'Nghiêng khung lô (MG996R)', S2: HOOK_LABEL },
    storage: 4, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
    tilt: LO_TILT,
  },
  // Bản đơn giản từ Onshape "Chốt đi" (26/11): đế 4 bánh D65 như Lô Cuốn, không cơ cấu nhặt bóng — về Khu Tiếp Tế nhận bóng
  // của Human Player vào máng chữ V, servo SG90 ở S3 làm chốt cửa máng. Cửa ra thấp ⇒ Rãnh 1 / Khu Chữa Cháy.
  mangNghieng: {
    type: 'mangNghieng', name: 'Máng Nghiêng',
    size: { w: 0.24, l: MANG_L, h: 0.137 },
    drives: ['diff2'],
    mech: {},
    servos: { S2: HOOK_LABEL, S3: 'Chốt máng (SG90)' },
    storage: 5, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
    trough: MANG,
    chute: { reach: MANG.exit.z - MANG_L / 2, y: MANG.y0, side: -MANG.exit.x },
  },
  // Ba mẫu từ bộ "6 robot mẫu FanRoc ThingBot" (19/12, cad/fanroc), anh Tuấn 26/12 cho thêm vào 0.9.10. CAD rộng 292 mm vì
  // bánh lắp ngoài; ở đây đế còn 240 mm (bánh nằm trong đế như Xe Phân Loại) để lọt hành lang ≈ 290 mm giữa hai núi.
  thungLat: {
    type: 'thungLat', name: 'Thùng Lật',
    size: { w: 0.24, l: 0.3, h: 0.14 },
    drives: ['diff2', 'mecanum', 'omni'],
    mech: { M3: 'Con lăn hút' },
    servos: { S1: 'Lật thùng (MG996R)', S2: HOOK_LABEL },
    storage: 12, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
    dump: THUNG,
  },
  // Giỏ chạy trên hai ray đứng (thanh răng M4), cửa giỏ mở ra thành máng dốc ngắn trước mũi: càng nâng cao bóng rơi càng xa.
  thangTruot: {
    type: 'thangTruot', name: 'Thang Trượt',
    size: { w: 0.24, l: 0.3, h: 0.455 },
    drives: ['diff2', 'mecanum', 'omni'],
    mech: { M3: 'Con lăn hút', M4: 'Thang nâng giỏ' },
    servos: { S2: HOOK_LABEL, S3: 'Cửa giỏ (SG90)' },
    storage: 8, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.11 }, maxExtend: 0.3,
    ramp: true,
  },
  // Lồng ống đứng 8 bóng như Maker Pro nhưng trên khung chung của bộ 6 robot, không có thanh răng nên còn trống M4.
  cuuHoa: {
    type: 'cuuHoa', name: 'Cứu Hỏa',
    size: { w: 0.24, l: 0.3, h: 0.41 },
    drives: ['diff2', 'mecanum', 'omni'],
    mech: { M3: 'Con lăn hút' },
    servos: { S1: 'Nâng máng ra (MG996R)', S2: HOOK_LABEL, S3: 'Cửa xả (SG90)' },
    storage: 8, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
    chute: { reach: -0.04, y: 0.093 },
    chuteLift: CHUTE_LIFT,
  },
  // Ba bản 3D Builds của anh Tuấn (02/01) trên cùng một đế: bốn bánh D65, bốn động cơ TT lái kiểu xe tăng. Hình lấy thẳng từ
  // bản vẽ (scripts/cad/build-sample.mjs). Sample chỉ nhả bóng: Human Player đặt một quả vào máng, SG90 nhả tấm đẩy dây thun.
  sample: {
    type: 'sample', name: 'Sample',
    size: { w: 0.244, l: 0.28, h: 0.135 },
    drives: ['diff2'], tank4: true,
    mech: {},
    servos: { S3: 'Nhả bóng (SG90)' },
    storage: 1, hpLoad: false, flag: false,
    // Đầu cao của máng nằm trên mặt xe; bóng trượt qua mũi rồi rơi.
    release: { y: 0.11, reach: 0.03 }, maxExtend: 0,
  },
  sampleLeo: {
    type: 'sampleLeo', name: 'Sample + leo',
    size: { w: 0.244, l: 0.28, h: 0.491 },
    drives: ['diff2'], tank4: true,
    mech: {},
    servos: { S2: HOOK_LABEL_WINCH, S3: 'Nhả bóng (SG90)' },
    storage: 1, hpLoad: false, flag: false,
    hook: { port: 'S2', button: 'SQUARE' },
    release: { y: 0.11, reach: 0.03 }, maxExtend: 0,
  },
  // Bỏ máng một bóng, gắn ba khối: gàu 16 bóng, tay cờ, cột leo. Đủ 4 động cơ và 5 servo.
  sampleDaNang: {
    type: 'sampleDaNang', name: 'Sample đa năng',
    size: { w: 0.257, l: 0.291, h: 0.491 },
    drives: ['diff2'], tank4: true,
    mech: {},
    servos: { S1: 'Nâng gàu (MG996R)', S2: 'Cửa kẹp cờ (SG90)', S3: 'Nghiêng gàu (SG90)', S4: 'Tay cờ (MG996R)', S5: HOOK_LABEL_WINCH },
    storage: 16, hpLoad: false, flag: true,
    hook: { port: 'S5', button: 'R1' },
    release: { y: 0.1, reach: 0.05 }, maxExtend: 0,
    hullFront: 0.1155,
    scoop: { z: 0.0565, y: 0.1465, len: 0.16, min: (-46 * Math.PI) / 180, max: (72 * Math.PI) / 180, lip: 0.039, width: 0.165, lanes: 4 },
    swing: { z: 0.0365, y: 0.1815, len: 0.285, side: 0.1055 },
  },
}

/** Góc tay gàu (rad, 0 = nằm ngang tới trước) ở S1 = `frac` × 180°. */
export const scoopAngle = (s: NonNullable<RobotDef['scoop']>, frac: number): number => s.min + (s.max - s.min) * Math.max(0, Math.min(1, frac))
/** Phần gàu nhô khỏi mũi khung (gàu ngửa), m. */
export function scoopOverhang(def: RobotDef, frac: number): number {
  const s = def.scoop
  return s ? Math.max(0, s.z + s.len * Math.cos(scoopAngle(s, frac)) + s.lip - def.size.l / 2) : 0
}

/** Góc khung lô (rad, 0 = nằm ngang tới trước) ở S1 = `frac` × 180°. */
export function tiltAngle(t: NonNullable<RobotDef['tilt']>, frac: number): number {
  return t.min + (t.max - t.min) * Math.max(0, Math.min(1, frac))
}

export interface RobotConfig { type: RobotType; drive: Drive; actuator: Actuator }

type Port = keyof PortValues
type WheelKey = 'L' | 'R' | 'FL' | 'FR' | 'RL' | 'RR'

export interface PortMap {
  wheels: Record<WheelKey, Port | undefined>
  intake?: Port
  lift?: Port
  intakeKind?: 'motor' | 's360'
  liftKind?: 'motor' | 's360'
}

/** Đế 4 bánh đa hướng buộc cơ cấu dùng servo 360 (M3/M4 đã thành bánh sau). */
const effectiveActuator = (cfg: RobotConfig): Actuator => (cfg.drive === 'diff2' ? cfg.actuator : 's360')

export function portMap(cfg: RobotConfig): PortMap {
  const def = ROBOTS[cfg.type]
  const four = cfg.drive !== 'diff2'
  const s360 = effectiveActuator(cfg) === 's360'
  const wheels: PortMap['wheels'] = four
    ? { L: undefined, R: undefined, FL: 'M1', FR: 'M2', RL: 'M3', RR: 'M4' }
    : { L: 'M1', R: 'M2', FL: undefined, FR: undefined, RL: def.tank4 ? 'M3' : undefined, RR: def.tank4 ? 'M4' : undefined }
  const map: PortMap = { wheels }
  if (def.mech.M3) { map.intake = s360 ? 'S4' : 'M3'; map.intakeKind = s360 ? 's360' : 'motor' }
  if (def.mech.M4) { map.lift = s360 ? 'S5' : 'M4'; map.liftKind = s360 ? 's360' : 'motor' }
  return map
}

/** Tên đế bánh để hiện cho người dùng. */
export const driveName = (type: RobotType, d: Drive): string =>
  ROBOTS[type].tank4 ? '4 bánh kiểu xe tăng' : { diff2: '2 bánh', omni: '4 bánh omni', mecanum: '4 bánh mecanum' }[d]

const mm = (m: number): number => Math.round(m * 1000)

/**
 * Ô "kiểm tra theo luật": kích thước xuất phát, mức mở rộng, số động cơ TT / 4, số servo / 5.
 * `armFrac` = S1 / 180 của tay kẹp cờ (0…1); phần tay vươn tới trước tính vào mức mở rộng.
 */
export function ruleChecks(cfg: RobotConfig, extendNow: number, armFrac = 0): { ok: boolean | 'note'; text: string }[] {
  const def = ROBOTS[cfg.type]
  const s360 = effectiveActuator(cfg) === 's360'
  const mechCount = Object.keys(def.mech).length
  const motors = (cfg.drive === 'diff2' && !def.tank4 ? 2 : 4) + (s360 ? 0 : mechCount)
  // Móc ở cổng ngoài `servos` (Xe Cắm Cờ: S4) vẫn là một servo.
  const hookExtra = !def.hook || def.hook.port in def.servos ? 0 : 1
  const servos = Object.keys(def.servos).length + (s360 ? mechCount : 0) + hookExtra
  // R01 tính cả móc đã thu (0°): cần ống lồng đứng ở tâm nóc, thanh ngang chữ J vươn HOOK_TIP.reach khỏi tâm.
  const w = Math.max(def.size.w, 2 * HOOK_TIP.reach)
  const l = Math.max(def.size.l, 2 * HOOK_TIP.reach)
  // …và cả lá cờ đang kẹp (R166: lúc xuất phát cờ nằm trong khung, chỉ đỉnh cột cờ cao hơn nóc).
  const h = Math.max(def.size.h, hookTop(def, 0, false), def.flag ? flagEnvelope(def, 0, 0).y1 : 0)
  const startOk = Math.max(w, l) <= 0.3 + 1e-9 && h <= 0.85 + 1e-9
  // Khung lô (Lô Cuốn) đổi góc liên tục: phần vươn của nó đã nằm trong `extendNow` (RobotBody.extension), không cộng lại.
  // Gàu và tay cờ quay cũng vậy.
  const chuteReach = def.tilt || def.scoop ? 0 : Math.max(0, chuteExit(def, armFrac)?.reach ?? 0)
  const extent = Math.max(w, l) + extendNow + armOverhang(def, armFrac) + chuteReach
  const out: { ok: boolean | 'note'; text: string }[] = [
    { ok: startOk, text: `R01 kích thước xuất phát (cả móc đã thu): ${mm(w)} × ${mm(l)} × ${mm(h)} mm (giới hạn 300 × 300 × 850 mm)` },
    { ok: extent <= 0.5 + 1e-9, text: `Mở rộng một chiều: ${mm(extent)} mm / 500 mm` },
    { ok: motors <= 4, text: `Động cơ TT: ${motors} / 4` },
    { ok: servos <= 5, text: `Servo: ${servos} / 5` },
  ]
  if (cfg.type === 'ui') {
    const safe = ZONES.ladder.red.x1 - ZONES.ladder.red.x0
    out.push({ ok: 2 * w <= safe + 1e-9, text: `Hai Xe Ủi cạnh nhau: 2 × ${mm(w)} mm ≤ ${mm(safe)} mm (ô Thang Cứu Hỏa)` })
  }
  return out
}

/**
 * Cơ cấu M4 đẩy điểm kẹp cờ theo hướng nào: Xe Cắm Cờ nâng thùng lên, Thang Trượt nâng giỏ. Họ Maker (luật V4, chốt 12/11) không còn mang cờ:
 * thanh răng M4 giữ nguyên hình CAD nhưng không đẩy điểm kẹp nào nên không có ở đây.
 */
export const LIFT_AXIS: Partial<Record<RobotType, 'forward' | 'up'>> = { co: 'up', thangTruot: 'up' }

/** Cửa ra của lồng ở S1 = `frac` × 180° (m, `reach` tính từ mũi khung), hoặc null nếu robot xả bóng theo `release`. */
export function chuteExit(def: RobotDef, frac: number): { reach: number; y: number } | null {
  if (def.tilt) {
    const a = tiltAngle(def.tilt, frac)
    return { reach: def.tilt.len * Math.cos(a), y: def.tilt.pivotY + def.tilt.len * Math.sin(a) }
  }
  if (def.dump) {
    // Mép thành trước của thùng; tâm bóng nằm trên mặt trong của thành.
    const a = Math.max(0, Math.min(1, frac)) * Math.PI
    const { pivotReach, pivotY, lip } = def.dump
    return { reach: pivotReach + lip * Math.sin(a), y: pivotY + lip * Math.cos(a) + BALL_R }
  }
  if (def.scoop) {
    // Gàu úp xuống: bóng rời môi gàu, lúc đó môi chúc 50° dưới mặt ngang.
    const a = scoopAngle(def.scoop, frac)
    const { z, y, len, lip } = def.scoop
    return { reach: z + len * Math.cos(a) + lip * 0.64 - def.size.l / 2, y: Math.max(BALL_R + 0.002, y + len * Math.sin(a) - lip * 0.77 + BALL_R) }
  }
  const c = def.chute
  if (!c) return null
  const t = def.chuteLift
  if (!t) return c
  const f = Math.max(0, Math.min(1, frac))
  return { reach: c.reach + (t.reach - c.reach) * f, y: c.y + (t.y - c.y) * f }
}

/**
 * Chỗ quả bóng thứ `n` đang chở, trong hệ hình robot (gốc tâm xe trên sàn, +x bên trái, mũi +z), m — ba mẫu có thùng /
 * giỏ / ống riêng; null: cảnh 3D xếp theo cách của mẫu đó.
 */
export function heldSlot(def: RobotDef, n: number, extend: number, armFrac: number): { x: number; y: number; z: number } | null {
  if (def.dump) {
    // Trong thùng: 4 quả một hàng, 2 hàng một lớp; cả thùng xoay quanh bản lề.
    const a = armFrac * Math.PI
    const up = 0.023 + Math.floor(n / 8) * 0.036
    const back = 0.026 + (Math.floor(n / 4) % 2) * 0.042
    const z0 = def.size.l / 2 + def.dump.pivotReach
    return {
      x: ((n % 4) - 1.5) * 0.042,
      y: def.dump.pivotY + up * Math.cos(a) + back * Math.sin(a),
      z: z0 + up * Math.sin(a) - back * Math.cos(a),
    }
  }
  if (def.type === 'thangTruot')
    return { x: ((n % 3) - 1) * 0.0405, y: def.release.y + extend + Math.floor(n / 6) * 0.036, z: 0.108 - (Math.floor(n / 3) % 2) * 0.042 }
  if (def.scoop) {
    // Trong gàu ngửa: hai lớp, mỗi lớp hai hàng bốn quả; gàu đi theo tay gàu. Lòng gàu tính từ trục nghiêng.
    const a = scoopAngle(def.scoop, armFrac)
    return {
      x: ((n % 4) - 1.5) * 0.041, y: def.scoop.y + def.scoop.len * Math.sin(a) - 0.008 + Math.floor(n / 8) * 0.036,
      z: def.scoop.z + def.scoop.len * Math.cos(a) + 0.02 - (Math.floor(n / 4) % 2) * 0.041,
    }
  }
  if (def.type === 'sample' || def.type === 'sampleLeo') return { x: 0.04, y: 0.074, z: -0.093 }
  if (def.type === 'cuuHoa') return { x: 0.055, y: 0.09 + n * 0.0405, z: 0 }
  return null
}

/**
 * Phần tay kẹp cờ nhô khỏi mũi khung ở S1 = `armFrac` × 180°, m (R166): điểm kẹp bắt đầu trong thân (`flagGrip` < 0) nên
 * tay thu hay mới vươn một đoạn thì chưa thò ra; duỗi hết Xe Cắm Cờ nhô 0,19.
 */
export function armOverhang(def: RobotDef, armFrac: number): number {
  return def.arm ? Math.max(0, (def.flagGrip ?? 0) + armFrac * def.arm.reach) : 0
}

/** Tay cờ quay ở S4 = `frac` × 180°: đầu kẹp cách tâm xe `z` tới trước, cao `y` (m); `a` = góc tay (rad, 0 = nằm ngang). */
export function swingTip(s: NonNullable<RobotDef['swing']>, frac: number): { z: number; y: number; a: number } {
  const a = (1 - Math.max(0, Math.min(1, frac))) * (Math.PI / 2)
  return { z: s.z + s.len * Math.cos(a), y: s.y + s.len * Math.sin(a), a }
}

/**
 * Lá Cờ vẽ trên hình (view/robotModels.ts makeFlag dùng chung số này), m: đế trụ bán kính `baseR` cao `baseH`, cột `pole`,
 * lá `clothW` × `clothH` treo về phía +x của cột. Đang kẹp: đáy đế dưới điểm kẹp `gripDrop` (nửa má kẹp 18 mm).
 */
export const FLAG_SHAPE = { baseR: 0.021, baseH: 0.045, pole: 0.135, clothW: 0.09, clothH: 0.06, gripDrop: 0.009 }

/** Tay cờ quay kẹp vào cán, ngay trên đế cờ: đáy đế dưới điểm kẹp chừng này (bản vẽ Sample đa năng), m. */
const SWING_DROP = 0.06

/**
 * Hộp bao lá cờ đang kẹp (đế + cột + lá) trong hệ toạ độ hình robot (gốc tâm xe trên sàn, mũi +z, ngang x), m — R166:
 * lúc xuất phát (tay thu, thùng hạ) hộp này phải nằm trọn trong khung w × l; R01 tính cả đỉnh cờ.
 */
export function flagEnvelope(def: RobotDef, extend: number, armFrac: number): { x0: number; x1: number; z0: number; z1: number; y1: number } {
  const g = localGripPoint(def, extend, armFrac)
  const F = FLAG_SHAPE
  if (def.swing) {
    // Cờ quay theo tay: tay đứng thì cán cờ nằm ngang chỉ về đuôi; lá nằm trong mặt phẳng đứng, sát bên tay.
    const { a } = swingTip(def.swing, armFrac)
    const ends = [-SWING_DROP, F.baseH + F.pole - SWING_DROP].map((t) => ({ z: g.z - t * Math.sin(a), y: g.y + t * Math.cos(a) }))
    return {
      x0: g.x - F.baseR, x1: g.x + F.baseR,
      z0: Math.min(...ends.map((e) => e.z)) - F.baseR * Math.cos(a), z1: Math.max(...ends.map((e) => e.z)) + F.baseR * Math.cos(a),
      y1: Math.max(...ends.map((e) => e.y)) + F.baseR * Math.sin(a),
    }
  }
  return {
    x0: g.x - F.baseR, x1: g.x + Math.max(F.baseR, F.clothW),
    z0: g.z - F.baseR, z1: g.z + F.baseR,
    y1: g.y - F.gripDrop + F.baseH + F.pole,
  }
}

/** Điểm kẹp cờ trong hệ toạ độ của hình robot (gốc tâm xe trên sàn, mũi +z), m — như RobotBody.gripPoint. */
export function localGripPoint(def: RobotDef, extend: number, armFrac: number): { x: number; y: number; z: number } {
  if (def.swing) {
    const t = swingTip(def.swing, armFrac)
    return { x: -def.swing.side, y: t.y, z: t.z }
  }
  const axis = LIFT_AXIS[def.type]
  const up = axis === 'up' ? extend : 0
  const arm = armFrac * (def.arm?.reach ?? 0)
  const y = def.release.y + up + armFrac * (def.arm?.up ?? 0)
  return { x: 0, y, z: def.size.l / 2 + (def.flagGrip ?? def.release.reach) + (axis === 'forward' ? extend : 0) + arm }
}

/** Phần thanh răng M4 nhô khỏi mép khung (ra trước mũi với `rack.forward`, còn lại ra sau đuôi), m; robot không có thanh 0. */
export function rackOverhang(def: RobotDef, extend: number): number {
  return def.rack ? Math.max(0, def.rack.end + extend - def.size.l / 2) : 0
}

/**
 * Mức mở rộng một chiều theo luật của thanh răng: phần nhô ra trừ phần đầu kia ngắn lại (thanh trượt thì đầu bên kia
 * cũng thụt vào), m; robot không có thanh 0.
 */
export function rackExtent(def: RobotDef, extend: number): number {
  return Math.max(0, rackOverhang(def, extend) - Math.min(extend, def.rack?.front ?? 0))
}
