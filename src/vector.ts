// IT Vector Editor engine — client-side image tracing.
// White-background JPG/PNG -> background removed (border flood fill) ->
// color-quantized marching-squares contour tracing -> expanded fill paths
// -> EPS / SVG / PNG / ZIP. Ported from the owner's standalone IT Vector
// Editor tool; everything runs on the student's device.

export interface TraceSettings {
  artW: number;
  artH: number;
  mode: "auto" | "black" | "color";
  margin: number;
  colors: number;
  detail: 1 | 2 | 3;
  threshold: number;
  noise: number;
  white: number;
  ignoreWhite: boolean;
  smooth: boolean;
}

export type Pt = [number, number];
export interface PathGroup {
  color: [number, number, number];
  loops: Pt[][];
}
export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface TracedItem {
  id: string;
  fileName: string;
  name: string;
  url: string;
  img: HTMLImageElement | null;
  source: HTMLCanvasElement | null;
  naturalWidth: number;
  naturalHeight: number;
  paths: PathGroup[] | null;
  bbox: BBox | null;
  workW: number;
  workH: number;
  modeUsed: string;
  pathCount: number;
  anchorCount: number;
  colorCount: number;
  status: string;
  error: string | null;
  layout: { x: number; y: number; w: number; h: number } | null;
}

export function newItem(partial: Partial<TracedItem>): TracedItem {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: "design.png",
    name: "",
    url: "",
    img: null,
    source: null,
    naturalWidth: 0,
    naturalHeight: 0,
    paths: null,
    bbox: null,
    workW: 0,
    workH: 0,
    modeUsed: "",
    pathCount: 0,
    anchorCount: 0,
    colorCount: 0,
    status: "",
    error: null,
    layout: null,
    ...partial,
  };
}

export function loadImageFile(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("ছবি পড়া যায়নি / Could not read image"));
    };
    img.src = url;
  });
}

interface Analysis {
  data: Uint8ClampedArray;
  w: number;
  h: number;
  bg: Uint8Array;
  mode: "black" | "color";
  bbox: BBox;
}

function analyze(item: TracedItem, s: TraceSettings): Analysis {
  const workMax = [640, 900, 1280][s.detail - 1] ?? 900;
  const iw = item.naturalWidth;
  const ih = item.naturalHeight;
  const scale = Math.min(1, workMax / Math.max(iw, ih));
  const w = Math.max(2, Math.round(iw * scale));
  const h = Math.max(2, Math.round(ih * scale));
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas not available");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const src = item.source ?? item.img;
  if (!src) throw new Error("No image");
  ctx.drawImage(src, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const n = w * h;
  const bg = new Uint8Array(n);
  const px = (i: number, c: number) => data[i * 4 + c] ?? 0;
  const isWhite = (i: number) => px(i, 0) >= s.white && px(i, 1) >= s.white && px(i, 2) >= s.white;
  // Background: flood in from the borders through light pixels, so white,
  // light-grey and soft gradient backgrounds come off while the design's
  // own light parts behind dark outlines stay.
  const stack: number[] = [];
  const borderSeed = (x: number, y: number) => {
    const i = y * w + x;
    if (!bg[i] && Math.min(px(i, 0), px(i, 1), px(i, 2)) > 140) {
      bg[i] = 1;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) {
    borderSeed(x, 0);
    borderSeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    borderSeed(0, y);
    borderSeed(w - 1, y);
  }
  while (stack.length) {
    const i = stack.pop() ?? 0;
    const cx = i % w;
    const cy = Math.floor(i / w);
    const nbrs: [number, number][] = [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ];
    for (const [nx, ny] of nbrs) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx;
      if (bg[ni]) continue;
      const mn = Math.min(px(ni, 0), px(ni, 1), px(ni, 2));
      const dist =
        Math.abs(px(ni, 0) - px(i, 0)) + Math.abs(px(ni, 1) - px(i, 1)) + Math.abs(px(ni, 2) - px(i, 2));
      if (isWhite(ni) || (mn > 140 && dist < 36)) {
        bg[ni] = 1;
        stack.push(ni);
      }
    }
  }
  if (s.ignoreWhite) {
    for (let j = 0; j < n; j++) if (isWhite(j)) bg[j] = 1;
    const peel: number[] = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (bg[k]) continue;
        if (Math.min(px(k, 0), px(k, 1), px(k, 2)) < 205) continue;
        if ((x > 0 && bg[k - 1]) || (x < w - 1 && bg[k + 1]) || (y > 0 && bg[k - w]) || (y < h - 1 && bg[k + w]))
          peel.push(k);
      }
    for (const k of peel) bg[k] = 1;
  }
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let satSum = 0;
  let fg = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (bg[k]) continue;
      fg++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      const mx = Math.max(px(k, 0), px(k, 1), px(k, 2));
      const mn = Math.min(px(k, 0), px(k, 1), px(k, 2));
      satSum += mx - mn;
    }
  if (!fg || maxX < 0)
    throw new Error("ডিজাইন পাওয়া যায়নি — পুরোটাই সাদা মনে হচ্ছে / No design found (all white?)");
  const colorful = satSum / fg > 22;
  const mode = s.mode === "auto" ? (colorful ? "color" : "black") : s.mode;
  return {
    data,
    w,
    h,
    bg,
    mode,
    bbox: { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 },
  };
}

