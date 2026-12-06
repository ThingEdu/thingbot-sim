// Robot mẫu ThingCore của TiGO: khung 2 động cơ (M1 bánh trái, M2 bánh phải) chạy mạch ThingBot, cùng bộ khối
// ThingBlock thật nên chương trình nạp được xuống robot thật. Không servo: mọi cơ cấu là càng in 3D thụ động.
// Đơn vị mm. Số đo khung theo bản dựng thử ThingCore 15 × 15 cm (chưa có STEP) — sửa ở đây khi có số đo thật.

/** Hai cổng cảm biến của mạch ThingBot: IO4 và IO0. Mắt hồng ngoại cắm một cổng; siêu âm chiếm cả hai (TRIG IO0, ECHO IO4). */
export type SensorPin = 0 | 4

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
  /** Cảm biến siêu âm ở mũi xe (TRIG IO0, ECHO IO4). */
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

const BASE_BOM = [
  { part: 'Mạch ThingBot (Core + Shield, ESP32-C3)', qty: 1 },
  { part: 'Động cơ giảm tốc TT + bánh 65 mm', qty: 2, note: 'M1 trái, M2 phải' },
  { part: 'Bánh tự lựa (bi cầu)', qty: 1, note: 'phía sau' },
  { part: 'Khung ThingCore 150 × 150 mm (in 3D hoặc mica)', qty: 1 },
  { part: 'Hộp pin 2 × 18650 + công tắc nguồn nắp đỏ', qty: 1, note: 'công tắc là nút dừng khẩn cấp' },
]

const BASE_STEPS = [
  'Bắt 2 động cơ TT vào hai bên khung, trục bánh nằm giữa chiều dài khung. Lắp bánh 65 mm.',
  'Bắt bánh tự lựa ở đuôi khung để xe đứng vững trên 3 điểm.',
  'Gắn hộp pin dưới khung, công tắc nguồn nắp đỏ trên nóc (nút dừng khẩn cấp theo luật RFG).',
  'Gắn mạch ThingBot lên nóc. Cắm động cơ trái vào M1, động cơ phải vào M2.',
]

const WIRING_BASE: [string, string][] = [
  ['M1', 'Động cơ bánh trái'],
  ['M2', 'Động cơ bánh phải'],
  ['Nút SW (IO3)', 'Nút Start trên mạch'],
]

const LINE_PAIR: LineSensor[] = [
  { pin: 4, name: 'Mắt trái (IO4)', x: -28, y: 62 },
  { pin: 0, name: 'Mắt phải (IO0)', x: 28, y: 62 },
]
const LINE_BOM = { part: 'Mắt hồng ngoại dò line (analog)', qty: 2, note: 'IO4 trái, IO0 phải' }
const LINE_STEP = 'Bắt 2 mắt hồng ngoại dưới mũi xe, cách sàn 5–8 mm, cách nhau 56 mm. Mắt trái cắm cổng IO4, mắt phải cổng IO0.'
const LINE_WIRING: [string, string][] = [
  ['IO4', 'Mắt hồng ngoại trái'],
  ['IO0', 'Mắt hồng ngoại phải'],
]

const CRADLE: Tool = { kind: 'cradle', name: 'Nạng chữ U giữ dầm', width: 120, depth: 45, lanes: 1 }

export const ROBOTS: Record<RobotId, RobotTemplate> = {
  coban: {
    id: 'coban',
    name: 'ThingCore Cơ bản',
    role: 'Xe 2 bánh có 2 mắt dò line: học đi thẳng, quay, dò vạch, bám đường.',
    color: '#1f7a4a',
    w: 150,
    l: 150,
    track: 130,
    line: LINE_PAIR,
    sonar: false,
    bom: [...BASE_BOM, LINE_BOM],
    steps: [...BASE_STEPS, LINE_STEP, 'Bật nguồn, nạp chương trình bằng ThingBlock (tệp .tb tải từ TiGO).'],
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
    bom: [...BASE_BOM, { part: 'Cảm biến siêu âm HC-SR04', qty: 1, note: 'TRIG IO0, ECHO IO4' }],
    steps: [
      ...BASE_STEPS,
      'Bắt cảm biến siêu âm ở mũi xe, hai "mắt" nhìn thẳng tới trước, cao 4–6 cm. Chân TRIG cắm IO0, ECHO cắm IO4.',
      'Siêu âm chiếm cả hai cổng cảm biến, nên robot này không gắn thêm mắt dò line.',
    ],
    wiring: [...WIRING_BASE, ['IO0', 'Siêu âm TRIG'], ['IO4', 'Siêu âm ECHO']],
  },
  cachly: {
    id: 'cachly',
    name: 'Robot 1 "Cách ly"',
    role: 'Lược 3 khe trước đưa 3 mẫu bệnh phẩm vào lab; nạng sau đặt dầm khép vùng cách ly.',
    color: '#1554c0',
    w: 150,
    l: 150,
    track: 130,
    line: LINE_PAIR,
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
    line: LINE_PAIR,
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
