// Khung 3D của Workshop cơ cấu: nạp GLB một module (import động GLTFLoader), đặt chi tiết theo chế độ
// Xem / Rã / Ghép / Chạy, bấm chọn chi tiết. Một renderer / canvas riêng, tạo khi mở màn, giải phóng khi rời màn.
// Cả tệp này chỉ được nạp (import động) khi mở Workshop, nên không làm nặng trang thi đấu.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { poseDeltas } from './kinematics.ts';
import type { ModuleDef } from './types.ts';

export type CheDo = 'xem' | 'ra' | 'ghep' | 'chay';

export interface CoCauView {
  /** Nạp hình module; ném lỗi khi GLB tải hỏng / thiếu chi tiết. */
  load(def: ModuleDef): Promise<void>;
  setMode(m: CheDo): void;
  /** Rã: 0 = đã lắp, 1 = rời hết. */
  setExplode(t: number): void;
  /** Giá trị tuyệt đối các khớp (từ `solve`), dùng ở Xem / Chạy. */
  setValues(v: Record<string, number>): void;
  /** Ghép: các chi tiết đã lắp; chi tiết mới thêm bay về chỗ (≤ 0,4 s), còn lại nằm rời trên bàn. */
  setGhep(daLap: string[]): void;
  setHidden(ids: string[]): void;
  setSelected(id: string | null): void;
  /** Đưa góc nhìn về vừa khung. */
  resetCamera(): void;
  onPick(cb: (partId: string) => void): void;
  dispose(): void;
}

const BAY_S = 0.35;
const DUNG_YEN = new THREE.Matrix4();

interface ChiTiet {
  id: string;
  node: THREE.Object3D;
  base: THREE.Matrix4;
  /** khối bao ở tư thế đã lắp, khung module (m) */
  box: THREE.Box3;
  explode: THREE.Vector3;
  /** dời từ chỗ lắp ra bàn (Ghép) */
  tray: THREE.Vector3;
  mats: THREE.MeshStandardMaterial[];
  /** thời điểm bắt đầu bay về chỗ (giây, đồng hồ khung hình) */
  bay: number | null;
}

