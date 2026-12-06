// Robot mẫu ThingCore của TiGO, theo mạch ThingCore thật (bản thiết kế ThingCore-RD32WB anh Tuấn gửi 06/12/2026):
// module ESP32-C3 WT32C3-S5, cầu H MX1508 lái 2 động cơ (M1 trái: IO2 tiến / IO10 lùi; M2 phải: IO6 tiến / IO5 lùi),
// cổng cảm biến 8 chân P1 (5V, SDA IO8, SCL IO9, 4 mắt hồng ngoại IO0/IO1/IO3/IO4, GND), nút BOOT (IO9) và EN, cầu đấu
// pin P2. Đây đúng là mạch CoBot trong ThingBlock nên robot lập trình bằng khối CoBot (thingcore/). Không có cổng servo, nhưng SG90 nhỏ cắm thẳng IO7 được (Xe Đặt Dầm); các
// cơ cấu khác là càng in 3D thụ động. Kích thước khung 150 × 150 mm và vị trí mắt là ƯỚC LƯỢNG — sửa ở đây khi có số đo thật.

/** Chân analog của 4 mắt dò line (mắt 1…4 từ trái sang phải = IO4, IO3, IO1, IO0, như gói CoBot). */
export type SensorPin = 0 | 1 | 3 | 4

export type ToolKind = 'plow' | 'comb' | 'cradle' | 'plate' | 'clamp'

/**
 * Càng thụ động. Càng trước (`plow` khay ủi 3 làn, `comb` lược 3 khe) ôm vật khi xe TIẾN hay quay, nhả khi xe LÙI.
 * Càng sau (`cradle` nạng chữ U, `plate` tấm đẩy phẳng) ôm dầm khi xe LÙI, nhả khi xe TIẾN. Vùng ôm tính từ mép khung ra
 * ngoài. `clamp` là tấm kẹp bên TRÁI xe có tay móc servo SG90: giữ dầm dọc theo hông xe, chỉ nhả khi servo quay tới góc
 * mở (`openDeg` trở lên); `width` là chiều dài tấm kẹp, `depth` là bề dày phần nhô ra hông.
 */
export interface Tool {
  kind: ToolKind
  name: string
  /** Bề rộng vùng ôm (ngang xe). */
  width: number
  /** Độ sâu vùng ôm, tính từ mép khung. */
  depth: number
  /** Số làn / khe (vẽ vách ngăn). */
  lanes: number
  /** Kẹp servo: góc (độ) từ đó trở lên là tay móc mở, dầm được nhả. */
  openDeg?: number
}

export interface LineSensor {
  pin: SensorPin
  /** Số mắt 1…4 trên khối "đọc mắt". */
  eye: 1 | 2 | 3 | 4
  name: string
  /** Vị trí so với tâm xe: x sang phải, y tới trước. */
  x: number
  y: number
}

export type RobotId = 'coban' | 'sieuam' | 'cachly' | 'cuuthuong' | 'xeluoc' | 'xedatdam'

export interface RobotTemplate {
  id: RobotId
  name: string
  /** Một câu: robot này làm gì. */
  role: string
  color: string
  /** Khung: rộng (ngang) × dài (dọc). */
  w: number
  l: number
  /** Khoảng cách hai bánh. */
  track: number
  line: LineSensor[]
  /** Cảm biến siêu âm ở mũi xe (TRIG IO3, ECHO IO4 qua cổng P1 — xem SONAR_PINS). */
  sonar: boolean
  front?: Tool
  rear?: Tool
  /** Kẹp bên trái (servo SG90 ở chân SERVO_PIN). */
  side?: Tool
  /** Bảng linh kiện. */
  bom: { part: string; qty: number; note?: string }[]
  /** Các bước lắp ráp. */
  steps: string[]
  /** Đấu dây: cổng trên mạch → linh kiện. */
  wiring: [string, string][]
}

/** Siêu âm cắm cổng cảm biến P1, dùng hai chân mắt IO3 (TRIG) và IO4 (ECHO) — robot Siêu âm không gắn thanh mắt.
 *  Ước lượng: đổi nếu đội dùng chân khác (IO20/IO21 bị khối CoBot dùng cho đèn). */
export const SONAR_PINS = { trig: 3, echo: 4 } as const

/** Servo SG90 cắm thẳng chân IO7 (hàng chân P4, 5V lấy từ header) — mạch ThingCore không có cổng servo riêng. */
export const SERVO_PIN = 7

