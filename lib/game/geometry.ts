import * as THREE from "three";
import { mergeGeometries, toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { hash } from "./city";

/** Paint a geometry one flat vertex colour so several parts can share a material. */
function tint(g: THREE.BufferGeometry, r: number, gr = r, b = r) {
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([r, gr, b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3));
  return g;
}

function merge(parts: THREE.BufferGeometry[]) {
  const flat = parts.map((p) => {
    const g = p.index ? p.toNonIndexed() : p;
    g.deleteAttribute("uv");
    return g;
  });
  return mergeGeometries(flat)!;
}

/** Extrude a side profile (x = forward, y = up) across the car's width, facing +Z. */
function profile(shape: THREE.Shape, width: number, bevel: number, fine: boolean, bend: (v: THREE.Vector3) => void) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    steps: fine ? 8 : 2,
    curveSegments: fine ? 14 : 4,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: fine ? 4 : 1,
  });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    bend(v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute("uv");
  const out = toCreasedNormals(g, 0.7);
  // The flat extrusion caps become the car's flanks; give them one smooth curve
  // instead of the fan of facets the triangulator leaves behind.
  const q = out.attributes.position;
  const n = out.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    if (Math.abs(n.getX(i)) < 0.8) continue;
    const side = Math.sign(n.getX(i));
    v.set(1, 0.55 * (q.getY(i) - 0.55), 0.16 * (q.getZ(i) / 2.2) ** 3).normalize();
    n.setXYZ(i, v.x * side, v.y, v.z);
  }
  return out;
}

export function wheel(fine = true): THREE.BufferGeometry {
  const seg = fine ? 28 : 12;
  const parts = [
    tint(new THREE.CylinderGeometry(0.345, 0.345, 0.23, seg), 0.012),
    tint(new THREE.CylinderGeometry(0.245, 0.245, 0.236, seg), 0.03),
  ];
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.BoxGeometry(0.075, 0.25, 0.24);
    spoke.translate(0, 0, 0.115);
    spoke.rotateY((i / 5) * Math.PI * 2);
    parts.push(tint(spoke, 0.42));
  }
  parts.push(tint(new THREE.CylinderGeometry(0.06, 0.06, 0.255, 12), 0.5));
  const g = merge(parts);
  g.rotateZ(Math.PI / 2);
  return g;
}

export const WHEELS: [number, number][] = [
  [0.8, 1.42],
  [-0.8, 1.42],
  [0.8, -1.38],
  [-0.8, -1.38],
];

/** An original three-box coupé, split by material. `fine` is for the player's own car. */
export function car(fine = true) {
  const body = new THREE.Shape();
  body.moveTo(-2.2, 0.36);
  body.lineTo(-2.26, 0.7);
  body.quadraticCurveTo(-2.24, 0.96, -1.95, 0.98);
  body.quadraticCurveTo(-1, 1.02, 0.7, 0.95);
  body.quadraticCurveTo(1.75, 0.9, 2.1, 0.74);
  body.quadraticCurveTo(2.28, 0.64, 2.26, 0.42);
  body.lineTo(2.2, 0.3);
  body.lineTo(1.84, 0.27);
  body.absarc(1.42, 0.33, 0.42, 0, Math.PI, false);
  body.lineTo(-0.96, 0.25);
  body.absarc(-1.38, 0.33, 0.42, 0, Math.PI, false);
  body.lineTo(-2.2, 0.36);
  const shell = (v: THREE.Vector3) => {
    const k = Math.abs(v.z) / 2.3;
    v.x *= 1 - 0.13 * k ** 4 - 0.07 * Math.max(0, v.y - 0.62);
    if (v.y > 0.7) v.y -= 0.045 * (v.x / 0.9) ** 2;
  };
  const paint = profile(body, 1.86, 0.06, fine, shell);

  const cabinShape = (o: number) => {
    const s = new THREE.Shape();
    s.moveTo(-1.85 + o, 0.94);
    s.quadraticCurveTo(-1.3, 1.36 - o * 0.2, -0.75, 1.39 - o * 0.2);
    s.quadraticCurveTo(-0.1, 1.42 - o * 0.2, 0.25, 1.33 - o * 0.2);
    s.lineTo(1.0 - o, 0.92);
    s.closePath();
    return s;
  };
  const taper = (v: THREE.Vector3) => {
    v.x *= 1 - 0.5 * Math.max(0, v.y - 0.92);
    v.y -= 0.03 * (v.x / 0.8) ** 2;
  };
  const glass = profile(cabinShape(0), 1.6, 0.05, fine, taper);

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.12, 1.33);
  roofShape.quadraticCurveTo(-0.95, 1.44, -0.7, 1.45);
  roofShape.quadraticCurveTo(-0.1, 1.475, 0.2, 1.4);
  roofShape.lineTo(0.16, 1.36);
  roofShape.lineTo(-1.0, 1.33);
  const roof = profile(roofShape, 1.6, 0.03, fine, taper);

  const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.rotateY(ry);
    g.translate(x, y, z);
    return g;
  };
  const trim = [
    tint(box(1.5, 0.42, 4.0, 0, 0.46, 0), 0.008),
    tint(box(1.3, 0.17, 0.1, 0, 0.43, 2.27), 0.01),
    tint(box(1.45, 0.14, 0.1, 0, 0.42, -2.24), 0.015),
    tint(box(0.16, 0.12, 0.2, 0.97, 1.0, 0.62), 0.02),
    tint(box(0.16, 0.12, 0.2, -0.97, 1.0, 0.62), 0.02),
    tint(box(0.46, 0.11, 0.02, 0, 0.6, -2.335), 0.4),
    // Lamp housings, exhausts and the front blade.
    tint(box(1.56, 0.12, 0.06, 0, 0.8, -2.27), 0.006),
    tint(box(0.16, 0.05, 0.08, 0.5, 0.33, -2.25), 0.3),
    tint(box(0.16, 0.05, 0.08, -0.5, 0.33, -2.25), 0.3),
    tint(box(1.5, 0.03, 0.2, 0, 0.29, 2.2), 0.02),
  ];
  const wheels = WHEELS.map(([x, z]) => wheel(fine).translate(x, 0.345, z));
  const front = [1, -1].map((s) => box(0.46, 0.05, 0.12, s * 0.56, 0.7, 2.14, s * 0.22));
  const rear = [box(1.42, 0.022, 0.06, 0, 0.825, -2.285), ...[1, -1].flatMap((s) => [0, 1, 2].map((k) => box(0.085, 0.035, 0.06, s * (0.66 - k * 0.11), 0.782, -2.285)))];

  return { paint: merge([paint, roof]), glass: merge([glass]), trim: merge(trim), wheels: merge(wheels), front: merge(front), rear: merge(rear) };
}

