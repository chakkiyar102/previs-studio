import { Color } from "three";
import type { ColorToken } from "@/shared/scene";

const cache = new Map<string, Color>();

/** A theme token (`--chart-1`) as a three.js colour, through the browser's own parser. */
export function tokenColor(token: ColorToken | "background" | "border" | "card" | "muted-foreground"): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim();
  const hit = cache.get(value);
  if (hit) return hit.clone();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = value || "gray";
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  const color = new Color().setRGB(r! / 255, g! / 255, b! / 255, "srgb");
  cache.set(value, color);
  return color.clone();
}

export function tokenCss(token: string): string {
  const c = tokenColor(token as ColorToken);
  return `#${c.getHexString()}`;
}

export const COLOR_LABELS: Record<ColorToken, string> = {
  muted: "Muted",
  secondary: "Secondary",
  accent: "Accent",
  primary: "Primary",
  "chart-1": "Chart 1",
  "chart-2": "Chart 2",
  "chart-3": "Chart 3",
  "chart-4": "Chart 4",
  "chart-5": "Chart 5",
  foreground: "Foreground",
};
