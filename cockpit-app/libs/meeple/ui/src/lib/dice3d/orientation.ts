import { Matrix4, Quaternion, Vector3 } from 'three';
import type { EventFace } from '../diceShared';

/** Value on each side of a box, in the order of its materials: +x -x +y -y +z -z. */
export const NUM_FACES = [3, 4, 1, 6, 2, 5];
export const EVENT_FACES: EventFace[] = [
  'ship',
  'yellow',
  'ship',
  'blue',
  'ship',
  'green',
];

const NORMALS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];
/** Which way is "up" in the picture on each side. */
const UPS = [
  [0, 1, 0],
  [0, 1, 0],
  [0, 0, -1],
  [0, 0, 1],
  [0, 1, 0],
  [0, 1, 0],
];

/** The index of the side of a numbered die that carries `value`. */
export const sideOfValue = (value: number) => NUM_FACES.indexOf(value);

/** The sides of the event die that carry `face`. */
export const sidesOfEvent = (face: EventFace) =>
  EVENT_FACES.flatMap((f, i) => (f === face ? [i] : []));

/** The orientation that puts side `side` on top, its picture upright for the camera, turned by `yaw`. */
export function restOrientation(side: number, yaw = 0): Quaternion {
  const n = new Vector3(...(NORMALS[side] as [number, number, number]));
  const u = new Vector3(...(UPS[side] as [number, number, number]));
  const r = u.clone().cross(n);
  const m = new Matrix4().set(
    r.x,
    r.y,
    r.z,
    0,
    n.x,
    n.y,
    n.z,
    0,
    -u.x,
    -u.y,
    -u.z,
    0,
    0,
    0,
    0,
    1,
  );
  return new Quaternion()
    .setFromAxisAngle(new Vector3(0, 1, 0), yaw)
    .multiply(new Quaternion().setFromRotationMatrix(m));
}

/** The index of the side pointing up for a die turned by `q`. */
export function topSide(q: Quaternion): number {
  const up = new Vector3(0, 1, 0).applyQuaternion(q.clone().invert());
  const axis = [up.x, up.y, up.z].findIndex((v) => Math.abs(v) > 0.99);
  return axis * 2 + ((up.toArray()[axis] ?? 0) < 0 ? 1 : 0);
}
