/**
 * Deterministic city generator. Every block is a pure function of its grid
 * coordinates, so the world is endless and nothing has to be stored.
 * Units are metres. Streets run along multiples of BLOCK on both axes.
 */
export const BLOCK = 96;
export const CARRIAGE = 7; // half width of the roadway
export const LOT = 11; // distance from street centre to the building line

export type Box = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  seed: number;
  /** 0 brick, 1 concrete, 2 curtain wall, 3 stone, 4 plain (no windows) */
  style: number;
};
export type Footprint = { x0: number; x1: number; z0: number; z1: number };
export type Tree = { x: number; z: number; s: number; r: number };
export type Block = {
  i: number;
  j: number;
  park: boolean;
  boxes: Box[];
  solids: Footprint[];
  trees: Tree[];
};

export function hash(a: number, b: number, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function rng(i: number, j: number) {
  let n = 0;
  return () => hash(i, j, ++n);
}

function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) ** 2 * (3 - 2 * (x - xi));
  const v = (y - yi) ** 2 * (3 - 2 * (y - yi));
  const top = hash(xi, yi, 91) * (1 - u) + hash(xi + 1, yi, 91) * u;
  const bottom = hash(xi, yi + 1, 91) * (1 - u) + hash(xi + 1, yi + 1, 91) * u;
  return top * (1 - v) + bottom * v;
}

/** 0 = low-rise edge of town, 1 = high-rise core. The origin is always a core. */
export function density(i: number, j: number): number {
  const core = Math.exp(-(i * i + j * j) / 14);
  return Math.min(1, Math.max(core, smoothNoise(i / 4.5 + 7.3, j / 4.5 + 2.1) ** 1.6));
}

const FIRST = ["Cinder", "Harrow", "Lantern", "Mercer", "Tallow", "Ferry", "Orchard", "Quarry", "Signal", "Copper", "Weaver", "Falcon"];
const LAST = ["Row", "Yards", "Heights", "Basin", "Cross", "Gate", "Fields", "Works", "Hill", "Wharf"];

/** Districts are 4×4 blocks and share a name. */
export function districtName(i: number, j: number): string {
  const a = Math.floor((i + 2) / 4);
  const b = Math.floor((j + 2) / 4);
  return `${FIRST[Math.floor(hash(a, b, 5) * FIRST.length)]} ${LAST[Math.floor(hash(a, b, 6) * LAST.length)]}`;
}

const cache = new Map<string, Block>();

