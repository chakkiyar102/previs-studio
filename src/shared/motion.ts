import type { AssetPath, CameraPath, CameraPose, Vec3 } from "./scene";

/** Seconds a path takes at 100% speed. */
export const BASE_PATH_SECONDS = 3;

type PathType = AssetPath["type"];

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Quadratic curve that passes through the middle point at t = 0.5. */
function curve(a: Vec3, m: Vec3, b: Vec3, t: number): Vec3 {
  const c = m.map((v, i) => 2 * v - (a[i]! + b[i]!) / 2) as Vec3;
  const u = 1 - t;
  return [0, 1, 2].map((i) => u * u * a[i]! + 2 * u * t * c[i]! + t * t * b[i]!) as Vec3;
}

export function pathDuration(
  path: { start: unknown; end: unknown; speed: number },
  holdSeconds = 0,
): number {
  if (!path.start || !path.end) return 0;
  return BASE_PATH_SECONDS / (path.speed / 100) + holdSeconds;
}

/** Point along start → (middle) → end at `seconds`, holding at the middle. */
export function pointAt(
  points: { start: Vec3; middle: Vec3 | null; end: Vec3 },
  type: PathType,
  moveSeconds: number,
  holdSeconds: number,
  seconds: number,
): Vec3 {
  const { start, middle, end } = points;
  if (!middle) return lerp(start, end, clamp(seconds / moveSeconds));
  const half = moveSeconds / 2;
  const hold = type === "waypoint" || holdSeconds > 0 ? holdSeconds : 0;
  // Before the middle, the hold, then after.
  let phase: number;
  if (seconds <= half) phase = (seconds / half) * 0.5;
  else if (seconds <= half + hold) phase = 0.5;
  else phase = 0.5 + clamp((seconds - half - hold) / half) * 0.5;
  if (type === "curve") return curve(start, middle, end, phase);
  return phase <= 0.5 ? lerp(start, middle, phase * 2) : lerp(middle, end, (phase - 0.5) * 2);
}

function clamp(t: number) {
  return Math.max(0, Math.min(1, t));
}

export function assetPositionAt(path: AssetPath, seconds: number): Vec3 | null {
  if (!path.start || !path.end) return null;
  const move = BASE_PATH_SECONDS / (path.speed / 100);
  const hold = path.type === "waypoint" && path.middle ? 0.5 : 0;
  return pointAt(
    { start: path.start, middle: path.middle, end: path.end },
    path.type,
    move,
    hold,
    seconds,
  );
}

export function assetPathSeconds(path: AssetPath): number {
  if (!path.start || !path.end) return 0;
  const hold = path.type === "waypoint" && path.middle ? 0.5 : 0;
  return BASE_PATH_SECONDS / (path.speed / 100) + hold;
}

export function cameraPathSeconds(path: CameraPath): number {
  if (!path.start || !path.end) return 0;
  return BASE_PATH_SECONDS / (path.speed / 100) + (path.middle ? path.holdSeconds : 0);
}

export function cameraAt(path: CameraPath, seconds: number): CameraPose | null {
  if (!path.start || !path.end) return null;
  const move = BASE_PATH_SECONDS / (path.speed / 100);
  const hold = path.middle ? path.holdSeconds : 0;
  const pts = (key: "position" | "target") => ({
    start: path.start![key],
    middle: path.middle ? path.middle[key] : null,
    end: path.end![key],
  });
  return {
    position: pointAt(pts("position"), path.type, move, hold, seconds),
    target: pointAt(pts("target"), path.type, move, hold, seconds),
    lens: path.start.lens,
  };
}

/** A recorded take: samples of the camera and each moving object. */
export interface TakeTrack {
  fps: number;
  camera: CameraPose[];
  objects: Record<string, Vec3[]>;
}

export function sampleAt<T>(samples: T[], fps: number, seconds: number): T | undefined {
  if (samples.length === 0) return undefined;
  const i = Math.min(samples.length - 1, Math.max(0, Math.round(seconds * fps)));
  return samples[i];
}