export function lamp() {
  const pole = new THREE.CylinderGeometry(0.06, 0.1, 7.4, 8).translate(0, 3.7, 0);
  const arm = new THREE.BoxGeometry(2.6, 0.07, 0.07).translate(-1.2, 7.4, 0);
  const cap = new THREE.BoxGeometry(0.8, 0.09, 0.26).translate(-2.3, 7.4, 0);
  const base = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8).translate(0, 0.35, 0);
  return { post: merge([pole, arm, cap, base]), head: new THREE.BoxGeometry(0.66, 0.04, 0.2).translate(-2.3, 7.34, 0) };
}

export function signal() {
  const pole = new THREE.CylinderGeometry(0.06, 0.08, 5.6, 8).translate(0, 2.8, 0);
  const arm = new THREE.BoxGeometry(4.6, 0.08, 0.08).translate(-2.3, 5.5, 0);
  const housing = new THREE.BoxGeometry(0.36, 1.05, 0.24).translate(-4.3, 5.2, 0);
  return { post: merge([pole, arm, housing]) };
}

/** Trunk plus leaf cards whose normals point out of the crown for soft shading. */
export function tree(fine = true) {
  const trunk = new THREE.CylinderGeometry(0.09, 0.2, 3.4, 7).translate(0, 1.7, 0).toNonIndexed();
  const limbs = [0, 1, 2, 3].map((i) => {
    const g = new THREE.CylinderGeometry(0.035, 0.08, 2.2, 5).toNonIndexed();
    g.translate(0, 1.1, 0);
    g.rotateZ(0.6);
    g.rotateY(i * 1.57 + 0.4);
    g.translate(0, 2.7, 0);
    return g;
  });
  const pos: number[] = [];
  const nor: number[] = [];
  const v = new THREE.Vector3();
  const e = new THREE.Euler();
  for (let i = 0; i < (fine ? 620 : 90); i++) {
    const a = hash(i, 1) * 6.283;
    const b = Math.acos(2 * hash(i, 2) - 1);
    const lump = 0.78 + 0.32 * Math.sin(a * 3 + b * 4);
    const r = (0.45 + 0.55 * Math.sqrt(hash(i, 3))) * lump;
    const c = new THREE.Vector3(Math.sin(b) * Math.cos(a) * 2.15 * r, Math.cos(b) * 1.95 * r + 4.9, Math.sin(b) * Math.sin(a) * 2.15 * r);
    const n = new THREE.Vector3(c.x, (c.y - 4.6) * 1.2, c.z).normalize();
    e.set(hash(i, 4) * 6, hash(i, 5) * 6, hash(i, 6) * 6);
    const s = (0.2 + hash(i, 7) * 0.17) * (fine ? 1 : 2.3);
    for (const [px, py] of [[-1, 0], [0, -0.55], [1, 0], [-1, 0], [1, 0], [0, 0.55]]) {
      v.set(px * s, py * s, 0).applyEuler(e).add(c);
      pos.push(v.x, v.y, v.z);
      nor.push(n.x, n.y, n.z);
    }
  }
  const leaves = new THREE.BufferGeometry();
  leaves.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  leaves.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return { wood: merge([trunk, ...limbs]), leaves };
}