export function blockAt(i: number, j: number): Block {
  const key = `${i},${j}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const block = generate(i, j);
  if (cache.size > 4000) cache.clear();
  cache.set(key, block);
  return block;
}

function generate(i: number, j: number): Block {
  const r = rng(i, j);
  const x0 = i * BLOCK + LOT;
  const z0 = j * BLOCK + LOT;
  const size = BLOCK - LOT * 2;
  const d = density(i, j);
  const park = r() < 0.09 && !(i === 0 && j === 0);
  const block: Block = { i, j, park, boxes: [], solids: [], trees: [] };

  if (park) {
    for (let n = 0; n < 26; n++) {
      block.trees.push({ x: x0 + 3 + r() * (size - 6), z: z0 + 3 + r() * (size - 6), s: 0.85 + r() * 0.6, r: r() * 6.28 });
    }
    return block;
  }

  // Street trees sit mid-pavement, clear of the lamp posts at 16/48/80 m.
  for (const t of [32, 64]) {
    if (r() < 0.6) block.trees.push({ x: i * BLOCK + 9.4, z: j * BLOCK + t, s: 0.6 + r() * 0.15, r: r() * 6.28 });
    if (r() < 0.6) block.trees.push({ x: i * BLOCK + t, z: j * BLOCK + 9.4, s: 0.6 + r() * 0.15, r: r() * 6.28 });
  }

  const cols = d > 0.72 ? (r() < 0.45 ? 1 : 2) : r() < 0.5 ? 2 : 3;
  const rows = d > 0.72 ? (cols === 1 ? 1 : 2) : 2;
  const cw = size / cols;
  const cd = size / rows;
  for (let a = 0; a < cols; a++) {
    for (let b = 0; b < rows; b++) {
      const gap = d > 0.72 ? 1.5 : 0.15;
      addBuilding(block, x0 + (a + 0.5) * cw, z0 + (b + 0.5) * cd, cw - gap * 2, cd - gap * 2, d, r);
    }
  }
  return block;
}

function addBuilding(block: Block, x: number, z: number, w: number, d: number, dens: number, r: () => number) {
  const seed = r();
  const tall = dens ** 2.1;
  const height = Math.round((13 + tall * 125) * (0.6 + r() * 0.85) / 3.6) * 3.6 + 1.2;
  const pick = r();
  const style = height > 60 ? (pick < 0.5 ? 2 : pick < 0.75 ? 1 : 3) : pick < 0.42 ? 0 : pick < 0.72 ? 1 : pick < 0.88 ? 3 : 2;
  const put = (bx: number, y: number, bz: number, bw: number, h: number, bd: number, s = style) =>
    block.boxes.push({ x: bx, y, z: bz, w: bw, h, d: bd, seed, style: s });

  block.solids.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });

  let y = 0;
  let tw = w;
  let td = d;
  if (height > 46) {
    const podium = 12 + Math.floor(r() * 4) * 3.6;
    put(x, 0, z, w, podium, d);
    put(x, podium, z, w + 0.5, 0.7, d + 0.5, 4);
    y = podium;
    tw = w * (0.6 + r() * 0.18);
    td = d * (0.6 + r() * 0.18);
    if (r() < 0.6) {
      const mid = podium + (height - podium) * (0.55 + r() * 0.2);
      put(x, y, z, tw, mid - y, td);
      put(x, mid, z, tw + 0.4, 0.6, td + 0.4, 4);
      y = mid;
      tw *= 0.78;
      td *= 0.78;
    }
  }
  put(x, y, z, tw, height - y, td);
  put(x, height, z, tw + 0.5, 0.9, td + 0.5, 4);

  const units = 2 + Math.floor(r() * 4);
  for (let n = 0; n < units; n++) {
    const uw = 1.6 + r() * tw * 0.16;
    const ud = 1.6 + r() * td * 0.16;
    put(x + (r() - 0.5) * (tw - uw - 2), height + 0.9, z + (r() - 0.5) * (td - ud - 2), uw, 1.4 + r() * 3, ud, 4);
  }
  if (height > 95) put(x, height, z, 0.5, 14 + r() * 16, 0.5, 4);
}

export type Hit = { nx: number; nz: number };

/** Push a circle out of one footprint. */
function pushOut(p: { x: number; z: number }, radius: number, s: Footprint): Hit | null {
  const cx = Math.max(s.x0, Math.min(p.x, s.x1));
  const cz = Math.max(s.z0, Math.min(p.z, s.z1));
  const dx = p.x - cx;
  const dz = p.z - cz;
  const dist = Math.hypot(dx, dz);
  if (dist >= radius) return null;
  if (dist > 1e-5) {
    const hit = { nx: dx / dist, nz: dz / dist };
    p.x = cx + hit.nx * radius;
    p.z = cz + hit.nz * radius;
    return hit;
  }
  // The centre is inside: leave through the nearest side.
  const [depth, nx, nz] = [
    [p.x - s.x0, -1, 0],
    [s.x1 - p.x, 1, 0],
    [p.z - s.z0, 0, -1],
    [s.z1 - p.z, 0, 1],
  ].sort((a, b) => a[0] - b[0])[0];
  p.x += nx * (depth + radius);
  p.z += nz * (depth + radius);
  return { nx, nz };
}

/** Push a circle out of buildings and `extra` obstacles. Returns the normal of the last hit. */
export function collide(p: { x: number; z: number }, radius: number, extra: readonly Footprint[] = []): Hit | null {
  let hit: Hit | null = null;
  for (const s of extra) hit = pushOut(p, radius, s) ?? hit;
  const bi = Math.floor(p.x / BLOCK);
  const bj = Math.floor(p.z / BLOCK);
  for (let i = bi - 1; i <= bi + 1; i++) {
    for (let j = bj - 1; j <= bj + 1; j++) {
      for (const s of blockAt(i, j).solids) hit = pushOut(p, radius, s) ?? hit;
    }
  }
  return hit;
}

export function insideBuilding(x: number, z: number, pad = 0.4): boolean {
  return blockAt(Math.floor(x / BLOCK), Math.floor(z / BLOCK)).solids.some(
    (s) => x > s.x0 - pad && x < s.x1 + pad && z > s.z0 - pad && z < s.z1 + pad,
  );
}
