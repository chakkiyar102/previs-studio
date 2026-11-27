import { z } from "zod";

export type Vec3 = [number, number, number];
const vec3 = z.tuple([z.number(), z.number(), z.number()]);

/** Colours a part can take: the app's own theme tokens. */
export const COLOR_TOKENS = [
  "muted",
  "secondary",
  "accent",
  "primary",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "foreground",
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

export const PART_KINDS = ["box", "wall", "floor"] as const;

export const partSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  kind: z.enum(PART_KINDS),
  position: vec3,
  rotation: vec3,
  size: vec3,
  color: z.enum(COLOR_TOKENS),
});
export type Part = z.infer<typeof partSchema>;

export const JOINTS = [
  "head",
  "torso",
  "leftArm",
  "rightArm",
  "leftElbow",
  "rightElbow",
  "leftLeg",
  "rightLeg",
  "leftKnee",
  "rightKnee",
] as const;
export type Joint = (typeof JOINTS)[number];
/** Degrees about x, y, z for each joint. */
export const poseSchema = z.partialRecord(z.enum(JOINTS), vec3);
export type Pose = Partial<Record<Joint, Vec3>>;

export const ASSETS = {
  figure: { label: "Figure", size: [0.5, 1.75, 0.3] as Vec3 },
  chair: { label: "Chair", size: [0.5, 0.9, 0.5] as Vec3 },
  table: { label: "Table", size: [1.4, 0.75, 0.8] as Vec3 },
  crate: { label: "Crate", size: [0.6, 0.6, 0.6] as Vec3 },
  car: { label: "Car", size: [1.8, 1.4, 4.4] as Vec3 },
  door: { label: "Door", size: [0.9, 2.1, 0.08] as Vec3 },
  lamp: { label: "Street lamp", size: [0.3, 3.5, 0.3] as Vec3 },
} as const;
export type AssetKey = keyof typeof ASSETS;

const pathSchema = z.object({
  start: vec3.nullable(),
  middle: vec3.nullable(),
  end: vec3.nullable(),
  type: z.enum(["linear", "curve", "waypoint"]),
  speed: z.union([z.literal(100), z.literal(200), z.literal(300)]),
});
export type AssetPath = z.infer<typeof pathSchema>;

export const objectSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  asset: z.enum(Object.keys(ASSETS) as [AssetKey, ...AssetKey[]]),
  position: vec3,
  rotation: vec3,
  pivot: z.enum(["feet", "hips"]),
  basePose: z.string().max(40),
  pose: poseSchema,
  groupId: z.string().max(64).nullable(),
  path: pathSchema.nullable(),
});
export type SceneObject = z.infer<typeof objectSchema>;

export const cameraPoseSchema = z.object({
  position: vec3,
  target: vec3,
  lens: z.number().min(8).max(300),
});
export type CameraPose = z.infer<typeof cameraPoseSchema>;

export const cameraPathSchema = z.object({
  start: cameraPoseSchema.nullable(),
  middle: cameraPoseSchema.nullable(),
  end: cameraPoseSchema.nullable(),
  holdSeconds: z.number().min(0).max(30),
  type: z.enum(["linear", "curve", "waypoint"]),
  speed: z.union([z.literal(100), z.literal(200), z.literal(300)]),
});
export type CameraPath = z.infer<typeof cameraPathSchema>;

export const sceneSchema = z.object({
  parts: z.array(partSchema).max(2000),
  objects: z.array(objectSchema).max(500),
  camera: cameraPoseSchema,
  cameraPath: cameraPathSchema,
  pair: z.tuple([z.string(), z.string()]).nullable(),
});
export type Scene = z.infer<typeof sceneSchema>;

export const DEFAULT_CAMERA: CameraPose = {
  position: [0, 1.6, 6],
  target: [0, 1, 0],
  lens: 35,
};

export function emptyCameraPath(): CameraPath {
  return {
    start: null,
    middle: null,
    end: null,
    holdSeconds: 0,
    type: "linear",
    speed: 100,
  };
}

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function part(
  name: string,
  kind: Part["kind"],
  position: Vec3,
  size: Vec3,
  color: ColorToken,
  rotY = 0,
): Part {
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    name,
    kind,
    position,
    rotation: [0, rotY, 0],
    size,
    color,
  };
}

/** Bundled read-only starting sets. */
export const SAMPLE_LOCATIONS = {
  street: {
    label: "Street corner (sample)",
    parts: [
      part("Road", "floor", [0, -0.05, 0], [24, 0.1, 24], "muted"),
      part("Sidewalk", "floor", [0, 0.05, -4], [24, 0.15, 3], "secondary"),
      part("Shop front", "wall", [-4, 2, -5.6], [8, 4, 0.3], "chart-1"),
      part("Corner building", "wall", [5, 3, -5.6], [6, 6, 0.3], "chart-4"),
      part("Side wall", "wall", [8, 3, -1], [0.3, 6, 9], "chart-4"),
      part("Kiosk", "box", [-2, 1, -3.8], [1.2, 2, 1.2], "chart-2"),
      part("Bench", "box", [2, 0.35, -3.6], [1.8, 0.45, 0.5], "accent"),
    ],
  },
  apartment: {
    label: "Apartment (sample)",
    parts: [
      part("Floor", "floor", [0, -0.05, 0], [8, 0.1, 6], "chart-5"),
      part("Back wall", "wall", [0, 1.4, -3], [8, 2.8, 0.15], "secondary"),
      part("Left wall", "wall", [-4, 1.4, 0], [0.15, 2.8, 6], "secondary"),
      part("Sofa", "box", [-1.5, 0.4, -2.2], [2.2, 0.8, 0.9], "chart-1"),
      part("Coffee table", "box", [-1.5, 0.22, -0.9], [1.2, 0.44, 0.6], "accent"),
      part("Counter", "box", [2.5, 0.45, -2.5], [2.4, 0.9, 0.7], "chart-3"),
      part("Window", "box", [-1.5, 1.6, -2.95], [2, 1.2, 0.05], "primary"),
    ],
  },
} as const;
export type SampleKey = keyof typeof SAMPLE_LOCATIONS;

export function newScene(source: SampleKey | "empty"): Scene {
  const parts: Part[] =
    source === "empty"
      ? [part("Floor", "floor", [0, -0.05, 0], [20, 0.1, 20], "muted")]
      : SAMPLE_LOCATIONS[source].parts.map((p) => ({ ...p }));
  return {
    parts,
    objects: [],
    camera: { ...DEFAULT_CAMERA },
    cameraPath: emptyCameraPath(),
    pair: null,
  };
}

export function parseScene(json: string): Scene {
  return sceneSchema.parse(JSON.parse(json));
}
