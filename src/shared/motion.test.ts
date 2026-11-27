import { describe, expect, it } from "vitest";
import { reverseAngle, verticalFov } from "./camera";
import { assetPathSeconds, assetPositionAt, cameraAt, cameraPathSeconds } from "./motion";
import { emptyCameraPath, type AssetPath } from "./scene";

describe("reverse angle", () => {
  it("mirrors across the pair, keeps the side of the line, height and lens", () => {
    const rev = reverseAngle({ position: [-1, 1.6, 4], target: [-1, 1.5, 0], lens: 50 }, [-1, 0, 0], [1, 0, 0]);
    expect(rev.position[0]).toBeCloseTo(1);
    expect(rev.position[1]).toBeCloseTo(1.6);
    expect(rev.position[2]).toBeCloseTo(4);
    expect(rev.target[0]).toBeCloseTo(1);
    expect(rev.lens).toBe(50);
  });
  it("narrows the view as the focal length grows", () => {
    expect(verticalFov(85)).toBeLessThan(verticalFov(24));
  });
});

describe("motion paths", () => {
  const path: AssetPath = { start: [0, 0, 0], middle: [1, 0, 1], end: [2, 0, 0], type: "linear", speed: 100 };
  it("runs start to end, faster at higher speed", () => {
    expect(assetPositionAt(path, 0)).toEqual([0, 0, 0]);
    expect(assetPositionAt(path, assetPathSeconds(path))).toEqual([2, 0, 0]);
    expect(assetPathSeconds({ ...path, speed: 300 })).toBeCloseTo(1);
  });
  it("curves pass through the middle point", () => {
    const mid = assetPositionAt({ ...path, type: "curve" }, assetPathSeconds(path) / 2)!;
    expect(mid[0]).toBeCloseTo(1);
    expect(mid[2]).toBeCloseTo(1);
  });
  it("waypoints hold at the middle", () => {
    const wp = { ...path, type: "waypoint" as const };
    expect(assetPathSeconds(wp)).toBeCloseTo(3.5);
    expect(assetPositionAt(wp, 1.6)).toEqual([1, 0, 1]);
  });
  it("holds the camera at the middle point", () => {
    const cam = { ...emptyCameraPath(), holdSeconds: 2,
      start: { position: [0, 1, 5] as [number, number, number], target: [0, 1, 0] as [number, number, number], lens: 35 },
      middle: { position: [2, 1, 5] as [number, number, number], target: [0, 1, 0] as [number, number, number], lens: 35 },
      end: { position: [4, 1, 5] as [number, number, number], target: [0, 1, 0] as [number, number, number], lens: 35 } };
    expect(cameraPathSeconds(cam)).toBe(5);
    expect(cameraAt(cam, 2.5)!.position[0]).toBeCloseTo(2);
  });
});
