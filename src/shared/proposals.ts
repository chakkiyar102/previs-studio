import { z } from "zod";
import { COLOR_TOKENS, PART_KINDS, newId, type Part, type Scene } from "./scene";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const proposedPart = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(PART_KINDS),
  position: vec3,
  rotation: vec3.default([0, 0, 0]),
  size: vec3,
  color: z.enum(COLOR_TOKENS).default("muted"),
});

export const changesSchema = z.object({
  add: z.array(proposedPart).max(300).default([]),
  change: z
    .array(proposedPart.partial().extend({ id: z.string().min(1).max(64) }))
    .max(300)
    .default([]),
  remove: z.array(z.string().min(1).max(64)).max(300).default([]),
});
export type Changes = z.infer<typeof changesSchema>;

export type ApplyResult =
  | { ok: true; parts: Part[]; changedIds: string[] }
  | { ok: false; reason: string };

/** The parts after a proposal, or why it can't apply to these parts. */
export function applyChanges(parts: Part[], changes: Changes): ApplyResult {
  const byId = new Map(parts.map((p) => [p.id, p]));
  for (const id of changes.remove) {
    if (!byId.has(id)) return { ok: false, reason: `Part "${id}" is no longer in the location.` };
  }
  for (const c of changes.change) {
    if (!byId.has(c.id)) return { ok: false, reason: `Part "${c.id}" is no longer in the location.` };
  }
  const removed = new Set(changes.remove);
  const changed = new Map(changes.change.map((c) => [c.id, c]));
  const next: Part[] = [];
  for (const p of parts) {
    if (removed.has(p.id)) continue;
    const c = changed.get(p.id);
    next.push(c ? { ...p, ...stripUndefined(c), id: p.id } : p);
  }
  const added = changes.add.map((a) => ({ ...a, id: newId("part") }));
  return {
    ok: true,
    parts: [...next, ...added],
    changedIds: [...changed.keys(), ...added.map((a) => a.id)],
  };
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

export function countChanges(changes: Changes) {
  return { added: changes.add.length, changed: changes.change.length, removed: changes.remove.length };
}

export function sceneWithParts(scene: Scene, parts: Part[]): Scene {
  return { ...scene, parts };
}
