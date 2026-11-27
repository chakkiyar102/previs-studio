import { Link, useBlocker } from "@tanstack/react-router";
import { Camera, Clapperboard, FileImage, Redo2, Save, Sparkles, Undo2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { NameDialog } from "@/client/components/NameDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button, buttonVariants } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/client/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { reverseAngle } from "@/shared/camera";
import { assetPathSeconds, assetPositionAt, cameraAt, cameraPathSeconds, type TakeTrack } from "@/shared/motion";
import { BASE_POSES } from "@/shared/poses";
import { ASSETS, newId, type AssetKey, type Part, type Scene, type SceneObject, type Vec3 } from "@/shared/scene";
import { createLibraryItem, getLibrary } from "@/serverFunctions/projects";
import { createStill, createTake, deleteTake, getCuts, getTakes, reviseCut, saveScene, takeToCut } from "@/serverFunctions/studio";
import { HIP_HEIGHT, Stage, type Pick } from "./engine";
import { NumField } from "./NumField";
import { ObjectInspector, ObjectList, PartInspector, PartList, Section } from "./panels";
import { ShotSheetDialog } from "./ShotSheetDialog";
import { useSceneHistory } from "./useStudio";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";

type Library = Awaited<ReturnType<typeof getLibrary>>;
type Take = Awaited<ReturnType<typeof getTakes>>[number];

export interface StudioProps {
  location: { id: string; name: string; projectId: string; projectName: string; version: number; cutCount: number; proposals: { id: string; name: string }[] };
  scene: Scene;
  editingCut: { id: string; number: number } | null;
  library: Library;
  takes: Take[];
}

const LENSES = [18, 24, 35, 50, 85, 135];
const r2 = (n: number) => Math.round(n * 100) / 100;

export function Studio(props: StudioProps) {
  const { location } = props;
  const { scene, current, commit, replace, undo, redo, canUndo, canRedo } = useSceneHistory(props.scene);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(props.scene));
  const [version, setVersion] = useState(location.version);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "failed">("idle");
  const dirty = JSON.stringify(scene) !== savedJson;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [cutCount, setCutCount] = useState(location.cutCount);
  const [library, setLibrary] = useState(props.library);
  const [takes, setTakes] = useState(props.takes);
  const [tab, setTab] = useState("set");
  const [naming, setNaming] = useState<null | "pose" | "part">(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [motionStatus, setMotionStatus] = useState("Ready");
  const [deletingTake, setDeletingTake] = useState<Take | null>(null);
  const [replacing, setReplacing] = useState<Take | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const playing = useRef(false);

  // ----- The 3D view -----
  const onCamera = useCallback((pose: Scene["camera"]) => replace((s) => ({ ...s, camera: pose })), [replace]);
  const onPick = useCallback((pick: Pick) => setSelectedId(pick?.id ?? null), []);
  useEffect(() => {
    const stage = new Stage(hostRef.current!, { interactive: true, onCamera, onPick });
    stageRef.current = stage;
    stage.setCamera(current.current.camera);
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, [onCamera, onPick, current]);
  const highlight = useMemo(() => [...checked], [checked]);
  useEffect(() => {
    if (playing.current) return;
    stageRef.current?.setScene(scene, { selected: [selectedId ?? "", ...highlight] });
  }, [scene.parts, scene.objects, selectedId, highlight]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || playing.current) return;
    const now = stage.getCamera();
    if (JSON.stringify(now) !== JSON.stringify(scene.camera)) stage.setCamera(scene.camera);
  }, [scene.camera]);

  // ----- Saving -----
  async function save() {
    setSaveState("saving");
    const snapshot = current.current;
    try {
      const result = await saveScene({ data: { id: location.id, version, scene: snapshot } });
      if (!result) throw new Error("This location changed elsewhere. Reload to get the latest.");
      setVersion(result.version);
      setSavedJson(JSON.stringify(snapshot));
      setSaveState("idle");
    } catch (cause) {
      setSaveState("failed");
      toast.error(cause instanceof Error ? cause.message : "Couldn't save.");
    }
  }
  const blocker = useBlocker({ shouldBlockFn: () => dirty, withResolver: true, enableBeforeUnload: () => dirty });
  const stateLabel = saveState === "saving" ? "Saving…" : saveState === "failed" ? "Save failed" : dirty ? "Unsaved changes" : "Saved";

  // ----- Edits -----
  const selectedPart = scene.parts.find((p) => p.id === selectedId) ?? null;
  const selectedObj = scene.objects.find((o) => o.id === selectedId) ?? null;

  function addPart(kind: Part["kind"]) {
    const t = scene.camera.target;
    const part: Part = {
      id: newId("part"),
      name: kind === "wall" ? "Wall" : kind === "floor" ? "Floor" : "Box",
      kind,
      position: kind === "wall" ? [r2(t[0]), 1.5, r2(t[2])] : kind === "floor" ? [r2(t[0]), 0, r2(t[2])] : [r2(t[0]), 0.5, r2(t[2])],
      rotation: [0, 0, 0],
      size: kind === "wall" ? [4, 3, 0.2] : kind === "floor" ? [4, 0.1, 4] : [1, 1, 1],
      color: kind === "wall" ? "secondary" : kind === "floor" ? "muted" : "accent",
    };
    commit((s) => ({ ...s, parts: [...s.parts, part] }));
    setSelectedId(part.id);
  }
  function updatePart(p: Part) {
    commit((s) => ({ ...s, parts: s.parts.map((x) => (x.id === p.id ? p : x)) }));
  }
  function addAsset(asset: AssetKey) {
    const count = scene.objects.filter((o) => o.asset === asset).length;
    const obj: SceneObject = {
      id: newId("obj"),
      name: count ? `${ASSETS[asset].label} ${count + 1}` : ASSETS[asset].label,
      asset,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      pivot: "feet",
      basePose: asset === "figure" ? "standing" : "",
      pose: {},
      groupId: null,
      path: null,
    };
    commit((s) => ({ ...s, objects: [...s.objects, obj] }));
    setSelectedId(obj.id);
  }
  function updateObject(o: SceneObject) {
    commit((s) => {
      const before = s.objects.find((x) => x.id === o.id);
      const delta = before ? o.position.map((v, i) => v - before.position[i]!) : [0, 0, 0];
      const moved = delta.some((d) => d !== 0);
      return {
        ...s,
        objects: s.objects.map((x) => {
          if (x.id === o.id) return o;
          // Grouped objects move together.
          if (moved && o.groupId && x.groupId === o.groupId) return { ...x, position: x.position.map((v, i) => r2(v + delta[i]!)) as Vec3 };
          return x;
        }),
      };
    });
  }
  function setPivot(o: SceneObject, pivot: "feet" | "hips") {
    if (o.pivot === pivot) return;
    const dy = pivot === "hips" ? HIP_HEIGHT : -HIP_HEIGHT;
    commit((s) => ({ ...s, objects: s.objects.map((x) => (x.id === o.id ? { ...x, pivot, position: [x.position[0], r2(x.position[1] + dy), x.position[2]] } : x)) }));
  }
  function setPose(o: SceneObject, base: string) {
    updateObject({ ...o, basePose: base, pose: structuredClone(BASE_POSES[base]?.pose ?? {}) });
  }
  function deleteSelected() {
    if (!selectedId) return;
    commit((s) => ({ ...s, parts: s.parts.filter((p) => p.id !== selectedId), objects: s.objects.filter((o) => o.id !== selectedId) }));
    setSelectedId(null);
  }
  function groupChecked() {
    const ids = scene.objects.filter((o) => checked.has(o.id)).map((o) => o.id);
    if (ids.length < 2) return toast.error("Tick two or more figures or props to group.");
    const gid = newId("grp");
    commit((s) => ({ ...s, objects: s.objects.map((o) => (ids.includes(o.id) ? { ...o, groupId: gid } : o)) }));
    setChecked(new Set());
  }
  function ungroupSelected() {
    const o = selectedObj;
    if (!o?.groupId) return;
    commit((s) => ({ ...s, objects: s.objects.map((x) => (x.groupId === o.groupId ? { ...x, groupId: null } : x)) }));
  }
  function check(id: string, on: boolean) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  // ----- Library -----
  async function saveToLibrary(name: string) {
    if (naming === "pose") {
      if (!selectedObj || selectedObj.asset !== "figure") throw new Error("Select a figure first.");
      await createLibraryItem({ data: { kind: "pose", name, data: { basePose: selectedObj.basePose, pose: selectedObj.pose } } });
    } else {
      const parts = scene.parts.filter((p) => checked.has(p.id));
      const objects = scene.objects.filter((o) => checked.has(o.id));
      if (parts.length + objects.length === 0) throw new Error("Tick the blocks or props to save.");
      const all = [...parts.map((p) => p.position), ...objects.map((o) => o.position)];
      const c = [0, 2].map((i) => all.reduce((s, p) => s + p[i]!, 0) / all.length);
      const rel = (p: Vec3): Vec3 => [r2(p[0] - c[0]!), p[1], r2(p[2] - c[1]!)];
      await createLibraryItem({
        data: {
          kind: "part",
          name,
          data: { parts: parts.map((p) => ({ ...p, position: rel(p.position) })), objects: objects.map((o) => ({ ...o, position: rel(o.position), path: null })) },
        },
      });
    }
    setLibrary(await getLibrary());
  }
  function place(item: Library[number]) {
    if (item.kind === "pose") {
      const data = JSON.parse(item.data) as { basePose: string; pose: SceneObject["pose"] };
      if (!selectedObj || selectedObj.asset !== "figure") return toast.error("Select a figure first.");
      updateObject({ ...selectedObj, basePose: data.basePose, pose: structuredClone(data.pose) });
      return;
    }
    const data = JSON.parse(item.data) as { parts: Part[]; objects: SceneObject[] };
    const t = scene.camera.target;
    const at = (p: Vec3): Vec3 => [r2(p[0] + t[0]), p[1], r2(p[2] + t[2])];
    const gid = data.objects.length > 1 ? newId("grp") : null;
    commit((s) => ({
      ...s,
      parts: [...s.parts, ...data.parts.map((p) => ({ ...p, id: newId("part"), position: at(p.position) }))],
      objects: [...s.objects, ...data.objects.map((o) => ({ ...o, id: newId("obj"), position: at(o.position), groupId: gid }))],
    }));
  }

  // ----- Camera -----
  const cam = scene.camera;
  const setLens = (lens: number) => replace((s) => ({ ...s, camera: { ...s.camera, lens } }));
  const figures = scene.objects.filter((o) => o.asset === "figure");
  const [pairA, pairB] = scene.pair ?? [null, null];
  function setPair(i: 0 | 1, id: string) {
    const next: [string, string] = [scene.pair?.[0] ?? "", scene.pair?.[1] ?? ""];
    next[i] = id;
    commit((s) => ({ ...s, pair: next }));
  }
  function rev() {
    const a = scene.objects.find((o) => o.id === pairA);
    const b = scene.objects.find((o) => o.id === pairB);
    if (!a || !b || a.id === b.id) return toast.error("Choose two different figures.");
    const next = reverseAngle(scene.camera, a.position, b.position);
    replace((s) => ({ ...s, camera: next }));
  }
  const thumb = () => stageRef.current?.capture(320) ?? "";
  async function saveShot() {
    try {
      const res = await createStill({ data: { locationId: location.id, scene: current.current, thumbnail: thumb() } });
      if (!res) throw new Error("Couldn't save the shot.");
      setCutCount((n) => n + 1);
      toast.success(`Cut ${res.number} saved`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't save the shot.");
    }
  }
  async function saveToCut() {
    if (!props.editingCut) return;
    try {
      const res = await reviseCut({ data: { id: props.editingCut.id, scene: current.current, thumbnail: thumb() } });
      if (!res) throw new Error("That cut is gone.");
      setSavedJson(JSON.stringify(current.current));
      toast.success(`Cut ${res.number} updated`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't update the cut.");
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable || t.getAttribute("role") === "combobox")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey) void saveShot();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // ----- Motion -----
  const camPath = scene.cameraPath;
  function setCamPoint(key: "start" | "middle" | "end" | null) {
    commit((s) => ({
      ...s,
      cameraPath: key ? { ...s.cameraPath, [key]: s.camera } : { ...s.cameraPath, start: null, middle: null, end: null },
    }));
  }
  function setAssetPath(o: SceneObject, change: Partial<NonNullable<SceneObject["path"]>> | null) {
    const base = o.path ?? { start: null, middle: null, end: null, type: "linear" as const, speed: 100 as const };
    updateObject({ ...o, path: change ? { ...base, ...change } : null });
  }

  async function run(mode: "all" | "actors" | "rehearse" | "rec") {
    const stage = stageRef.current;
    if (!stage || playing.current) return;
    const s = current.current;
    const movers = s.objects.filter((o) => o.path?.start && o.path?.end);
    const camSeconds = mode === "actors" ? 0 : cameraPathSeconds(s.cameraPath);
    let seconds = Math.max(camSeconds, ...movers.map((o) => assetPathSeconds(o.path!)), 0);
    if (seconds === 0) {
      if (mode === "all" || mode === "actors") return void toast.error("Set a Start and End first.");
      seconds = 5;
    }
    playing.current = true;
    setMotionStatus(mode === "rec" ? "Recording" : mode === "rehearse" ? "Rehearsing" : "Previewing");
    const followCamera = camSeconds > 0;
    stage.cameraLocked = followCamera;
    const fps = 10;
    const track: TakeTrack = { fps, camera: [], objects: Object.fromEntries(movers.map((o) => [o.id, [] as Vec3[]])) };
    let thumbnail = "";
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const step = () => {
        const t = Math.min(seconds, (performance.now() - start) / 1000);
        for (const o of movers) {
          const p = assetPositionAt(o.path!, t) ?? o.path!.end!;
          stage.moveObject(o.id, p);
        }
        if (followCamera) {
          const c = cameraAt(s.cameraPath, t);
          if (c) stage.setCamera(c);
        }
        while (mode === "rec" && track.camera.length <= Math.floor(t * fps)) {
          track.camera.push(stage.getCamera());
          for (const o of movers) {
            const p = assetPositionAt(o.path!, track.camera.length / fps - 1 / fps) ?? o.path!.end!;
            track.objects[o.id]!.push(p.map(r2) as Vec3);
          }
          if (!thumbnail) thumbnail = stage.capture(320);
        }
        if (t >= seconds) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    playing.current = false;
    stage.cameraLocked = false;
    stage.setScene(current.current, { selected: [selectedId ?? ""] });
    stage.setCamera(current.current.camera);
    if (mode === "rec") {
      try {
        const take = await createTake({
          data: { locationId: location.id, durationMs: Math.round(seconds * 1000), scene: s, track, thumbnail },
        });
        if (!take) throw new Error("Couldn't keep the take.");
        setTakes(await getTakes({ data: { id: location.id } }));
        toast.success(`Take ${take.number} recorded`);
      } catch (cause) {
        toast.error(cause instanceof Error ? cause.message : "Couldn't keep the take.");
      }
    }
    setMotionStatus("Ready");
  }

  async function review(take: Take) {
    const stage = stageRef.current;
    if (!stage || playing.current) return;
    const snap = JSON.parse(take.snapshot) as Scene;
    const track = JSON.parse(take.track) as TakeTrack;
    playing.current = true;
    stage.cameraLocked = true;
    setMotionStatus(`Playing take ${take.number}`);
    stage.setScene(snap);
    const seconds = take.durationMs / 1000;
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const step = () => {
        const t = (performance.now() - start) / 1000;
        const i = Math.min(track.camera.length - 1, Math.floor(t * track.fps));
        if (track.camera[i]) stage.setCamera(track.camera[i]!);
        for (const [id, samples] of Object.entries(track.objects)) if (samples[i]) stage.moveObject(id, samples[i]!);
        if (t >= seconds) return resolve();
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    playing.current = false;
    stage.cameraLocked = false;
    stage.setScene(current.current, { selected: [selectedId ?? ""] });
    stage.setCamera(current.current.camera);
    setMotionStatus("Ready");
  }

  async function addTake(take: Take, replaceCutId?: string) {
    try {
      const res = await takeToCut({ data: { takeId: take.id, replaceCutId } });
      if (!res) throw new Error("Couldn't add the take.");
      if (!replaceCutId) setCutCount((n) => n + 1);
      toast.success(replaceCutId ? `Cut ${res.number} replaced` : `Cut ${res.number} saved`);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't add the take.");
    }
  }

  const camReadout = useMemo(() => {
    const [x, y, z] = cam.position;
    const d = Math.hypot(cam.target[0] - x, cam.target[1] - y, cam.target[2] - z);
    const pan = Math.round((Math.atan2(cam.target[0] - x, cam.target[2] - z) * 180) / Math.PI);
    return `h ${y.toFixed(2)} m · ${d.toFixed(2)} m to target · pan ${pan}° · x ${x.toFixed(2)} z ${z.toFixed(2)}`;
  }, [cam]);

  const libraryPanel = (kinds: ("part" | "pose")[]) => {
    const items = library.filter((i) => kinds.includes(i.kind));
    return (
      <Section title="My library">
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Saved parts and poses appear here.</p>
        ) : (
          <ul className="max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {items.map((item) => (
              <li key={item.id} data-testid="library-item" className="flex items-center gap-2 px-2 py-1 text-sm">
                <span className="min-w-0 flex-1 truncate">{item.name}</span>
                <span className="text-xs text-muted-foreground">{item.kind === "pose" ? "Pose" : "Part"}</span>
                <Button size="xs" variant="outline" data-testid="library-place" onClick={() => place(item)}>
                  {item.kind === "pose" ? "Apply" : "Place"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>
    );
  };

  const objectSection = (
    <Section
      title="Figures and props"
      actions={
        <div className="flex gap-1">
          <Button size="xs" variant="outline" data-testid="group-selected" onClick={groupChecked}>
            Group
          </Button>
          {selectedObj?.groupId ? (
            <Button size="xs" variant="ghost" onClick={ungroupSelected}>
              Ungroup
            </Button>
          ) : null}
        </div>
      }
    >
      <ObjectList objects={scene.objects} selectedId={selectedId} checked={checked} onSelect={setSelectedId} onCheck={check} />
    </Section>
  );

  return (
    <AppShell wide nav={<AppNav />}>
      <PageHeader
        title={location.name}
        backLink={
          <Link to="/projects/$projectId" params={{ projectId: location.projectId }} className="text-sm text-muted-foreground hover:text-foreground">
            {location.projectName}
          </Link>
        }
        description={
          <span data-testid="save-state" className={saveState === "failed" ? "text-destructive" : dirty ? "text-warning-foreground" : undefined}>
            {stateLabel}
          </span>
        }
        actions={
          <>
            <Button variant="ghost" size="icon-sm" aria-label="Undo" data-testid="undo" disabled={!canUndo} onClick={undo}>
              <Undo2 />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label="Redo" data-testid="redo" disabled={!canRedo} onClick={redo}>
              <Redo2 />
            </Button>
            <Button variant="outline" size="sm" data-testid="save-scene" onClick={save} pending={saveState === "saving"}>
              <Save /> Save
            </Button>
            <Button variant="outline" size="sm" data-testid="shot-sheet" onClick={() => setSheetOpen(true)}>
              <FileImage /> Shot sheet
            </Button>
            <Button size="sm" data-testid="save-shot" onClick={saveShot} title="Save Shot (C)">
              <Camera /> Save Shot
            </Button>
            <Button size="sm" variant="outline" data-testid="cuts-link" nativeButton={false} render={<Link to="/locations/$locationId/cuts" params={{ locationId: location.id }} />}>
              <Clapperboard /> Cut List ({cutCount})
            </Button>
          </>
        }
      />
      {props.editingCut ? (
        <Alert data-testid="editing-cut">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>Editing Cut {props.editingCut.number}</span>
            <Button size="sm" data-testid="save-to-cut" onClick={saveToCut}>
              Save to Cut {props.editingCut.number}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {location.proposals.length > 0 ? (
        <Alert data-testid="proposal-banner">
          <Sparkles />
          <AlertDescription className="space-y-1">
            {location.proposals.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2">
                <span>Proposed: {p.name}</span>
                <Link to="/proposals/$proposalId" params={{ proposalId: p.id }} className={buttonVariants({ size: "xs", variant: "outline" })}>
                  Review
                </Link>
              </div>
            ))}
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-2">
          <div ref={hostRef} data-testid="viewport" className="overflow-hidden rounded-lg border border-border bg-card" />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              <span data-testid="lens-readout" className="font-medium text-foreground">
                {Math.round(cam.lens)} mm
              </span>{" "}
              · <span data-testid="camera-readout">{camReadout}</span>
            </span>
            <span data-testid="motion-status" className={motionStatus === "Ready" ? undefined : "font-medium text-destructive"}>
              {motionStatus}
            </span>
          </div>
        </div>
        <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="min-w-0">
          <TabsList className="w-full">
            <TabsTrigger value="set">Set</TabsTrigger>
            <TabsTrigger value="stage">Stage</TabsTrigger>
            <TabsTrigger value="camera">Camera</TabsTrigger>
            <TabsTrigger value="motion">Motion</TabsTrigger>
            <TabsTrigger value="takes">Takes</TabsTrigger>
          </TabsList>
          <TabsContent value="set" className="space-y-4 pt-2">
            <Section
              title="Blocks"
              actions={
                <div className="flex gap-1">
                  <Button size="xs" variant="outline" data-testid="add-part-box" onClick={() => addPart("box")}>
                    Box
                  </Button>
                  <Button size="xs" variant="outline" data-testid="add-part-wall" onClick={() => addPart("wall")}>
                    Wall
                  </Button>
                  <Button size="xs" variant="outline" data-testid="add-part-floor" onClick={() => addPart("floor")}>
                    Floor
                  </Button>
                </div>
              }
            >
              <PartList
                parts={scene.parts}
                selectedId={selectedId}
                checked={checked}
                onSelect={setSelectedId}
                onCheck={check}
                onDelete={(id) => commit((s) => ({ ...s, parts: s.parts.filter((p) => p.id !== id) }))}
              />
              <Button size="xs" variant="outline" data-testid="save-part" onClick={() => setNaming("part")}>
                Save ticked as My Part
              </Button>
            </Section>
            {selectedPart ? <PartInspector part={selectedPart} onChange={updatePart} /> : null}
            {libraryPanel(["part"])}
          </TabsContent>
          <TabsContent value="stage" className="space-y-4 pt-2">
            <Section title="Add">
              <div className="flex flex-wrap gap-1">
                {(Object.keys(ASSETS) as AssetKey[]).map((a) => (
                  <Button key={a} size="xs" variant="outline" data-testid={`add-asset-${a}`} onClick={() => addAsset(a)}>
                    {ASSETS[a].label}
                  </Button>
                ))}
              </div>
            </Section>
            {objectSection}
            {selectedObj ? (
              <ObjectInspector
                obj={selectedObj}
                onChange={updateObject}
                onPivot={(p) => setPivot(selectedObj, p)}
                onPose={(b) => setPose(selectedObj, b)}
                actions={
                  <div className="flex flex-wrap gap-1">
                    {selectedObj.asset === "figure" ? (
                      <Button size="xs" variant="outline" data-testid="save-pose" onClick={() => setNaming("pose")}>
                        Save as My Pose
                      </Button>
                    ) : null}
                    <Button size="xs" variant="outline" onClick={() => setNaming("part")} disabled={checked.size === 0}>
                      Save ticked as My Part
                    </Button>
                    <Button size="xs" variant="destructive" data-testid="delete-selected" onClick={deleteSelected}>
                      Remove from scene
                    </Button>
                  </div>
                }
              />
            ) : null}
            {libraryPanel(["pose", "part"])}
          </TabsContent>
          <TabsContent value="camera" className="space-y-4 pt-2">
            <Section title="Lens">
              <div className="flex flex-wrap gap-1">
                {LENSES.map((l) => (
                  <Button key={l} size="xs" variant={Math.round(cam.lens) === l ? "secondary" : "outline"} data-testid={`lens-${l}`} onClick={() => setLens(l)}>
                    {l}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <NumField label="Focal length" testId="lens-custom" value={Math.round(cam.lens)} min={8} max={300} step={1} onCommit={setLens} />
                <span className="text-sm text-muted-foreground">mm</span>
              </div>
            </Section>
            <Section title="Framing">
              <Button
                size="xs"
                variant="outline"
                data-testid="frame-figures"
                disabled={scene.objects.length === 0}
                onClick={() => stageRef.current?.frame3(scene.objects.flatMap((o) => [o.position, [o.position[0], o.position[1] + ASSETS[o.asset].size[1], o.position[2]] as Vec3]))}
              >
                Frame everyone
              </Button>
            </Section>
            <Section title="Camera height">
              <div className="flex items-center gap-2">
                <NumField label="Camera height" testId="camera-height" value={r2(cam.position[1])} min={0.05} max={100} onCommit={(y) => stageRef.current?.setHeight(y)} />
                <span className="text-sm text-muted-foreground">m</span>
              </div>
            </Section>
            <Section title="Reverse angle">
              <div className="grid grid-cols-2 gap-2">
                {([0, 1] as const).map((i) => (
                  <Select key={i} value={(i === 0 ? pairA : pairB) || null} onValueChange={(v) => v && setPair(i, v)} items={figures.map((f) => ({ value: f.id, label: f.name }))}>
                    <SelectTrigger data-testid={i === 0 ? "rev-a" : "rev-b"} size="sm" className="w-full">
                      <SelectValue placeholder={i === 0 ? "First figure" : "Second figure"} />
                    </SelectTrigger>
                    <SelectContent>
                      {figures.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ))}
              </div>
              <Button size="sm" variant="outline" data-testid="rev" onClick={rev} disabled={!pairA || !pairB}>
                REV
              </Button>
            </Section>
          </TabsContent>
          <TabsContent value="motion" className="space-y-4 pt-2">
            <Section title="Camera path">
              <div className="flex flex-wrap gap-1">
                <Button size="xs" variant="outline" data-testid="cam-start" onClick={() => setCamPoint("start")}>
                  Start
                </Button>
                <Button size="xs" variant="outline" data-testid="cam-middle" onClick={() => setCamPoint("middle")}>
                  Middle
                </Button>
                <Button size="xs" variant="outline" data-testid="cam-end" onClick={() => setCamPoint("end")}>
                  End
                </Button>
                <Button size="xs" variant="ghost" onClick={() => setCamPoint(null)}>
                  Clear
                </Button>
              </div>
              <p data-testid="cam-points" className="text-sm text-muted-foreground">
                {pointsLabel(camPath)}
              </p>
              {camPath.middle ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm">Hold at middle</span>
                  <NumField label="Hold" testId="cam-hold" value={camPath.holdSeconds} min={0} max={30} onCommit={(h) => commit((s) => ({ ...s, cameraPath: { ...s.cameraPath, holdSeconds: h } }))} />
                  <span className="text-sm text-muted-foreground">s</span>
                </div>
              ) : null}
            </Section>
            {objectSection}
            {selectedObj ? (
              <div className="space-y-3 rounded-lg border border-border p-3">
                <p className="text-sm font-medium">{selectedObj.name}</p>
                <div className="grid grid-cols-3 gap-1">
                  {(["x", "y", "z"] as const).map((axis, i) => (
                    <NumField
                      key={axis}
                      label={`Position ${axis}`}
                      testId={`field-pos-${axis}`}
                      value={selectedObj.position[i]!}
                      onCommit={(n) => {
                        const p = [...selectedObj.position] as Vec3;
                        p[i] = n;
                        updateObject({ ...selectedObj, position: p });
                      }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  {(["start", "middle", "end"] as const).map((k) => (
                    <Button key={k} size="xs" variant="outline" data-testid={`asset-${k}`} onClick={() => setAssetPath(selectedObj, { [k]: selectedObj.position })}>
                      {k[0]!.toUpperCase() + k.slice(1)}
                    </Button>
                  ))}
                  <Button size="xs" variant="ghost" onClick={() => setAssetPath(selectedObj, null)}>
                    Clear
                  </Button>
                </div>
                <p data-testid="asset-points" className="text-sm text-muted-foreground">
                  {selectedObj.path ? pointsLabel(selectedObj.path) : "No path"}
                </p>
                <div className="flex flex-wrap gap-1">
                  {(["linear", "curve", "waypoint"] as const).map((t) => (
                    <Button key={t} size="xs" variant={selectedObj.path?.type === t ? "secondary" : "ghost"} aria-pressed={selectedObj.path?.type === t} data-testid={`path-${t}`} onClick={() => setAssetPath(selectedObj, { type: t })}>
                      {t[0]!.toUpperCase() + t.slice(1)}
                    </Button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1">
                  {([100, 200, 300] as const).map((sp) => (
                    <Button key={sp} size="xs" variant={selectedObj.path?.speed === sp ? "secondary" : "ghost"} aria-pressed={selectedObj.path?.speed === sp} data-testid={`speed-${sp}`} onClick={() => setAssetPath(selectedObj, { speed: sp })}>
                      {sp}%
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
            <Section title="Run">
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="outline" data-testid="preview-all" onClick={() => run("all")} disabled={motionStatus !== "Ready"}>
                  Preview
                </Button>
                <Button size="sm" variant="outline" data-testid="preview-actors" onClick={() => run("actors")} disabled={motionStatus !== "Ready"}>
                  Actors only
                </Button>
                <Button size="sm" variant="outline" data-testid="rehearse" onClick={() => run("rehearse")} disabled={motionStatus !== "Ready"}>
                  Rehearse
                </Button>
                <Button size="sm" variant="destructive" data-testid="rec" onClick={() => run("rec")} disabled={motionStatus !== "Ready"}>
                  REC
                </Button>
              </div>
            </Section>
          </TabsContent>
          <TabsContent value="takes" className="space-y-2 pt-2">
            {takes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No takes yet. Record one from Motion.</p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {takes.map((t) => (
                  <li key={t.id} data-testid="take-row" className="space-y-2 p-2 text-sm">
                    <div className="flex items-center gap-2">
                      {t.thumbnail ? <img src={t.thumbnail} alt="" className="h-9 rounded border border-border" /> : null}
                      <span className="flex-1 font-medium">Take {t.number}</span>
                      <span className="text-muted-foreground">
                        {(t.durationMs / 1000).toFixed(1)} s · {t.lensMm} mm
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <Button size="xs" variant="outline" data-testid="take-review" onClick={() => review(t)} disabled={motionStatus !== "Ready"}>
                        Play
                      </Button>
                      <Button size="xs" variant="outline" data-testid="take-add" onClick={() => addTake(t)}>
                        Add to Cut List
                      </Button>
                      <Button size="xs" variant="outline" data-testid="take-replace" onClick={() => setReplacing(t)}>
                        Replace a cut
                      </Button>
                      <Button size="xs" variant="ghost" data-testid="take-delete" onClick={() => setDeletingTake(t)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </div>
      {naming ? (
        <NameDialog title={naming === "pose" ? "Save as My Pose" : "Save as My Part"} submitLabel="Save" testIdPrefix="library" onClose={() => setNaming(null)} onSubmit={saveToLibrary} />
      ) : null}
      {sheetOpen ? <ShotSheetDialog scene={current.current} label="Current view" fileBase="view" place={location.name} onClose={() => setSheetOpen(false)} /> : null}
      {deletingTake ? (
        <ConfirmDialog
          title={`Delete Take ${deletingTake.number}?`}
          confirmLabel="Delete"
          destructive
          onClose={() => setDeletingTake(null)}
          onConfirm={async () => {
            await deleteTake({ data: { id: deletingTake.id } });
            setDeletingTake(null);
            setTakes(await getTakes({ data: { id: location.id } }));
          }}
        />
      ) : null}
      {replacing ? <ReplaceDialog locationId={location.id} take={replacing} onClose={() => setReplacing(null)} onReplace={(cutId) => addTake(replacing, cutId)} /> : null}
      <Dialog open={blocker.status === "blocked"} onOpenChange={(open) => !open && blocker.reset?.()}>
        <DialogContent data-testid="leave-dialog" showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Leave without saving?</DialogTitle>
            <DialogDescription>Changes since the last save are lost.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => blocker.reset?.()}>
              Stay
            </Button>
            <Button variant="destructive" onClick={() => blocker.proceed?.()}>
              Leave
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}

function pointsLabel(p: { start: unknown; middle: unknown; end: unknown }) {
  const set = [p.start && "Start", p.middle && "Middle", p.end && "End"].filter(Boolean);
  return set.length ? `Set: ${set.join(" · ")}` : "No points set";
}

function ReplaceDialog({ locationId, take, onClose, onReplace }: { locationId: string; take: Take; onClose: () => void; onReplace: (cutId: string) => Promise<void> }) {
  const [cuts, setCuts] = useState<{ id: string; label: string }[] | null>(null);
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    void getCuts({ data: { id: locationId } }).then((r) => setCuts(r.cuts.map((c, i) => ({ id: c.id, label: `Cut ${i + 1}` }))));
  }, [locationId]);
  const items = (cuts ?? []).map((c) => ({ value: c.id, label: c.label }));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Replace a cut with Take {take.number}</DialogTitle>
        </DialogHeader>
        <Select value={value} onValueChange={(v) => setValue(v as string)} items={items}>
          <SelectTrigger data-testid="replace-cut" className="w-full">
            <SelectValue placeholder="Choose a cut" />
          </SelectTrigger>
          <SelectContent>
            {items.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DialogFooter>
          <Button
            data-testid="replace-confirm"
            disabled={!value}
            onClick={async () => {
              await onReplace(value!);
              onClose();
            }}
          >
            Replace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