function quantize(a: Analysis, maxColors: number): [number, number, number][] {
  const samples: [number, number, number][] = [];
  const step = Math.max(1, Math.floor((a.w * a.h) / 60000));
  for (let i = 0; i < a.w * a.h; i += step) {
    if (a.bg[i]) continue;
    const o = i * 4;
    samples.push([a.data[o] ?? 0, a.data[o + 1] ?? 0, a.data[o + 2] ?? 0]);
  }
  if (!samples.length) return [[0, 0, 0]];
  const boxes: [number, number, number][][] = [samples];
  while (boxes.length < maxColors) {
    let bi = -1;
    let bestRange = 0;
    let bestCh = 0;
    for (let b = 0; b < boxes.length; b++) {
      const box = boxes[b];
      if (!box || box.length < 2) continue;
      for (let c = 0; c < 3; c++) {
        let mn = 255;
        let mx = 0;
        for (const p of box) {
          const v = p[c] ?? 0;
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
        if (mx - mn > bestRange) {
          bestRange = mx - mn;
          bi = b;
          bestCh = c;
        }
      }
    }
    if (bi < 0 || bestRange < 12) break;
    const box = boxes.splice(bi, 1)[0];
    if (!box) break;
    box.sort((p, q) => (p[bestCh] ?? 0) - (q[bestCh] ?? 0));
    const mid = box.length >> 1;
    boxes.push(box.slice(0, mid), box.slice(mid));
  }
  return boxes.map((box) => {
    let r = 0;
    let g = 0;
    let bl = 0;
    for (const p of box) {
      r += p[0];
      g += p[1];
      bl += p[2];
    }
    const n = Math.max(1, box.length);
    return [Math.round(r / n), Math.round(g / n), Math.round(bl / n)] as [number, number, number];
  });
}

/* ---------- marching-squares contour tracing ---------- */
function traceMask(mask: Uint8Array, w: number, h: number): Pt[][] {
  const segs = new Map<string, string[]>();
  const key = (x: number, y: number) => `${x},${y}`;
  const addSeg = (ax: number, ay: number, bx: number, by: number) => {
    const ka = key(ax, ay);
    const kb = key(bx, by);
    if (!segs.has(ka)) segs.set(ka, []);
    if (!segs.has(kb)) segs.set(kb, []);
    segs.get(ka)?.push(kb);
    segs.get(kb)?.push(ka);
  };
  const inside = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return 0;
    return mask[y * w + x] ?? 0;
  };
  for (let y = -1; y < h; y++)
    for (let x = -1; x < w; x++) {
      const tl = inside(x, y);
      const tr = inside(x + 1, y);
      const br = inside(x + 1, y + 1);
      const bl = inside(x, y + 1);
      const code = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (code === 0 || code === 15) continue;
      const T: Pt = [2 * x + 1, 2 * y];
      const R: Pt = [2 * x + 2, 2 * y + 1];
      const B: Pt = [2 * x + 1, 2 * y + 2];
      const L: Pt = [2 * x, 2 * y + 1];
      const table: Record<number, [Pt, Pt]> = {
        1: [L, B],
        2: [B, R],
        3: [L, R],
        4: [T, R],
        6: [T, B],
        7: [T, L],
        8: [T, L],
        9: [T, B],
        11: [T, R],
        12: [L, R],
        13: [B, R],
        14: [L, B],
      };
      if (code === 5) {
        addSeg(L[0], L[1], T[0], T[1]);
        addSeg(B[0], B[1], R[0], R[1]);
      } else if (code === 10) {
        addSeg(T[0], T[1], R[0], R[1]);
        addSeg(L[0], L[1], B[0], B[1]);
      } else {
        const e = table[code];
        if (e) addSeg(e[0][0], e[0][1], e[1][0], e[1][1]);
      }
    }
  const loops: Pt[][] = [];
  const used = new Set<string>();
  const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  segs.forEach((_v, start) => {
    const nbrs = segs.get(start) ?? [];
    for (const first of nbrs) {
      if (used.has(edgeKey(start, first))) continue;
      const loop: Pt[] = [];
      let cur = start;
      let prev: string | null = null;
      let guard = 0;
      while (guard++ < 2_000_000) {
        const parts = cur.split(",");
        loop.push([Number(parts[0]) / 2, Number(parts[1]) / 2]);
        const nexts = segs.get(cur) ?? [];
        let nxt: string | null = null;
        for (const q of nexts) {
          if (q === prev) continue;
          if (used.has(edgeKey(cur, q))) continue;
          nxt = q;
          break;
        }
        if (!nxt) break;
        used.add(edgeKey(cur, nxt));
        prev = cur;
        cur = nxt;
        if (cur === start) break;
      }
      if (loop.length >= 3) loops.push(loop);
    }
  });
  return loops;
}

function loopArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] ?? [0, 0];
    const q = pts[(i + 1) % pts.length] ?? [0, 0];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 5) return pts;
  const first = pts[0] ?? [0, 0];
  let far = 0;
  let fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i] ?? [0, 0];
    const d = Math.hypot(p[0] - first[0], p[1] - first[1]);
    if (d > fd) {
      fd = d;
      far = i;
    }
  }
  const dp = (list: Pt[]): Pt[] => {
    if (list.length < 3) return list;
    const a = list[0] ?? [0, 0];
    const b = list[list.length - 1] ?? [0, 0];
    let idx = -1;
    let maxD = 0;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < list.length - 1; i++) {
      const p = list[i] ?? [0, 0];
      const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / len;
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD <= eps) return [a, b];
    const left = dp(list.slice(0, idx + 1));
    const right = dp(list.slice(idx));
    return left.slice(0, -1).concat(right);
  };
  const part1 = dp(pts.slice(0, far + 1));
  const part2 = dp(pts.slice(far).concat([first]));
  const out = part1.slice(0, -1).concat(part2.slice(0, -1));
  return out.length >= 3 ? out : pts;
}

/* ---------- split a silhouette sheet ---------- */
export function splitSheet(
  img: HTMLImageElement,
  s: TraceSettings,
): { canvas: HTMLCanvasElement; bbox: BBox }[] {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const scale = Math.min(1, 1800 / Math.max(iw, ih));
  const w = Math.max(2, Math.round(iw * scale));
  const h = Math.max(2, Math.round(ih * scale));
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    const lum = 0.299 * (data[o] ?? 0) + 0.587 * (data[o + 1] ?? 0) + 0.114 * (data[o + 2] ?? 0);
    if (lum < s.threshold) mask[i] = 1;
  }
  const seen = new Uint8Array(w * h);
  const comps: (BBox & { area: number })[] = [];
  for (let start = 0; start < w * h; start++) {
    if (!mask[start] || seen[start]) continue;
    const stack = [start];
    seen[start] = 1;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    let area = 0;
    while (stack.length) {
      const cur = stack.pop() ?? 0;
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      area++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const ni = ny * w + nx;
          if (mask[ni] && !seen[ni]) {
            seen[ni] = 1;
            stack.push(ni);
          }
        }
    }
    if (area >= Math.max(30, s.noise * 2))
      comps.push({ x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, area });
  }
  comps.sort((A, B) => {
    const rowA = Math.round(A.y / 60);
    const rowB = Math.round(B.y / 60);
    return rowA !== rowB ? rowA - rowB : A.x - B.x;
  });
  const pad = 12;
  return comps.slice(0, 200).map((c) => {
    const sx = Math.max(0, (c.x - pad) / scale);
    const sy = Math.max(0, (c.y - pad) / scale);
    const sw = Math.min(iw - sx, (c.w + pad * 2) / scale);
    const sh = Math.min(ih - sy, (c.h + pad * 2) / scale);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sw));
    out.height = Math.max(1, Math.round(sh));
    const octx = out.getContext("2d");
    if (octx) {
      octx.fillStyle = "#ffffff";
      octx.fillRect(0, 0, out.width, out.height);
      octx.drawImage(img, sx, sy, sw, sh, 0, 0, out.width, out.height);
    }
    return { canvas: out, bbox: c };
  });
}

