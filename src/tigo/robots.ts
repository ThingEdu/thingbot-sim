// Robot mẫu ThingCore của TiGO, theo mạch ThingCore thật (bản thiết kế ThingCore-RD32WB anh Tuấn gửi 06/12/2026):
// module ESP32-C3 WT32C3-S5, cầu H MX1508 lái 2 động cơ (M1 trái: IO2 tiến / IO10 lùi; M2 phải: IO6 tiến / IO5 lùi),
// cổng cảm biến 8 chân P1 (5V, SDA IO8, SCL IO9, 4 mắt hồng ngoại IO0/IO1/IO3/IO4, GND), nút BOOT (IO9) và EN, cầu đấu
// pin P2. Đây đúng là mạch CoBot trong ThingBlock nên robot lập trình bằng khối CoBot (thingcore/). Không servo: mọi cơ
// cấu là càng in 3D thụ động. Kích thước khung 150 × 150 mm và vị trí mắt là ƯỚC LƯỢNG — sửa ở đây khi có số đo thật.

/** Chân analog của 4 mắt dò line (mắt 1…4 từ trái sang phải = IO4, IO3, IO1, IO0, như gói CoBot). */
export type SensorPin = 0 | 1 | 3 | 4

export type ToolKind = 'plow' | 'comb' | 'cradle'

/**
 * Càng thụ động. Càng trước (`plow` khay ủi 3 làn, `comb` lược 3 khe) ôm vật khi xe TIẾN hay quay, nhả khi xe LÙI.
 * Càng sau (`cradle` nạng chữ U) ôm dầm khi xe LÙI, nhả khi xe TIẾN. Vùng ôm tính từ mép khung ra ngoài.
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

export type RobotId = 'coban' | 'sieuam' | 'cachly' | 'cuuthuong'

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
    front: { kind: 'comb', name: 'Lược 3 khe 60 mm', width: 180, depth: 70, lanes: 3 },
    rear: CRADLE,
    bom: [...BASE_BOM, LINE_BOM, { part: 'Lược 3 khe (in 3D, PETG)', qty: 1, note: 'cắm chốt mũi xe' }, { part: 'Nạng chữ U giữ dầm (in 3D)', qty: 1, note: 'cắm chốt đuôi xe' }],
    steps: [
      ...BASE_STEPS,
      LINE_STEP,
      'Cắm lược 3 khe vào chốt mũi xe: mỗi khe rộng 60 mm, khớp đúng 3 khe của lab. Lược ôm mẫu khi xe tiến, để mẫu lại khi xe lùi.',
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
}

export const ROBOT_IDS = Object.keys(ROBOTS) as RobotId[]
