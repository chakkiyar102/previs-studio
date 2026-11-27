import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Bookmark, Clapperboard, Eye, EyeOff, FileImage, Pause, Play, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/client/components/ui/tabs";
import { Textarea } from "@/client/components/ui/textarea";
import { Stage } from "@/client/studio/engine";
import { NumField } from "@/client/studio/NumField";
import { cutLabel, download, exportVideo, poseCut, prepare, timecode, type PreparedCut } from "@/client/studio/playback";
import { ShotSheetDialog } from "@/client/studio/ShotSheetDialog";
import { parseScene } from "@/shared/scene";
import { bulkMark, deleteCut, getCuts, reorderCuts, updateCut } from "@/serverFunctions/studio";

export const Route = createFileRoute("/locations/$locationId/cuts")({
  ssr: false,
  loader: ({ params }) => getCuts({ data: { id: params.locationId } }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `Cut List · ${loaderData.location.name}` }] : [] }),
  component: Board,
});

type Cut = Awaited<ReturnType<typeof getCuts>>["cuts"][number];

function Board() {
  const data = Route.useLoaderData();
  const { location } = data;
  const navigate = useNavigate();
  const [cuts, setCuts] = useState<Cut[]>(data.cuts);
  useEffect(() => setCuts(data.cuts), [data.cuts]);
  const [activeOnly, setActiveOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState<Cut | null>(null);
  const [sheet, setSheet] = useState<{ cut: Cut; n: number } | null>(null);
  const [exporting, setExporting] = useState<string | null>(null);
  const dragId = useRef<string | null>(null);

  const active = cuts.filter((c) => c.active);
  const totalSeconds = active.reduce((s, c) => s + c.durationTenths, 0) / 10;
  const numbered = cuts.map((c, i) => ({ cut: c, n: i + 1 }));
  const playable = useMemo(
    () => cuts.map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => c.active).map(({ c, n }) => prepare(c, n)),
    [cuts],
  );
  const shown = activeOnly ? numbered.filter((x) => x.cut.active) : numbered;

  async function patch(id: string, change: Partial<Pick<Cut, "active" | "marked" | "durationTenths" | "note">>) {
    setCuts((cs) => cs.map((c) => (c.id === id ? { ...c, ...change } : c)));
    try {
      await updateCut({ data: { id, ...change } });
    } catch {
      toast.error("Couldn't save that change.");
    }
  }
  async function move(fromId: string, toId: string) {
    if (fromId === toId) return;
    const order = cuts.map((c) => c.id);
    const from = order.indexOf(fromId);
    const to = order.indexOf(toId);
    order.splice(from, 1);
    order.splice(to, 0, fromId);
    setCuts(order.map((id) => cuts.find((c) => c.id === id)!));
    try {
      await reorderCuts({ data: { locationId: location.id, order } });
    } catch {
      toast.error("Couldn't save the new order.");
    }
  }
  async function markSelected() {
    const ids = [...selected];
    setCuts((cs) => cs.map((c) => (selected.has(c.id) ? { ...c, marked: true } : c)));
    await bulkMark({ data: { ids, marked: true } });
    setSelected(new Set());
  }
  async function runExport(which: "all" | "active" | "marked") {
    const list = numbered.filter(({ cut }) => (which === "all" ? true : which === "active" ? cut.active : cut.marked));
    if (list.length === 0) return toast.error(which === "marked" ? "No marked cuts." : "No cuts to export.");
    setExporting(which);
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;left:-99999px;top:0;width:1280px";
    document.body.appendChild(host);
    const stage = new Stage(host);
    try {
      const blob = await exportVideo(stage, list.map(({ cut, n }) => prepare(cut, n)));
      download(`${location.name.replace(/[^\w-]+/g, "-")}-${which}.webm`, blob);
    } catch {
      toast.error("This browser couldn't record the video.");
    } finally {
      stage.dispose();
      host.remove();
      setExporting(null);
    }
  }

  return (
    <AppShell wide nav={<AppNav />}>
      <PageHeader
        title={`Cut List · ${location.name}`}
        backLink={
          <Link to="/locations/$locationId" params={{ locationId: location.id }} className="text-sm text-muted-foreground hover:text-foreground">
            Back to the set
          </Link>
        }
        description={
          <span data-testid="cut-summary">
            {cuts.length} cuts · {active.length} of {cuts.length} active · {totalSeconds.toFixed(1)} s
          </span>
        }
        actions={
          <>
            <Button size="sm" variant="outline" data-testid="export-all" pending={exporting === "all"} disabled={!!exporting} onClick={() => runExport("all")}>
              Export all
            </Button>
            <Button size="sm" variant="outline" data-testid="export-active" pending={exporting === "active"} disabled={!!exporting} onClick={() => runExport("active")}>
              Export active
            </Button>
            <Button size="sm" variant="outline" data-testid="export-marked" pending={exporting === "marked"} disabled={!!exporting} onClick={() => runExport("marked")}>
              Export marked
            </Button>
          </>
        }
      />
      <Tabs defaultValue="board">
        <TabsList>
          <TabsTrigger value="board">Board</TabsTrigger>
          <TabsTrigger value="player">Player</TabsTrigger>
        </TabsList>
        <TabsContent value="board" className="space-y-4 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant={activeOnly ? "secondary" : "outline"} aria-pressed={activeOnly} data-testid="active-only" onClick={() => setActiveOnly((v) => !v)}>
              Active only
            </Button>
            <Button size="sm" variant="outline" data-testid="bulk-marker" disabled={selected.size === 0} onClick={markSelected}>
              <Bookmark /> Mark selected
            </Button>
          </div>
          {cuts.length === 0 ? (
            <EmptyState icon={Clapperboard} title="No cuts yet" description="Save Shot in the set, or add a take, and it appears here." />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {shown.map(({ cut, n }) => (
                <li
                  key={cut.id}
                  data-testid="cut-card"
                  data-cut-id={cut.id}
                  draggable
                  onDragStart={(e) => {
                    dragId.current = cut.id;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", cut.id);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = dragId.current ?? e.dataTransfer.getData("text/plain");
                    if (from) void move(from, cut.id);
                    dragId.current = null;
                  }}
                  className={`space-y-2 rounded-lg border border-border bg-card p-2 ${cut.active ? "" : "opacity-50"}`}
                >
                  <div className="relative">
                    {cut.thumbnail ? (
                      <img
                        data-testid="cut-thumb"
                        src={cut.thumbnail}
                        alt={`Cut ${n}`}
                        title="Double-click to reopen in the set"
                        draggable={false}
                        className="aspect-video w-full cursor-pointer rounded-md border border-border object-cover"
                        onDoubleClick={() => navigate({ to: "/locations/$locationId", params: { locationId: location.id }, search: { cut: cut.id } })}
                      />
                    ) : (
                      <div
                        data-testid="cut-thumb"
                        className="aspect-video w-full rounded-md border border-border bg-muted"
                        onDoubleClick={() => navigate({ to: "/locations/$locationId", params: { locationId: location.id }, search: { cut: cut.id } })}
                      />
                    )}
                    <span data-testid="cut-number" className="absolute top-1 left-1 rounded bg-background/80 px-1.5 text-xs font-semibold">
                      {n}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <Checkbox data-testid="cut-select" aria-label={`Select cut ${n}`} checked={selected.has(cut.id)} onCheckedChange={(v) => setSelected((s) => { const next = new Set(s); if (v) next.add(cut.id); else next.delete(cut.id); return next; })} />
                    <Badge variant="outline">{cut.kind === "video" ? "Video" : "Still"}</Badge>
                    <span className="text-muted-foreground">{cut.lensMm} mm</span>
                    <div className="ml-auto flex items-center gap-1">
                      <NumField label="Duration" testId="cut-duration" className="h-7 w-16 px-1.5 text-xs" value={cut.durationTenths / 10} min={0.1} max={600} step={0.1} commitOn="enter" onCommit={(v) => patch(cut.id, { durationTenths: Math.round(v * 10) })} />
                      <span className="text-muted-foreground">s</span>
                    </div>
                  </div>
                  <Textarea data-testid="cut-note" rows={2} placeholder="Note" className="min-h-0 text-xs" defaultValue={cut.note} onBlur={(e) => e.target.value !== cut.note && patch(cut.id, { note: e.target.value })} />
                  <div className="flex items-center gap-1">
                    <Button size="icon-xs" variant={cut.active ? "ghost" : "secondary"} aria-label={cut.active ? "Exclude" : "Include"} title={cut.active ? "Exclude" : "Include"} data-testid="cut-active" aria-pressed={!cut.active} onClick={() => patch(cut.id, { active: !cut.active })}>
                      {cut.active ? <Eye /> : <EyeOff />}
                    </Button>
                    <Button size="icon-xs" variant={cut.marked ? "secondary" : "ghost"} aria-label="Marker" title="Marker" data-testid="cut-marker" aria-pressed={cut.marked} onClick={() => patch(cut.id, { marked: !cut.marked })}>
                      <Bookmark className={cut.marked ? "fill-current" : undefined} />
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Shot sheet" title="Shot sheet" data-testid="cut-sheet" onClick={() => setSheet({ cut, n })}>
                      <FileImage />
                    </Button>
                    <Button size="icon-xs" variant="ghost" aria-label="Delete" title="Delete" data-testid="cut-delete" className="ml-auto" onClick={() => setDeleting(cut)}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
        <TabsContent value="player" className="pt-3">
          <Player cuts={playable} />
        </TabsContent>
      </Tabs>
      {deleting ? (
        <ConfirmDialog
          title="Delete this cut?"
          confirmLabel="Delete"
          destructive
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await deleteCut({ data: { id: deleting.id } });
            setCuts((cs) => cs.filter((c) => c.id !== deleting.id));
            setDeleting(null);
          }}
        />
      ) : null}
      {sheet ? (
        <ShotSheetDialog
          scene={parseScene(sheet.cut.snapshot)}
          label={`Cut ${sheet.n}`}
          fileBase={`${cutLabel(sheet.n).toLowerCase().replace(" ", "-")}-${location.name.replace(/[^\w-]+/g, "-")}`}
          place={location.name}
          onClose={() => setSheet(null)}
        />
      ) : null}
    </AppShell>
  );
}

function Player({ cuts }: { cuts: PreparedCut[] }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Stage | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showTc, setShowTc] = useState(false);
  const [tc, setTc] = useState({ n: cuts[0]?.number ?? 0, seq: 0, clip: 0 });
  const total = useMemo(() => cuts.reduce((s, c) => s + c.seconds, 0), [cuts]);
  useEffect(() => {
    const stage = new Stage(hostRef.current!);
    stageRef.current = stage;
    if (cuts[0]) poseCut(stage, cuts[0], 0, true);
    return () => stage.dispose();
  }, [cuts]);
  useEffect(() => {
    if (!playing || cuts.length === 0) return;
    const stage = stageRef.current!;
    const start = performance.now();
    let frame = 0;
    let lastIndex = -1;
    const step = () => {
      const t = (performance.now() - start) / 1000;
      if (t >= total) {
        setPlaying(false);
        return;
      }
      let acc = 0;
      let i = 0;
      while (i < cuts.length - 1 && t >= acc + cuts[i]!.seconds) acc += cuts[i++]!.seconds;
      poseCut(stage, cuts[i]!, t - acc, i !== lastIndex);
      lastIndex = i;
      setTc({ n: cuts[i]!.number, seq: t, clip: t - acc });
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, cuts, total]);
  if (cuts.length === 0) return <EmptyState icon={Play} title="Nothing to play" description="Include at least one cut on the board." />;
  return (
    <div className="space-y-2">
      <div className="relative">
        <div ref={hostRef} data-testid="player-canvas" className="overflow-hidden rounded-lg border border-border" />
        {showTc ? (
          <div data-testid="player-timecode" className="absolute top-2 left-2 rounded bg-background/80 px-2 py-1 font-mono text-xs">
            {cutLabel(tc.n)} · SEQ {timecode(tc.seq)} · CLIP {timecode(tc.clip)}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" data-testid="player-play" onClick={() => setPlaying((p) => !p)}>
          {playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play"}
        </Button>
        <Button size="sm" variant={showTc ? "secondary" : "outline"} aria-pressed={showTc} data-testid="show-timecode" onClick={() => setShowTc((v) => !v)}>
          Timecode
        </Button>
        <span className="text-sm text-muted-foreground">
          {cuts.length} cuts · {total.toFixed(1)} s
        </span>
      </div>
    </div>
  );
}