/* ---------- vectorize one item (Expand: paths are filled shapes) ---------- */
export function vectorize(item: TracedItem, s: TraceSettings): void {
  const a = analyze(item, s);
  let palette: [number, number, number][];
  const label = new Int16Array(a.w * a.h).fill(-1);
  if (a.mode === "black") {
    palette = [[20, 20, 20]];
    for (let i = 0; i < a.w * a.h; i++) {
      if (a.bg[i]) continue;
      const o = i * 4;
      const lum =
        0.299 * (a.data[o] ?? 0) + 0.587 * (a.data[o + 1] ?? 0) + 0.114 * (a.data[o + 2] ?? 0);
      if (lum < s.threshold) label[i] = 0;
    }
  } else {
    palette = quantize(a, s.colors);
    for (let j = 0; j < a.w * a.h; j++) {
      if (a.bg[j]) continue;
      const oo = j * 4;
      const r = a.data[oo] ?? 0;
      const g = a.data[oo + 1] ?? 0;
      const b = a.data[oo + 2] ?? 0;
      let best = 0;
      let bd = Infinity;
      for (let c = 0; c < palette.length; c++) {
        const p = palette[c] ?? [0, 0, 0];
        const dr = r - p[0];
        const dg = g - p[1];
        const db = b - p[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      label[j] = best;
    }
  }
  const eps = [2.2, 1.4, 0.8][s.detail - 1] ?? 1.4;
  const minArea = Math.max(1, s.noise);
  const paths: PathGroup[] = [];
  for (let ci = 0; ci < palette.length; ci++) {
    const mask = new Uint8Array(a.w * a.h);
    let any = false;
    for (let m = 0; m < mask.length; m++)
      if (label[m] === ci) {
        mask[m] = 1;
        any = true;
      }
    if (!any) continue;
    const loops = traceMask(mask, a.w, a.h)
      .filter((l) => Math.abs(loopArea(l)) >= minArea)
      .map((l) => simplify(l, eps))
      .filter((l) => l.length >= 3);
    const color = palette[ci];
    if (loops.length && color) paths.push({ color, loops });
  }
  if (!paths.length)
    throw new Error("ভেক্টর পাথ তৈরি হয়নি — সেটিং বদলে দেখো / No vector paths; adjust settings");
  item.paths = paths;
  item.bbox = a.bbox;
  item.workW = a.w;
  item.workH = a.h;
  item.modeUsed = a.mode;
  item.pathCount = paths.reduce((t, p) => t + p.loops.length, 0);
  item.anchorCount = paths.reduce(
    (t, p) => t + p.loops.reduce((u, l) => u + l.length, 0),
    0,
  );
  item.colorCount = paths.length;
}

/* ---------- path -> SVG / EPS ---------- */
export interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  exact?: boolean;
}
function fitTransform(bbox: BBox, artW: number, artH: number, margin: number, cell?: Cell) {
  const tx = cell ? cell.x : 0;
  const ty = cell ? cell.y : 0;
  const tw = cell ? cell.w : artW;
  const th = cell ? cell.h : artH;
  const availW = Math.max(50, tw - margin * 2);
  const availH = Math.max(50, th - margin * 2);
  const k = Math.min(availW / bbox.w, availH / bbox.h);
  return {
    k,
    ox: tx + (tw - bbox.w * k) / 2 - bbox.x * k,
    oy: ty + (th - bbox.h * k) / 2 - bbox.y * k,
  };
}
interface Seg {
  c1?: Pt;
  c2?: Pt;
  p: Pt;
}
function loopSegments(pts: Pt[], smooth: boolean): Seg[] {
  const n = pts.length;
  const segs: Seg[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n] ?? [0, 0];
    const p1 = pts[i] ?? [0, 0];
    const p2 = pts[(i + 1) % n] ?? [0, 0];
    const p3 = pts[(i + 2) % n] ?? [0, 0];
    if (smooth && n > 3) {
      segs.push({
        c1: [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6],
        c2: [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6],
        p: p2,
      });
    } else segs.push({ p: p2 });
  }
  return segs;
}
const fmt = (n: number) => Math.round(n * 100) / 100;

