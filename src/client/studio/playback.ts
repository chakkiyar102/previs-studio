import type { TakeTrack } from "@/shared/motion";
import { sampleAt } from "@/shared/motion";
import { parseScene, type Scene } from "@/shared/scene";
import { tokenCss } from "./colors";
import type { Stage } from "./engine";

export interface PlayableCut {
  id: string;
  kind: "still" | "video";
  durationTenths: number;
  snapshot: string;
  track: string | null;
}

export interface PreparedCut {
  id: string;
  number: number;
  seconds: number;
  scene: Scene;
  track: TakeTrack | null;
}

export function prepare(cut: PlayableCut, number: number): PreparedCut {
  return {
    id: cut.id,
    number,
    seconds: cut.durationTenths / 10,
    scene: parseScene(cut.snapshot),
    track: cut.track ? (JSON.parse(cut.track) as TakeTrack) : null,
  };
}

/** Puts the stage at `seconds` into a cut. Call with `fresh` on the cut's first frame. */
export function poseCut(stage: Stage, cut: PreparedCut, seconds: number, fresh: boolean) {
  if (fresh) stage.setScene(cut.scene);
  if (cut.track) {
    const cam = sampleAt(cut.track.camera, cut.track.fps, seconds);
    if (cam) stage.setCamera(cam);
    for (const [id, samples] of Object.entries(cut.track.objects)) {
      const p = sampleAt(samples, cut.track.fps, seconds);
      if (p) stage.moveObject(id, p);
    }
  } else if (fresh) {
    stage.setCamera(cut.scene.camera);
  }
}

/** "00:00:01:12" at 24 frames a second. */
export function timecode(seconds: number): string {
  const frames = Math.floor(seconds * 24);
  const f = frames % 24;
  const s = Math.floor(frames / 24);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}:${pad(f)}`;
}

/** Draws a label in the frame's top-left corner. */
export function drawLabel(canvas: HTMLCanvasElement, text: string) {
  const ctx = canvas.getContext("2d")!;
  const size = Math.round(canvas.width / 40);
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  const pad = size * 0.5;
  const w = ctx.measureText(text).width + pad * 2;
  ctx.globalAlpha = 0.8;
  ctx.fillStyle = tokenCss("background");
  ctx.fillRect(pad, pad, w, size + pad * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = tokenCss("foreground");
  ctx.textBaseline = "top";
  ctx.fillText(text, pad * 2, pad * 2);
}

export function download(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function cutLabel(n: number) {
  return `Cut ${String(n).padStart(2, "0")}`;
}

/**
 * Plays the cuts in order into one video file, rendered here in the browser.
 * Each frame carries its cut's number.
 */
export async function exportVideo(stage: Stage, cuts: PreparedCut[], onProgress?: (p: number) => void): Promise<Blob> {
  const out = document.createElement("canvas");
  out.width = 1280;
  out.height = 720;
  const ctx = out.getContext("2d")!;
  const stream = out.captureStream(30);
  const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9") ? "video/webm;codecs=vp9" : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType: type });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));
  recorder.start(250);
  const total = cuts.reduce((s, c) => s + c.seconds, 0);
  let elapsed = 0;
  for (const cut of cuts) {
    const start = performance.now();
    let fresh = true;
    for (;;) {
      const t = (performance.now() - start) / 1000;
      if (t >= cut.seconds) break;
      poseCut(stage, cut, t, fresh);
      fresh = false;
      stage.render();
      ctx.drawImage(stage.renderer.domElement, 0, 0, out.width, out.height);
      drawLabel(out, cutLabel(cut.number));
      onProgress?.((elapsed + t) / total);
      await new Promise((r) => requestAnimationFrame(r));
    }
    elapsed += cut.seconds;
  }
  recorder.stop();
  await done;
  return new Blob(chunks, { type: "video/webm" });
}
