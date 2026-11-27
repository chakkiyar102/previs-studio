import type { CameraPose, Vec3 } from "./scene";

/**
 * The reverse angle for a conversation pair: the camera mirrored across the
 * plane halfway between the two figures, so it stays on the same side of the
 * line between them and keeps its height and lens.
 */
export function reverseAngle(camera: CameraPose, a: Vec3, b: Vec3): CameraPose {
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[2] + b[2]) / 2;
  let ux = b[0] - a[0];
  let uz = b[2] - a[2];
  const len = Math.hypot(ux, uz) || 1;
  ux /= len;
  uz /= len;
  const mirror = (p: Vec3): Vec3 => {
    const dx = p[0] - mx;
    const dz = p[2] - mz;
    const along = dx * ux + dz * uz;
    return [p[0] - 2 * along * ux, p[1], p[2] - 2 * along * uz];
  };
  return { position: mirror(camera.position), target: mirror(camera.target), lens: camera.lens };
}

/** Vertical field of view in degrees for a focal length on a 36 mm wide, 16:9 frame. */
export function verticalFov(lensMm: number): number {
  const filmHeight = 36 * (9 / 16);
  return (2 * Math.atan(filmHeight / (2 * lensMm)) * 180) / Math.PI;
}

export function describeAngle(camera: CameraPose): string {
  const dy = camera.target[1] - camera.position[1];
  const flat = Math.hypot(
    camera.target[0] - camera.position[0],
    camera.target[2] - camera.position[2],
  );
  const tilt = (Math.atan2(dy, flat) * 180) / Math.PI;
  if (tilt < -30) return "high angle, looking steeply down";
  if (tilt < -8) return "slightly high angle";
  if (tilt > 30) return "low angle, looking steeply up";
  if (tilt > 8) return "slightly low angle";
  return "eye level";
}

export function tiltDegrees(camera: CameraPose): number {
  const dy = camera.target[1] - camera.position[1];
  const flat = Math.hypot(
    camera.target[0] - camera.position[0],
    camera.target[2] - camera.position[2],
  );
  return Math.round((Math.atan2(dy, flat) * 180) / Math.PI);
}

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

export function shotSize(lensMm: number, distanceM: number): string {
  // Visible frame height at the subject, in metres.
  const h = (2 * distanceM * Math.tan(((verticalFov(lensMm) / 2) * Math.PI) / 180));
  if (h < 0.5) return "close-up";
  if (h < 1.1) return "medium close-up";
  if (h < 1.9) return "medium shot";
  if (h < 3.2) return "full shot";
  return "wide shot";
}