export function svgFor(item: TracedItem, s: TraceSettings, forPreview: boolean): string {
  if (!item.paths || !item.bbox) return "";
  const W = forPreview ? item.bbox.w : s.artW;
  const H = forPreview ? item.bbox.h : s.artH;
  const t = forPreview
    ? { k: 1, ox: -item.bbox.x, oy: -item.bbox.y }
    : fitTransform(item.bbox, s.artW, s.artH, s.margin);
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
  ];
  for (const p of item.paths) {
    let d = "";
    for (const loop of p.loops) {
      const pts = loop.map((pt) => [pt[0] * t.k + t.ox, pt[1] * t.k + t.oy] as Pt);
      const first = pts[0] ?? [0, 0];
      d += `M${fmt(first[0])} ${fmt(first[1])}`;
      for (const sg of loopSegments(pts, s.smooth)) {
        if (sg.c1 && sg.c2)
          d += `C${fmt(sg.c1[0])} ${fmt(sg.c1[1])} ${fmt(sg.c2[0])} ${fmt(sg.c2[1])} ${fmt(sg.p[0])} ${fmt(sg.p[1])}`;
        else d += `L${fmt(sg.p[0])} ${fmt(sg.p[1])}`;
      }
      d += "Z";
    }
    out.push(`<path fill="rgb(${p.color.join(",")})" fill-rule="evenodd" d="${d}"/>`);
  }
  out.push("</svg>");
  return out.join("\n");
}

export function epsBody(
  item: TracedItem,
  s: TraceSettings,
  cell?: Cell,
  groupName?: string,
): string {
  if (!item.paths || !item.bbox) return "";
  const t = fitTransform(
    item.bbox,
    s.artW,
    s.artH,
    cell ? (cell.exact ? 0 : Math.min(s.margin, 60)) : s.margin,
    cell,
  );
  const lines: string[] = [];
  if (groupName) lines.push(`% Group: ${groupName}`, "gsave");
  for (const p of item.paths) {
    lines.push(
      `${fmt(p.color[0] / 255)} ${fmt(p.color[1] / 255)} ${fmt(p.color[2] / 255)} setrgbcolor`,
    );
    lines.push("newpath");
    for (const loop of p.loops) {
      const pts = loop.map(
        (pt) => [pt[0] * t.k + t.ox, s.artH - (pt[1] * t.k + t.oy)] as Pt,
      );
      const first = pts[0] ?? [0, 0];
      lines.push(`${fmt(first[0])} ${fmt(first[1])} moveto`);
      for (const sg of loopSegments(pts, s.smooth)) {
        if (sg.c1 && sg.c2)
          lines.push(
            `${fmt(sg.c1[0])} ${fmt(sg.c1[1])} ${fmt(sg.c2[0])} ${fmt(sg.c2[1])} ${fmt(sg.p[0])} ${fmt(sg.p[1])} curveto`,
          );
        else lines.push(`${fmt(sg.p[0])} ${fmt(sg.p[1])} lineto`);
      }
      lines.push("closepath");
    }
    lines.push("eofill");
  }
  if (groupName) lines.push("grestore", `% End Group: ${groupName}`);
  return lines.join("\n");
}

export function epsFile(title: string, s: TraceSettings, body: string): string {
  const d = new Date();
  return [
    "%!PS-Adobe-3.1 EPSF-3.0",
    `%%Title: ${title}`,
    "%%Creator: IT Computer City — IT Vector Editor",
    `%%CreationDate: ${d.toISOString().slice(0, 10)}`,
    `%%BoundingBox: 0 0 ${s.artW} ${s.artH}`,
    `%%HiResBoundingBox: 0 0 ${s.artW} ${s.artH}`,
    `%%CropBox: 0 0 ${s.artW} ${s.artH}`,
    "%%LanguageLevel: 2",
    "%%DocumentData: Clean7Bit",
    "%%Pages: 1",
    "%%DocumentProcessColors:  Cyan Magenta Yellow Black",
    "%%EndComments",
    "%%BeginProlog",
    "%%EndProlog",
    "%%Page: 1 1",
    "gsave",
    body,
    "grestore",
    "showpage",
    "%%EOF",
    "",
  ].join("\n");
}

