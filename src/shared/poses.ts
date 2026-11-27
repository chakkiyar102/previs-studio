import type { Pose } from "./scene";

/** The standard base poses. Joint angles in degrees (x, y, z). */
export const BASE_POSES: Record<string, { label: string; pose: Pose }> = {
  standing: { label: "Standing", pose: {} },
  walking: {
    label: "Walking",
    pose: {
      leftArm: [25, 0, 0],
      rightArm: [-25, 0, 0],
      leftLeg: [-25, 0, 0],
      rightLeg: [20, 0, 0],
      rightKnee: [25, 0, 0],
    },
  },
  sitting: {
    label: "Sitting",
    pose: {
      leftLeg: [-90, 0, 0],
      rightLeg: [-90, 0, 0],
      leftKnee: [90, 0, 0],
      rightKnee: [90, 0, 0],
      leftArm: [-20, 0, 0],
      rightArm: [-20, 0, 0],
      leftElbow: [-40, 0, 0],
      rightElbow: [-40, 0, 0],
    },
  },
  pointing: {
    label: "Pointing",
    pose: { rightArm: [-90, 0, 0], head: [0, 0, 0] },
  },
  armsCrossed: {
    label: "Arms crossed",
    pose: {
      leftArm: [-40, 0, -20],
      rightArm: [-40, 0, 20],
      leftElbow: [-100, 0, 0],
      rightElbow: [-100, 0, 0],
    },
  },
  kneeling: {
    label: "Kneeling",
    pose: {
      leftLeg: [-90, 0, 0],
      leftKnee: [90, 0, 0],
      rightLeg: [0, 0, 0],
      rightKnee: [90, 0, 0],
    },
  },
  handsUp: {
    label: "Hands up",
    pose: {
      leftArm: [0, 0, 160],
      rightArm: [0, 0, -160],
      leftElbow: [0, 0, 0],
      rightElbow: [0, 0, 0],
    },
  },
};

export const JOINT_LABELS = {
  head: "Head",
  torso: "Torso",
  leftArm: "Left arm",
  rightArm: "Right arm",
  leftElbow: "Left elbow",
  rightElbow: "Right elbow",
  leftLeg: "Left leg",
  rightLeg: "Right leg",
  leftKnee: "Left knee",
  rightKnee: "Right knee",
} as const;
