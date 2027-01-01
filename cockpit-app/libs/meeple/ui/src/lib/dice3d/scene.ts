import {
  AmbientLight,
  BackSide,
  BasicShadowMap,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { DiceRoll, DieStyle } from '../diceShared';
import { SCENE } from '../palette';
import { faceCanvas, type DieKind } from './faces';
import {
  EVENT_FACES,
  NUM_FACES,
  restOrientation,
  sideOfValue,
  sidesOfEvent,
} from './orientation';

const S = 1.2;
/** Corner radius of a die: the yellow one is square-cornered and the red one round, like the flat dice. */
const radiusOf = (kind: DieKind, style: DieStyle) =>
  kind === 'yellow'
    ? RADIUS[style] * 0.5
    : kind === 'red'
      ? Math.min(0.3, RADIUS[style] * 2.2)
      : RADIUS[style];
const RADIUS: Record<DieStyle, number> = { wood: 0.13, resin: 0.06, ink: 0.09 };
const DURATION: Record<DieStyle, number> = {
  wood: 1.55,
  resin: 1.25,
  ink: 0.75,
};
const STAGGER: Record<DieStyle, number> = {
  wood: 0.05,
  resin: 0.13,
  ink: 0.09,
};
const rand = (a: number, b: number) => a + Math.random() * (b - a);

interface Die {
  m: Group;
  q: Quaternion;
  end: Vector3;
  delay: number;
  from?: Vector3;
  len?: number;
  axis: Vector3;
  turn: number;
  sq?: number;
}

/** A cube with rounded edges, UV-mapped so each side shows its own material's picture. */
function roundedBox(r: number): BufferGeometry {
  const n = 7;
  const g = new BoxGeometry(1, 1, 1, n * 2, n * 2, n * 2);
  const p = g.attributes['position'] as BufferAttribute;
  const nm = g.attributes['normal'] as BufferAttribute;
  const uv = g.attributes['uv'] as BufferAttribute;
  const h = 0.5 - r;
  const v = new Vector3();
  const c = new Vector3();
  // Pull grid lines to the rim so the rounding gets the vertices, not the flat middle.
  const warp = (t: number) => {
    const a = Math.abs(t) * 2;
    const k = 1 / n;
    return (
      Math.sign(t) *
      (a < k * 1.01 ? (a / k) * h * 0.5 : h + ((a - k) / (1 - k)) * r)
    );
  };
  const orig = p.clone();
  for (let i = 0; i < p.count; i++) {
    v.set(warp(p.getX(i)), warp(p.getY(i)), warp(p.getZ(i)));
    c.set(
      Math.max(-h, Math.min(h, v.x)),
      Math.max(-h, Math.min(h, v.y)),
      Math.max(-h, Math.min(h, v.z)),
    );
    v.sub(c);
    if (v.lengthSq() < 1e-9) v.set(nm.getX(i), nm.getY(i), nm.getZ(i));
    v.normalize();
    nm.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
    const W = [warp(orig.getX(i)), warp(orig.getY(i)), warp(orig.getZ(i))] as [
      number,
      number,
      number,
    ];
    const f = Math.floor(i / (n * 2 + 1) ** 2);
    const [a, b] = [
      [-W[2], W[1]],
      [W[2], W[1]],
      [W[0], -W[2]],
      [W[0], W[2]],
      [W[0], W[1]],
      [-W[0], W[1]],
    ][f] as [number, number];
    uv.setXY(i, a + 0.5, b + 0.5);
  }
  return g;
}

/** The 3D table: three dice that are thrown on to a transparent floor and stop on a given roll. */
export class DiceScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private cam = new PerspectiveCamera(28, 1, 0.1, 100);
  private floor: Mesh<PlaneGeometry, ShadowMaterial>;
  private meshes = new Map<string, Group>();
  private dice: Die[] = [];
  private style: DieStyle = 'wood';
  private raf = 0;
  private resources: { dispose(): void }[] = [];
  private lastDims = { w: 0, h: 0 };

  /** Throws when the device can't draw WebGL. */
  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    const env = new Scene();
    env.background = new Color(SCENE.background);
    for (const [x, y, z, w, h, l] of [
      [0, 9, 0, 6, 6, 9],
      [8, 4, 3, 3, 6, 5],
      [-8, 5, -3, 3, 7, 4],
    ] as const) {
      const m = new Mesh(
        new PlaneGeometry(w, h),
        new MeshBasicMaterial({
          color: new Color(l, l, l * 0.95),
          side: DoubleSide,
        }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      env.add(m);
    }
    const pmrem = new PMREMGenerator(this.renderer);
    const target = pmrem.fromScene(env, 0.03);
    this.scene.environment = target.texture;
    this.resources.push(target, pmrem);
    const sun = new DirectionalLight(SCENE.sun, 2.4);
    sun.position.set(-4, 9, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -7,
      right: 7,
      top: 7,
      bottom: -7,
    });
    this.scene.add(sun, new AmbientLight(SCENE.ambient, 0.5));
    this.floor = new Mesh(
      new PlaneGeometry(40, 40),
      new ShadowMaterial({ opacity: 0.36 }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  private make(kind: DieKind): Group {
    const style = this.style;
    const key = `${kind}-${style}`;
    const cached = this.meshes.get(key);
    if (cached) return cached;
    const sides: (number | (typeof EVENT_FACES)[number])[] =
      kind === 'event' ? EVENT_FACES : NUM_FACES;
    const tex = (f: (typeof sides)[number], mode: 'color' | 'bump') => {
      const t = new CanvasTexture(faceCanvas(kind, f, style, mode));
      if (mode === 'color') t.colorSpace = SRGBColorSpace;
      t.anisotropy = 8;
      this.resources.push(t);
      return t;
    };
    const mats: Material[] = sides.map((f) => {
      const map = tex(f, 'color');
      if (style === 'wood')
        return new MeshPhysicalMaterial({
          map,
          bumpMap: tex(f, 'bump'),
          bumpScale: 3,
          roughness: 0.62,
          clearcoat: 0.25,
          clearcoatRoughness: 0.5,
          envMapIntensity: 0.45,
        });
      if (style === 'resin')
        return new MeshPhysicalMaterial({
          map,
          transparent: true,
          side: DoubleSide,
          roughness: 0.12,
          clearcoat: 0.35,
          clearcoatRoughness: 0.05,
          envMapIntensity: 0.4,
        });
      return new MeshBasicMaterial({ map });
    });
    const group = new Group();
    const body = new Mesh(roundedBox(radiusOf(kind, style)), mats);
    body.castShadow = true;
    group.add(body);
    if (style === 'ink') {
      const outline = new Mesh(
        roundedBox(radiusOf(kind, style) + 0.03),
        new MeshBasicMaterial({ color: SCENE.dieBack, side: BackSide }),
      );
      outline.scale.setScalar(1.075);
      group.add(outline);
    }
    this.resources.push(...mats);
    group.userData['radius'] = radiusOf(kind, style);
    group.scale.setScalar(S);
    this.meshes.set(key, group);
    return group;
  }

  /** Height of the die's centre so that its lowest corner touches the floor. */
  private support(q: Quaternion, r: number) {
    // Sum of the absolute y components of the three local axes.
    const x = new Vector3(1, 0, 0).applyQuaternion(q).y;
    const y = new Vector3(0, 1, 0).applyQuaternion(q).y;
    const z = new Vector3(0, 0, 1).applyQuaternion(q).y;
    const s = Math.abs(x) + Math.abs(y) + Math.abs(z);
    return S * ((0.5 - r) * s + r);
  }

  /** Fits the picture to the size of its slot. */
  resize(w: number, h: number) {
    if (!w || !h) return;
    this.lastDims = { w, h };
    this.renderer.setSize(w, h, false);
    const a = w / h;
    this.cam.aspect = a;
    const dir = { wood: [0, 9, 5.2], resin: [0, 9, 3.4], ink: [0, 8, 4.2] }[
      this.style
    ] as [number, number, number];
    const half = Math.tan(((28 / 2) * Math.PI) / 180);
    const d = Math.max(3 / (half * a), 1.9 / half);
    this.cam.position.copy(new Vector3(...dir).normalize().multiplyScalar(d));
    this.cam.lookAt(0, 0.5, 0);
    this.cam.updateProjectionMatrix();
    this.draw();
  }

  private draw() {
    this.renderer.render(this.scene, this.cam);
  }

  /**
   * Puts the dice on the table showing `roll`. With `animate` they are thrown first, and
   * `done` is called once they stopped; the last frame is always the given roll.
   */
  show(roll: DiceRoll, style: DieStyle, animate: boolean, done?: () => void) {
    cancelAnimationFrame(this.raf);
    this.style = style;
    for (const d of this.dice) this.scene.remove(d.m);
    this.dice = [];
    this.renderer.shadowMap.type =
      style === 'ink' ? BasicShadowMap : PCFSoftShadowMap;
    this.floor.material.opacity = style === 'ink' ? 0.55 : 0.36;
    this.floor.material.needsUpdate = true;
    const list: [DieKind, number][] = [
      ['yellow', sideOfValue(roll.yellow)],
      ['red', sideOfValue(roll.red)],
    ];
    if (roll.event) {
      const all = sidesOfEvent(roll.event);
      list.push(['event', all[Math.floor(Math.random() * all.length)] ?? 0]);
    }
    const gap = list.length === 3 ? 1.72 : 2.1;
    const side = Math.random() < 0.5 ? -1 : 1;
    list.forEach(([kind, f], i) => {
      const m = this.make(kind);
      m.scale.setScalar(S);
      this.scene.add(m);
      const loose = style === 'wood';
      const x = (i - (list.length - 1) / 2) * gap;
      const end = new Vector3(
        x + (loose ? rand(-0.08, 0.08) : 0),
        0,
        loose ? rand(-0.5, 0.5) : 0,
      );
      const d: Die = {
        m,
        q: restOrientation(f, loose ? rand(-0.42, 0.42) : 0),
        end,
        delay: i * STAGGER[style],
        axis: new Vector3(),
        turn: 0,
      };
      if (style === 'wood') {
        d.from = end.clone().add(new Vector3(side * 6, 0, 3.2));
        d.delay = (side < 0 ? list.length - 1 - i : i) * 0.05;
        const mv = end.clone().sub(d.from);
        d.len = mv.length();
        d.axis = new Vector3(mv.z, 0, -mv.x).normalize();
        d.turn = (d.len / S) * 2 * 1.05;
      } else if (style === 'resin') {
        d.axis = new Vector3(
          rand(-1, 1),
          rand(-0.5, 0.5),
          rand(-1, 1),
        ).normalize();
        d.turn = rand(8, 11);
      } else {
        d.axis = new Vector3(i % 2 ? 1 : 0.0001, 0, i % 2 ? 0 : 1).normalize();
        d.turn = Math.PI * 2 * (Math.random() < 0.5 ? -1 : 1);
      }
      this.dice.push(d);
    });
    const T = DURATION[style];
    const total = T + Math.max(...this.dice.map((d) => d.delay));
    const extra = new Quaternion();
    const bounce = (u: number, hops: [number, number, number][]) => {
      let a = 0;
      for (const [s, e, h] of hops)
        if (u >= s && u < e) {
          const k = (u - s) / (e - s);
          a = h * 4 * k * (1 - k);
        }
      return a;
    };
    const pose = (sec: number) => {
      for (const d of this.dice) {
        const u = Math.min(1, Math.max(0, (sec - d.delay) / T));
        let rem: number;
        let lift = 0;
        d.m.scale.setScalar(S);
        d.m.position.copy(d.end);
        if (style === 'wood') {
          const k = Math.min(1, u / 0.93);
          rem = (1 - k) ** 1.7;
          d.m.position.lerpVectors(d.end, d.from as Vector3, rem);
          lift = bounce(u, [
            [-0.14, 0.16, 1.7],
            [0.16, 0.38, 0.75],
            [0.38, 0.54, 0.28],
          ]);
          if (u > 0.93 && u < 1)
            lift += 0.03 * Math.sin(((u - 0.93) / 0.07) * Math.PI);
          extra.setFromAxisAngle(d.axis, -d.turn * rem);
        } else if (style === 'resin') {
          rem =
            u < 0.42
              ? 1 - u * 1.35
              : 0.433 * Math.max(0, 1 - (u - 0.42) / 0.58) ** 2.4;
          lift =
            u < 0.42
              ? 8 * (1 - (u / 0.42) ** 2)
              : bounce(u, [
                  [0.42, 0.72, 1.15],
                  [0.72, 0.88, 0.3],
                  [0.88, 0.96, 0.06],
                ]);
          extra.setFromAxisAngle(d.axis, d.turn * rem);
        } else {
          const k = Math.min(1, Math.max(0, (u - 0.16) / 0.6));
          rem = 1 - k * k * (3 - 2 * k);
          lift = k > 0 && k < 1 ? 2.1 * 4 * k * (1 - k) : 0;
          extra.setFromAxisAngle(d.axis, d.turn * rem);
          d.sq =
            u < 0.16
              ? Math.sin((u / 0.16) * Math.PI) * 0.28
              : u > 0.76 && u < 1
                ? Math.sin(((u - 0.76) / 0.24) * Math.PI) *
                  0.3 *
                  (1 - (u - 0.76) / 0.24)
                : 0;
        }
        d.m.quaternion.copy(extra).multiply(d.q);
        let y =
          this.support(d.m.quaternion, d.m.userData['radius'] as number) + lift;
        if (style === 'ink' && d.sq) {
          // Squash along the local axis that points up.
          const up = new Vector3(0, 1, 0).applyQuaternion(
            d.m.quaternion.clone().invert(),
          );
          const squash = d.sq;
          const sc = [up.x, up.y, up.z].map(
            (v) => S * (Math.abs(v) > 0.7 ? 1 - squash : 1 + squash * 0.45),
          ) as [number, number, number];
          d.m.scale.set(...sc);
          y *= 1 - d.sq;
        }
        d.m.position.y = y;
      }
      this.draw();
    };
    if (this.lastDims.w) this.resize(this.lastDims.w, this.lastDims.h);
    if (!animate) {
      pose(99);
      done?.();
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const s = (now - t0) / 1000;
      pose(s);
      if (s < total) this.raf = requestAnimationFrame(step);
      else done?.();
    };
    this.raf = requestAnimationFrame(step);
  }

  /** Frees the GPU memory. */
  dispose() {
    cancelAnimationFrame(this.raf);
    for (const r of this.resources) r.dispose();
    this.renderer.dispose();
  }
}