/** Transparent PNG of the design (white background removed), artboard-fitted. */
export function pngBlob(item: TracedItem, s: TraceSettings): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (!item.bbox) return resolve(null);
    const iw = item.naturalWidth;
    const ih = item.naturalHeight;
    const cv = document.createElement("canvas");
    cv.width = iw;
    cv.height = ih;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    const src = item.source ?? item.img;
    if (!ctx || !src) return resolve(null);
    ctx.drawImage(src, 0, 0);
    const id = ctx.getImageData(0, 0, iw, ih);
    const d = id.data;
    const lo = s.white - 40;
    for (let i = 0; i < d.length; i += 4) {
      const mn = Math.min(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0);
      if (mn >= s.white) d[i + 3] = 0;
      else if (mn > lo) d[i + 3] = Math.round((255 * (s.white - mn)) / 40);
    }
    ctx.putImageData(id, 0, 0);
    const kx = iw / item.workW;
    const ky = ih / item.workH;
    const sx = item.bbox.x * kx;
    const sy = item.bbox.y * ky;
    const sw = item.bbox.w * kx;
    const sh = item.bbox.h * ky;
    const t = fitTransform({ x: 0, y: 0, w: sw, h: sh }, s.artW, s.artH, s.margin);
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sw * t.k));
    out.height = Math.max(1, Math.round(sh * t.k));
    out.getContext("2d")?.drawImage(cv, sx, sy, sw, sh, 0, 0, out.width, out.height);
    out.toBlob(resolve, "image/png");
  });
}

/** White-background JPG preview rendered from the traced SVG (stock preview). */
export function jpgPreviewBlob(
  item: TracedItem,
  s: TraceSettings,
  maxSide = 3000,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (!item.bbox) return resolve(null);
    const svg = svgFor(item, s, true);
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(4, Math.max(1, maxSide / Math.max(item.bbox?.w ?? 1, item.bbox?.h ?? 1)));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round((item.bbox?.w ?? 1) * scale));
      cv.height = Math.max(1, Math.round((item.bbox?.h ?? 1) * scale));
      const ctx = cv.getContext("2d");
      if (!ctx) return resolve(null);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob(resolve, "image/jpeg", 0.92);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/* ---------- ZIP (store, no compression) ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = -1;
  for (let i = 0; i < bytes.length; i++)
    c = (c >>> 8) ^ (CRC_TABLE[(c ^ (bytes[i] ?? 0)) & 0xff] ?? 0);
  return (c ^ -1) >>> 0;
}
export function zipBlob(files: { name: string; bytes: Uint8Array }[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const crc = crc32(f.bytes);
    const size = f.bytes.length;
    const head = new DataView(new ArrayBuffer(30));
    head.setUint32(0, 0x04034b50, true);
    head.setUint16(4, 20, true);
    head.setUint16(8, 0, true);
    head.setUint32(14, crc, true);
    head.setUint32(18, size, true);
    head.setUint32(22, size, true);
    head.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(head.buffer), name, f.bytes);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true);
    cen.setUint16(4, 20, true);
    cen.setUint16(6, 20, true);
    cen.setUint32(16, crc, true);
    cen.setUint32(20, size, true);
    cen.setUint32(24, size, true);
    cen.setUint16(28, name.length, true);
    cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + size;
  }
  const cenSize = central.reduce((t, c) => t + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cenSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)] as BlobPart[], {
    type: "application/zip",
  });
}

export function autoArrange(items: TracedItem[], s: TraceSettings, gap: number): void {
  const ready = items.filter((i) => i.paths && i.bbox);
  if (!ready.length) return;
  const cols = Math.ceil(Math.sqrt((ready.length * s.artW) / s.artH));
  const rows = Math.ceil(ready.length / cols);
  const cw = (s.artW - gap * (cols + 1)) / cols;
  const ch = (s.artH - gap * (rows + 1)) / rows;
  ready.forEach((item, i) => {
    if (!item.bbox) return;
    const cx = gap + (i % cols) * (cw + gap);
    const cy = gap + Math.floor(i / cols) * (ch + gap);
    const k = Math.min(cw / item.bbox.w, ch / item.bbox.h);
    const w = item.bbox.w * k;
    const h = item.bbox.h * k;
    item.layout = { x: cx + (cw - w) / 2, y: cy + (ch - h) / 2, w, h };
  });
}
