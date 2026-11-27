import { useEffect, useMemo, useState } from "react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Label } from "@/client/components/ui/label";
import { Textarea } from "@/client/components/ui/textarea";
import { describeAngle, distance, shotSize, tiltDegrees } from "@/shared/camera";
import { ASSETS, type Scene } from "@/shared/scene";
import { Stage, HIP_HEIGHT } from "./engine";
import { download, drawLabel } from "./playback";

/** Framing facts for one shot, read from its camera and what it sees. */
function framing(stage: Stage, scene: Scene) {
  const cam = scene.camera;
  const subjects = scene.objects
    .map((o) => {
      const feet: [number, number, number] = o.pivot === "hips" ? [o.position[0], o.position[1] - HIP_HEIGHT, o.position[2]] : o.position;
      const h = ASSETS[o.asset].size[1];
      const pts = [0.1, 0.5, 0.9].map((f) => stage.project([feet[0], feet[1] + h * f, feet[2]]));
      const inFrame = pts.some((p) => p && Math.abs(p[0]) <= 1 && Math.abs(p[1]) <= 1);
      return { name: o.name, kind: o.asset === "figure" ? "figure" : "prop", distanceM: round(distance(cam.position, feet)), inFrame };
    })
    .filter((s) => s.inFrame)
    .map(({ inFrame: _f, ...s }) => s);
  const target = distance(cam.position, cam.target);
  const nearest = subjects.filter((s) => s.kind === "figure").sort((a, b) => a.distanceM - b.distanceM)[0];
  const subjectDistance = nearest?.distanceM ?? round(target);
  return {
    lensMm: cam.lens,
    cameraHeightM: round(cam.position[1]),
    distanceM: subjectDistance,
    tiltDegrees: tiltDegrees(cam),
    angle: describeAngle(cam),
    shotSize: shotSize(cam.lens, subjectDistance),
    subjects,
  };
}

function round(n: number) {
  return Math.round(n * 100) / 100;
}

function draftPrompt(f: ReturnType<typeof framing>, place: string) {
  const who = f.subjects.length ? f.subjects.map((s) => s.name).join(", ") : "no figures";
  return `${f.shotSize[0]!.toUpperCase()}${f.shotSize.slice(1)} on a ${f.lensMm} mm lens, camera ${f.cameraHeightM} m above the ground, ${f.angle}, about ${f.distanceM} m from the subject. In frame: ${who}. Setting: ${place}. Keep the framing and positions; describe the action and light here.`;
}

export function ShotSheetDialog({
  scene,
  label,
  fileBase,
  place,
  onClose,
}: {
  scene: Scene;
  /** "Cut 2" or "Current view". */
  label: string;
  fileBase: string;
  place: string;
  onClose: () => void;
}) {
  const [stage, setStage] = useState<Stage | null>(null);
  useEffect(() => {
    // An offscreen view at full frame size, apart from the dialog.
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-99999px;top:0;width:1280px";
    document.body.appendChild(host);
    const s = new Stage(host);
    s.setScene(scene);
    s.setCamera(scene.camera);
    s.render();
    setStage(s);
    return () => {
      s.dispose();
      host.remove();
    };
  }, [scene]);
  const data = useMemo(() => (stage ? framing(stage, scene) : null), [stage, scene]);
  const [prompt, setPrompt] = useState<string | null>(null);
  const text = prompt ?? (data ? draftPrompt(data, place) : "");

  function png() {
    if (!stage) return;
    const canvas = stage.snapshotCanvas(1280);
    drawLabel(canvas, label);
    canvas.toBlob((blob) => blob && download(`${fileBase}.png`, blob), "image/png");
  }
  function sheet() {
    if (!data) return;
    const body = { shot: label, location: place, ...data, camera: scene.camera, prompt: text };
    download(`${fileBase}.json`, new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }));
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="shot-sheet-dialog" className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        {data ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Lens</dt>
            <dd>{data.lensMm} mm</dd>
            <dt className="text-muted-foreground">Camera height</dt>
            <dd>{data.cameraHeightM} m</dd>
            <dt className="text-muted-foreground">Distance</dt>
            <dd>{data.distanceM} m</dd>
            <dt className="text-muted-foreground">Angle</dt>
            <dd>
              {data.angle} ({data.tiltDegrees}°)
            </dd>
            <dt className="text-muted-foreground">Shot size</dt>
            <dd>{data.shotSize}</dd>
            <dt className="text-muted-foreground">In frame</dt>
            <dd>{data.subjects.map((s) => s.name).join(", ") || "Nothing"}</dd>
          </dl>
        ) : null}
        <div className="space-y-2">
          <Label htmlFor="prompt-hint">Prompt hint</Label>
          <Textarea id="prompt-hint" data-testid="prompt-hint" rows={5} value={text} onChange={(e) => setPrompt(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button data-testid="download-png" onClick={png} disabled={!stage}>
            Image (PNG)
          </Button>
          <Button variant="outline" data-testid="download-sheet" onClick={sheet} disabled={!data}>
            Framing sheet (JSON)
          </Button>
          <Button
            variant="outline"
            data-testid="download-prompt"
            onClick={() => download(`${fileBase}-prompt.txt`, new Blob([text], { type: "text/plain" }))}
          >
            Prompt (TXT)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