const BASE_BOM = [
  { part: 'Mạch ThingCore (ESP32-C3 WT32C3-S5, cầu H MX1508, cổng USB-C)', qty: 1 },
  { part: 'Động cơ giảm tốc + bánh 65 mm', qty: 2, note: 'M1 trái, M2 phải' },
  { part: 'Bánh tự lựa (bi cầu)', qty: 1, note: 'phía sau' },
  { part: 'Khung ThingCore 150 × 150 mm (in 3D hoặc mica)', qty: 1 },
  { part: 'Hộp pin 2 × 18650 + công tắc nguồn nắp đỏ', qty: 1, note: 'đấu cầu đấu P2; công tắc là nút dừng khẩn cấp' },
]

const BASE_STEPS = [
  'Bắt 2 động cơ vào hai bên khung, trục bánh nằm giữa chiều dài khung. Lắp bánh 65 mm.',
  'Bắt bánh tự lựa ở đuôi khung để xe đứng vững trên 3 điểm.',
  'Gắn hộp pin dưới khung, đấu dây pin vào cầu đấu P2 (đỏ +, đen −). Công tắc nguồn nắp đỏ trên nóc là nút dừng khẩn cấp theo luật RFG.',
  'Gắn mạch ThingCore lên nóc. Động cơ trái cắm cổng động cơ M1 (bên trái mạch), động cơ phải cắm cổng M2 (bên phải). Xe chạy ngược thì đảo đầu cắm.',
]

const WIRING_BASE: [string, string][] = [
  ['M1 (MX1508 kênh 1: IO2 tiến, IO10 lùi)', 'Động cơ bánh trái'],
  ['M2 (MX1508 kênh 2: IO6 tiến, IO5 lùi)', 'Động cơ bánh phải'],
  ['Nút BOOT (IO9)', 'Nút Start của trọng tài'],
  ['Nút EN', 'Khởi động lại mạch'],
  ['Cầu đấu P2', 'Pin (VBAT)'],
]

const LINE_EYES: LineSensor[] = [
  { pin: 4, eye: 1, name: 'Mắt 1 (trái ngoài, IO4)', x: -36, y: 62 },
  { pin: 3, eye: 2, name: 'Mắt 2 (trái trong, IO3)', x: -12, y: 62 },
  { pin: 1, eye: 3, name: 'Mắt 3 (phải trong, IO1)', x: 12, y: 62 },
  { pin: 0, eye: 4, name: 'Mắt 4 (phải ngoài, IO0)', x: 36, y: 62 },
]
const LINE_BOM = { part: 'Thanh 4 mắt hồng ngoại QRE1113 (cắm cổng cảm biến P1)', qty: 1, note: 'mắt 1…4 = IO4, IO3, IO1, IO0' }
const LINE_STEP = 'Bắt thanh 4 mắt hồng ngoại dưới mũi xe, cách sàn 3–5 mm, các mắt cách nhau 24 mm. Cắm cáp 8 chân vào cổng cảm biến P1 (mắt 1 bên trái).'
const LINE_WIRING: [string, string][] = [['Cổng cảm biến P1 (8 chân)', '5V · SDA IO8 · SCL IO9 · mắt IO0, IO1, IO3, IO4 · GND']]

const CRADLE: Tool = { kind: 'cradle', name: 'Nạng chữ U giữ dầm', width: 120, depth: 45, lanes: 1 }

/** Robot Cobot của ThingEdu (makerviet/cobot-arduino) + tấm gá in 3D 140 × 140 mm: hai robot mẫu đơn giản cho RFG. */
const COBOT_BOM = [
  { part: 'Robot Cobot ThingEdu (mạch ThingCore ESP32-C3, 2 động cơ N20, 4 mắt hồng ngoại, cảm biến màu TCS34725)', qty: 1 },
  { part: 'Tấm gá 140 × 140 mm (in 3D, tam_ga_cobot_140.scad)', qty: 1, note: 'bắt lên nóc Cobot, giữ đồ gá' },
  { part: 'Nắp đỏ nút dừng khẩn cấp (in 3D)', qty: 1, note: 'chụp lên công tắc nguồn' },
]
const COBOT_STEPS = [
  'Lắp robot Cobot theo video hướng dẫn của Maker Việt (README của makerviet/cobot-arduino).',
  'Bắt tấm gá 140 × 140 mm lên nóc Cobot bằng 4 vít M3; chụp nắp đỏ lên công tắc nguồn (nút dừng khẩn cấp theo luật RFG).',
]

