import { Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/client/components/ui/button";
import { Checkbox } from "@/client/components/ui/checkbox";
import { Input } from "@/client/components/ui/input";
import { Label } from "@/client/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
import { BASE_POSES, JOINT_LABELS } from "@/shared/poses";
import { ASSETS, COLOR_TOKENS, JOINTS, type Part, type SceneObject, type Vec3 } from "@/shared/scene";
import { COLOR_LABELS } from "./colors";
import { NumField } from "./NumField";

export function Section({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Vec3Fields({ label, value, onChange, keyPrefix, step = 0.1, min, max }: { label: string; value: Vec3; onChange: (v: Vec3) => void; keyPrefix: string; step?: number; min?: number; max?: number }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-3 gap-1">
        {(["x", "y", "z"] as const).map((axis, i) => (
          <NumField
            key={axis}
            label={`${label} ${axis}`}
            testId={`${keyPrefix}-${axis}`}
            value={value[i]!}
            step={step}
            min={min}
            max={max}
            onCommit={(n) => {
              const next = [...value] as Vec3;
              next[i] = n;
              onChange(next);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function NameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor="field-name" className="text-xs text-muted-foreground">
        Name
      </Label>
      <Input id="field-name" data-testid="field-name" className="h-8 text-sm" value={value} maxLength={80} onChange={(e) => e.target.value.trim() && onChange(e.target.value)} />
    </div>
  );
}

export function PartInspector({ part, onChange }: { part: Part; onChange: (p: Part) => void }) {
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <NameField value={part.name} onChange={(name) => onChange({ ...part, name })} />
      <Vec3Fields label="Position" keyPrefix="field-pos" value={part.position} onChange={(position) => onChange({ ...part, position })} />
      <Vec3Fields label="Rotation" keyPrefix="field-rot" step={5} min={-360} max={360} value={part.rotation} onChange={(rotation) => onChange({ ...part, rotation })} />
      <Vec3Fields label="Size" keyPrefix="field-size" min={0.01} max={200} value={part.size} onChange={(size) => onChange({ ...part, size })} />
      <div className="space-y-1">
        <Label className="text-xs text-muted-foreground">Colour</Label>
        <Select value={part.color} onValueChange={(v) => v && onChange({ ...part, color: v as Part["color"] })} items={COLOR_TOKENS.map((c) => ({ value: c, label: COLOR_LABELS[c] }))}>
          <SelectTrigger data-testid="field-color" size="sm" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COLOR_TOKENS.map((c) => (
              <SelectItem key={c} value={c}>
                <span className="size-3 rounded-sm border border-border" style={{ background: `var(--${c})` }} />
                {COLOR_LABELS[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

const FACINGS = [
  { value: "0", label: "Front" },
  { value: "90", label: "Right" },
  { value: "180", label: "Back" },
  { value: "270", label: "Left" },
];

export function ObjectInspector({
  obj,
  onChange,
  onPivot,
  onPose,
  actions,
}: {
  obj: SceneObject;
  onChange: (o: SceneObject) => void;
  onPivot: (pivot: "feet" | "hips") => void;
  onPose: (base: string) => void;
  actions?: ReactNode;
}) {
  const facing = (((obj.rotation[1] % 360) + 360) % 360).toString();
  const poses = Object.entries(BASE_POSES).map(([value, p]) => ({ value, label: p.label }));
  return (
    <div className="space-y-3 rounded-lg border border-border p-3">
      <NameField value={obj.name} onChange={(name) => onChange({ ...obj, name })} />
      <Vec3Fields label="Position" keyPrefix="field-pos" value={obj.position} onChange={(position) => onChange({ ...obj, position })} />
      <Vec3Fields label="Rotation" keyPrefix="field-rot" step={5} min={-360} max={360} value={obj.rotation} onChange={(rotation) => onChange({ ...obj, rotation })} />
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Facing</Label>
          <Select value={FACINGS.some((f) => f.value === facing) ? facing : null} onValueChange={(v) => v && onChange({ ...obj, rotation: [obj.rotation[0], Number(v), obj.rotation[2]] })} items={FACINGS}>
            <SelectTrigger data-testid="facing" size="sm" className="w-full">
              <SelectValue placeholder={`${Math.round(obj.rotation[1])}°`} />
            </SelectTrigger>
            <SelectContent>
              {FACINGS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">Pivot</Label>
          <div className="flex gap-1">
            {(["feet", "hips"] as const).map((p) => (
              <Button key={p} size="sm" variant={obj.pivot === p ? "secondary" : "ghost"} aria-pressed={obj.pivot === p} data-testid={`pivot-${p}`} onClick={() => onPivot(p)}>
                {p === "feet" ? "Feet" : "Hips"}
              </Button>
            ))}
          </div>
        </div>
      </div>
      {obj.asset === "figure" ? (
        <>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Base pose</Label>
            <Select value={BASE_POSES[obj.basePose] ? obj.basePose : null} onValueChange={(v) => v && onPose(v)} items={poses}>
              <SelectTrigger data-testid="pose-select" size="sm" className="w-full">
                <SelectValue placeholder={obj.basePose || "Custom"} />
              </SelectTrigger>
              <SelectContent>
                {poses.map((p) => (
                  <SelectItem key={p.value} value={p.value}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Joints (degrees x, y, z)</Label>
            <div className="space-y-1">
              {JOINTS.map((j) => (
                <div key={j} className="grid grid-cols-[6rem_1fr_1fr_1fr] items-center gap-1">
                  <span className="text-xs">{JOINT_LABELS[j]}</span>
                  {(["x", "y", "z"] as const).map((axis, i) => (
                    <NumField
                      key={axis}
                      label={`${JOINT_LABELS[j]} ${axis}`}
                      testId={`joint-${j}-${axis}`}
                      step={5}
                      min={-180}
                      max={180}
                      value={obj.pose[j]?.[i] ?? 0}
                      onCommit={(n) => {
                        const cur = [...(obj.pose[j] ?? [0, 0, 0])] as Vec3;
                        cur[i] = n;
                        onChange({ ...obj, pose: { ...obj.pose, [j]: cur } });
                      }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
      {actions}
    </div>
  );
}

export function groupLabels(objects: SceneObject[]) {
  const ids: string[] = [];
  for (const o of objects) if (o.groupId && !ids.includes(o.groupId)) ids.push(o.groupId);
  return new Map(ids.map((id, i) => [id, `Group ${i + 1}`]));
}

export function ObjectList({
  objects,
  selectedId,
  checked,
  onSelect,
  onCheck,
}: {
  objects: SceneObject[];
  selectedId: string | null;
  checked: Set<string>;
  onSelect: (id: string) => void;
  onCheck: (id: string, on: boolean) => void;
}) {
  const groups = groupLabels(objects);
  if (objects.length === 0) return <p className="text-sm text-muted-foreground">Nothing placed yet.</p>;
  return (
    <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border">
      {objects.map((o) => (
        <li key={o.id} data-testid="object-row" className={`flex items-center gap-2 px-2 py-1.5 text-sm ${selectedId === o.id ? "bg-muted" : ""}`}>
          <Checkbox data-testid="object-check" aria-label={`Select ${o.name}`} checked={checked.has(o.id)} onCheckedChange={(v) => onCheck(o.id, !!v)} />
          <button type="button" data-testid="object-select" className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium" onClick={() => onSelect(o.id)}>
            {o.name}
          </button>
          <span className="shrink-0 text-xs text-muted-foreground">
            {o.groupId ? `${groups.get(o.groupId)} · ` : ""}
            {ASSETS[o.asset].label} · x {o.position[0].toFixed(1)} · z {o.position[2].toFixed(1)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function PartList({
  parts,
  selectedId,
  checked,
  onSelect,
  onCheck,
  onDelete,
}: {
  parts: Part[];
  selectedId: string | null;
  checked: Set<string>;
  onSelect: (id: string) => void;
  onCheck: (id: string, on: boolean) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border">
      {parts.map((p) => (
        <li key={p.id} data-testid="part-row" className={`flex items-center gap-2 px-2 py-1 text-sm ${selectedId === p.id ? "bg-muted" : ""}`}>
          <Checkbox data-testid="part-check" aria-label={`Select ${p.name}`} checked={checked.has(p.id)} onCheckedChange={(v) => onCheck(p.id, !!v)} />
          <span className="size-3 shrink-0 rounded-sm border border-border" style={{ background: `var(--${p.color})` }} />
          <button type="button" data-testid="part-select" className="min-w-0 flex-1 cursor-pointer truncate text-left" onClick={() => onSelect(p.id)}>
            {p.name}
          </button>
          <span className="text-xs text-muted-foreground">{p.kind}</span>
          <Button variant="ghost" size="icon-xs" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p.id)}>
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}