export function createCoCauView(canvasHost: HTMLElement): CoCauView {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.style.touchAction = 'none';
  canvasHost.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a4466, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(0.5, 1.2, 0.8);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, 0.6);
  fill.position.set(-0.8, 0.4, -0.6);
  scene.add(fill);
  const camera = new THREE.PerspectiveCamera(35, 1, 0.005, 20);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.15;

  // Hình xuất từ bản 3D là Z hướng lên (mm → m); three.js lấy Y hướng lên.
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;
  scene.add(root);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x2b3456, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  let def: ModuleDef | null = null;
  let parts: ChiTiet[] = [];
  let modelBox = new THREE.Box3();
  let mode: CheDo = 'xem';
  let explodeT = 0;
  let values: Record<string, number> = {};
  let daLap = new Set<string>();
  let hidden = new Set<string>();
  let selected: string | null = null;
  let pickCb: ((id: string) => void) | null = null;
  let loadToken = 0;
  const clock = new THREE.Clock();

  /** Giải phóng hình học + vật liệu của mọi lưới trong cây. */
  const giaiPhong = (obj: THREE.Object3D) => {
    obj.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) mat.dispose();
      }
    });
  };
  const disposeModel = () => {
    for (const c of [...root.children]) {
      root.remove(c);
      giaiPhong(c);
    }
    parts = [];
  };

  /** Hộp đang thấy theo chế độ (đã lắp / rã hết / có bàn chi tiết rời) — để đặt góc nhìn. */
  const hopNhin = (): THREE.Box3 => {
    const b = modelBox.clone();
    for (const p of parts) {
      if (mode === 'ra') b.union(p.box.clone().translate(p.explode));
      if (mode === 'ghep') b.union(p.box.clone().translate(p.tray));
    }
    return b;
  };
  const datGocNhin = () => {
    if (!parts.length) return;
    const b = hopNhin();
    // khung module (Z lên) → khung cảnh (Y lên)
    const c = b.getCenter(new THREE.Vector3());
    const center = new THREE.Vector3(c.x, c.z, -c.y);
    const r = Math.max(0.03, b.getSize(new THREE.Vector3()).length() / 2);
    const d = (r / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) * 1.15;
    camera.position.copy(center).add(new THREE.Vector3(0.75, 0.55, 0.95).normalize().multiplyScalar(d));
    camera.near = d / 100;
    camera.far = d * 20;
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.minDistance = r * 0.4;
    controls.maxDistance = d * 4;
    controls.update();
  };

  /** Chi tiết chưa lắp nằm thành hàng trên bàn, phía trước module (−Y khung module), đáy chạm mặt bàn. */
  const xepBan = () => {
    const gap = 0.012;
    const maxW = Math.max(0.22, (modelBox.max.x - modelBox.min.x) * 1.8);
    let x = 0;
    let y = modelBox.min.y - 0.035;
    let hangSau = 0;
    const rows: { p: ChiTiet; x: number }[][] = [[]];
    for (const p of parts) {
      const s = p.box.getSize(new THREE.Vector3());
      if (x > 0 && x + s.x > maxW) {
        rows.push([]);
        x = 0;
      }
      rows[rows.length - 1].push({ p, x: x + s.x / 2 });
      x += s.x + gap;
    }
    for (const row of rows) {
      const w = row.length ? row[row.length - 1].x + row[row.length - 1].p.box.getSize(new THREE.Vector3()).x / 2 : 0;
      const sau = Math.max(0, ...row.map((r) => r.p.box.getSize(new THREE.Vector3()).y));
      for (const { p, x: cx } of row) {
        const c = p.box.getCenter(new THREE.Vector3());
        const target = new THREE.Vector3(cx - w / 2 + (modelBox.min.x + modelBox.max.x) / 2, y - sau / 2, modelBox.min.z + (p.box.max.z - p.box.min.z) / 2);
        p.tray.copy(target).sub(c);
      }
      hangSau = sau;
      y -= hangSau + gap * 2;
    }
  };

  const tmpD = new THREE.Matrix4();
  const tmpO = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const tmpV = new THREE.Vector3();
  const datTuThe = (now: number) => {
    if (!def) return;
    const deltas = mode === 'xem' || mode === 'chay' ? poseDeltas(def, values) : null;
    for (const p of parts) {
      tmpV.set(0, 0, 0);
      if (mode === 'ra') tmpV.copy(p.explode).multiplyScalar(explodeT);
      else if (mode === 'ghep') {
        if (!daLap.has(p.id)) tmpV.copy(p.tray);
        else if (p.bay !== null) {
          const k = Math.min(1, (now - p.bay) / BAY_S);
          const e = 1 - (1 - k) ** 3;
          tmpV.copy(p.tray).multiplyScalar(1 - e);
          if (k >= 1) p.bay = null;
        }
      }
      tmpO.makeTranslation(tmpV.x, tmpV.y, tmpV.z);
      const d = deltas?.[p.id];
      if (d) {
        tmpQ.set(d.quat[0], d.quat[1], d.quat[2], d.quat[3]);
        tmpD.compose(tmpV.set(d.pos[0], d.pos[1], d.pos[2]), tmpQ, new THREE.Vector3(1, 1, 1));
      } else tmpD.copy(DUNG_YEN);
      p.node.matrix.copy(tmpO).multiply(tmpD).multiply(p.base);
      p.node.matrixWorldNeedsUpdate = true;
      p.node.visible = !(mode === 'xem' && hidden.has(p.id));
    }
  };

  const toMau = () => {
    for (const p of parts) for (const m of p.mats) m.emissive.setHex(p.id === selected ? 0x6a3c00 : 0x000000);
  };

  // ---- vòng vẽ ----
  const fit = () => {
    const w = Math.max(1, canvasHost.clientWidth);
    const h = Math.max(1, canvasHost.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(canvasHost);
  let raf = 0;
  const frame = () => {
    controls.update();
    datTuThe(clock.getElapsedTime());
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  // ---- bấm chọn (chuột / chạm): nhấc lên gần chỗ ấn, không kéo xoay ----
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (e: PointerEvent) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  };
  const onUp = (e: PointerEvent) => {
    if (!down || !pickCb) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const lau = performance.now() - down.t;
    down = null;
    if (moved > 6 || lau > 600) return;
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const hit = ray.intersectObjects(parts.filter((p) => p.node.visible).map((p) => p.node), true)[0];
    if (!hit) return;
    let o: THREE.Object3D | null = hit.object;
    while (o && !parts.some((p) => p.node === o)) o = o.parent;
    const p = parts.find((q) => q.node === o);
    if (p) pickCb(p.id);
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);

  let alive = true;
  return {
    async load(next) {
      const mine = ++loadToken;
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}workshop/${next.id}.glb`);
      if (mine !== loadToken || !alive) {
        giaiPhong(gltf.scene);
        return;
      }
      const byName = new Map<string, THREE.Object3D>();
      gltf.scene.traverse((o) => {
        if (o.name) byName.set(o.name, o);
      });
      const thieu = next.parts.filter((p) => !byName.has(p.node)).map((p) => p.node);
      if (thieu.length) {
        giaiPhong(gltf.scene);
        throw new Error(`GLB ${next.id} thiếu chi tiết: ${thieu.join(', ')}`);
      }
      disposeModel();
      gltf.scene.updateMatrixWorld(true);
      modelBox = new THREE.Box3();
      for (const p of next.parts) {
        const node = byName.get(p.node)!;
        const base = node.matrixWorld.clone(); // tư thế đã lắp trong cảnh GLB
        const mats: THREE.MeshStandardMaterial[] = [];
        const box = new THREE.Box3();
        node.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          // GLB không có pháp tuyến: tính pháp tuyến «gãy» theo góc (mặt phẳng sắc, trục / bóng vẫn tròn).
          const g = toCreasedNormals(m.geometry, THREE.MathUtils.degToRad(35));
          m.geometry.dispose();
          m.geometry = g;
          const src = Array.isArray(m.material) ? m.material[0] : m.material;
          const mat = (src as THREE.MeshStandardMaterial).clone();
          src.dispose();
          mat.side = THREE.DoubleSide;
          m.material = mat;
          mats.push(mat);
        });
        node.removeFromParent();
        node.position.set(0, 0, 0);
        node.quaternion.identity();
        node.scale.set(1, 1, 1);
        node.matrixAutoUpdate = false;
        node.matrix.copy(base);
        node.updateMatrixWorld(true);
        box.setFromObject(node);
        modelBox.union(box);
        root.add(node);
        parts.push({ id: p.id, node, base, box, explode: new THREE.Vector3(...p.explode), tray: new THREE.Vector3(), mats, bay: null });
      }
      def = next;
      values = {};
      daLap = new Set();
      hidden = new Set();
      selected = null;
      xepBan();
      // mặt bàn ngay dưới đáy module (khung cảnh: y = z khung module)
      ground.position.y = modelBox.min.z - 0.0005;
      const r = Math.max(0.3, modelBox.getSize(new THREE.Vector3()).length() * 3);
      ground.scale.setScalar(r);
      toMau();
      datGocNhin();
    },
    setMode(m) {
      const truoc = mode;
      mode = m;
      // Rã / Ghép chiếm chỗ rộng hơn module đã lắp ⇒ đặt lại góc nhìn khi vào / ra hai chế độ này.
      if (truoc !== m && (m === 'ra' || m === 'ghep' || truoc === 'ra' || truoc === 'ghep')) datGocNhin();
    },
    setExplode(t) {
      explodeT = Math.min(1, Math.max(0, t));
    },
    setValues(v) {
      values = { ...v };
    },
    setGhep(ds) {
      const now = clock.getElapsedTime();
      const moi = new Set(ds);
      for (const p of parts) if (moi.has(p.id) && !daLap.has(p.id)) p.bay = now;
      daLap = moi;
    },
    setHidden(ids) {
      hidden = new Set(ids);
    },
    setSelected(id) {
      selected = id;
      toMau();
    },
    resetCamera: datGocNhin,
    onPick(cb) {
      pickCb = cb;
    },
    dispose() {
      if (!alive) return;
      alive = false;
      loadToken++;
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      disposeModel();
      ground.geometry.dispose();
      (ground.material as THREE.Material).dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