export const ROBOTS: Record<RobotId, RobotTemplate> = {
  coban: {
    id: 'coban',
    name: 'ThingCore Cơ bản',
    role: 'Xe 2 bánh có 4 mắt dò line: học đi thẳng, quay, dò vạch, bám đường.',
    color: '#1f7a4a',
    w: 150,
    l: 150,
    track: 130,
    line: LINE_EYES,
    sonar: false,
    bom: [...BASE_BOM, LINE_BOM],
    steps: [...BASE_STEPS, LINE_STEP, 'Cắm USB-C, mở tệp .tb tải từ TiGO bằng ThingBlock (chọn thiết bị CoBot) và nạp xuống mạch.'],
    wiring: [...WIRING_BASE, ...LINE_WIRING],
  },
  sieuam: {
    id: 'sieuam',
    name: 'ThingCore Siêu âm',
    role: 'Xe 2 bánh có mắt siêu âm ở mũi: đo khoảng cách, dừng trước tường, chờ tín hiệu rút tay.',
    color: '#2f6fde',
    w: 150,
    l: 150,
    track: 130,
    line: [],
    sonar: true,
    bom: [...BASE_BOM, { part: 'Cảm biến siêu âm HC-SR04 (bản 3,3 V)', qty: 1, note: 'TRIG IO3, ECHO IO4 (cổng P1)' }],
    steps: [
      ...BASE_STEPS,
      'Bắt cảm biến siêu âm ở mũi xe, hai "mắt" nhìn thẳng tới trước, cao 4–6 cm (cao hơn tường sân 65 mm thì không thấy tường).',
      'Nối cáp vào cổng cảm biến P1: VCC → 5V, GND → GND, TRIG → IO3, ECHO → IO4 (ECHO qua cầu chia áp hoặc dùng cảm biến bản 3,3 V để bảo vệ ESP32-C3).',
    ],
    wiring: [...WIRING_BASE, ['P1 · IO3', 'Siêu âm TRIG'], ['P1 · IO4', 'Siêu âm ECHO']],
  },
  cachly: {
    id: 'cachly',
    name: 'Robot 1 "Cách ly"',
    role: 'Lược 3 khe trước đưa 3 mẫu bệnh phẩm vào lab; nạng sau đặt dầm khép vùng cách ly.',
    color: '#1554c0',
    w: 150,
    l: 150,
    track: 130,
    line: LINE_EYES,
    sonar: false,
    front: { kind: 'comb', name: 'Lược 3 khe, bước 70 mm', width: 210, depth: 70, lanes: 3 },
    rear: CRADLE,
    bom: [...BASE_BOM, LINE_BOM, { part: 'Lược 3 khe (in 3D, PETG)', qty: 1, note: 'cắm chốt mũi xe' }, { part: 'Nạng chữ U giữ dầm (in 3D)', qty: 1, note: 'cắm chốt đuôi xe' }],
    steps: [
      ...BASE_STEPS,
      LINE_STEP,
      'Cắm lược 3 khe vào chốt mũi xe: mỗi khe rộng 70 mm, khớp bước 3 khe của lab (khe 60 + vách 10). Lược ôm mẫu khi xe tiến, để mẫu lại khi xe lùi.',
      'Cắm nạng chữ U vào chốt đuôi xe, sát sàn. Nạng giữ dầm khi xe lùi, tiến ra là dầm ở lại.',
      'Trang trí theo chủ đề sức khoẻ (SDG 3): xe chuyên dụng phòng dịch màu xanh lam.',
    ],
    wiring: [...WIRING_BASE, ...LINE_WIRING],
  },
  cuuthuong: {
    id: 'cuuthuong',
    name: 'Robot 2 "Cứu thương"',
    role: 'Khay ủi 3 làn chở 10 hộp thuốc lên bệnh viện, lùa bệnh nhân; nạng sau đặt dầm thứ hai.',
    color: '#d62839',
    w: 150,
    l: 150,
    track: 130,
    line: LINE_EYES,
    sonar: false,
    front: { kind: 'plow', name: 'Khay ủi 3 làn', width: 180, depth: 80, lanes: 3 },
    rear: CRADLE,
    bom: [...BASE_BOM, LINE_BOM, { part: 'Khay ủi 3 làn (in 3D, PETG)', qty: 1, note: 'làn giữa 6 hộp, hai làn bên 2 hộp' }, { part: 'Nạng chữ U giữ dầm (in 3D)', qty: 1 }],
    steps: [
      ...BASE_STEPS,
      LINE_STEP,
      'Cắm khay ủi 3 làn vào mũi xe. Xếp sẵn 10 hộp thuốc: làn giữa 6 hộp, mỗi làn bên 2 hộp.',
      'Cắm nạng chữ U vào đuôi xe, đặt dầm thứ hai nằm ngang trong nạng.',
      'Trang trí theo chủ đề sức khoẻ (SDG 3): xe cứu thương màu đỏ trắng.',
    ],
    wiring: [...WIRING_BASE, ...LINE_WIRING],
  },
  xeluoc: {
    id: 'xeluoc',
    name: 'Mẫu A "Xe Lược"',
    role: 'Robot mẫu đơn giản, không servo: lược 3 ngăn ở mũi gom 3 đĩa mẫu trong vùng cách ly, đẩy vào 3 khe lab (+50).',
    color: '#1554c0',
    w: 140,
    l: 140,
    track: 130,
    line: LINE_EYES,
    sonar: false,
    front: { kind: 'comb', name: 'Lược 3 ngăn (A_luoc_3_ngan.scad)', width: 208, depth: 40, lanes: 3 },
    bom: [...COBOT_BOM, { part: 'Lược 3 ngăn (in 3D PETG, vây giữa TPU)', qty: 1, note: 'A_luoc_3_ngan.scad, bắt 2 vít M3 vào mũi tấm gá' }],
    steps: [
      ...COBOT_STEPS,
      'Bắt lược 3 ngăn vào mũi tấm gá, hở sàn 2 mm. Mỗi ngăn ôm một đĩa mẫu Ø56 khi xe tiến; xe lùi là đĩa ở lại trong khe.',
      'Nạp chương trình: nhấn nút BOOT (S2) là xe chạy — đi trái, rẽ lên, gom mẫu, đẩy vào lab rồi lùi ra nhường đường cho xe B.',
    ],
    wiring: [...WIRING_BASE, ...LINE_WIRING],
  },
  xedatdam: {
    id: 'xedatdam',
    name: 'Mẫu B "Xe Đặt Dầm"',
    role: 'Robot mẫu 1 servo: tấm đẩy sau đặt dầm nhỏ, kẹp bên servo SG90 (IO7) đặt dầm lớn, khép kín vùng cách ly (+70).',
    color: '#d62839',
    w: 140,
    l: 140,
    track: 130,
    line: LINE_EYES,
    sonar: false,
    rear: { kind: 'plate', name: 'Tấm đẩy sau (B_tam_day_sau.scad)', width: 140, depth: 15, lanes: 1 },
    side: { kind: 'clamp', name: 'Kẹp bên servo SG90 (B_kep_ben_servo.scad)', width: 140, depth: 14, lanes: 1, openDeg: 60 },
    bom: [
      ...COBOT_BOM,
      { part: 'Servo SG90 + tay móc in 3D', qty: 1, note: 'dây cam → IO7, đỏ → 5V, nâu → GND (hàng chân P4)' },
      { part: 'Tấm kẹp bên trái (in 3D PETG)', qty: 1, note: 'B_kep_ben_servo.scad' },
      { part: 'Tấm đẩy sau (in 3D PETG)', qty: 1, note: 'B_tam_day_sau.scad' },
    ],
    steps: [
      ...COBOT_STEPS,
      'Bắt tấm kẹp vào hông TRÁI xe, gắn SG90 lên kệ servo, tay móc vào horn. Cắm servo: tín hiệu IO7, nguồn 5V, GND.',
      'Bắt tấm đẩy phẳng vào đuôi xe. Lúc xuất phát: dầm lớn 280 dựng đứng trong kẹp bên (servo 0° = kẹp), dầm nhỏ 250 dựng sát tấm đẩy sau.',
      'Xe LÙI là đẩy dầm nhỏ tới chỗ, TIẾN đi là dầm đứng lại. Servo quay 90° là tay móc nhả dầm lớn.',
    ],
    wiring: [...WIRING_BASE, ...LINE_WIRING, ['Hàng chân P4 · IO7 · 5V · GND', 'Servo SG90 (kẹp dầm lớn)']],
  },
}

export const ROBOT_IDS = Object.keys(ROBOTS) as RobotId[]
