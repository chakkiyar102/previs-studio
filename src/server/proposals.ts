import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { locations, projects, proposals } from "@/db/schema";
import { applyChanges, changesSchema, type Changes } from "@/shared/proposals";
import { newScene, parseScene, partSchema } from "@/shared/scene";

export const proposeInput = z
  .object({
    projectId: z.string().min(1).max(64),
    locationId: z.string().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(120),
    summary: z.string().max(1000).default(""),
    changes: changesSchema,
  })
  .strict();

export async function readLocationParts(userId: string, locationId: string) {
  const [row] = await db
    .select({ id: locations.id, name: locations.name, scene: locations.scene, version: locations.version, projectId: locations.projectId })
    .from(locations)
    .where(and(eq(locations.id, locationId), eq(locations.userId, userId)));
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    projectId: row.projectId,
    version: row.version,
    parts: z.array(partSchema).parse(parseScene(row.scene).parts),
  };
}

/** A pending proposal on one of the caller's own projects. */
export async function propose(userId: string, input: z.infer<typeof proposeInput>) {
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)));
  if (!project) return { error: "No project with that id" } as const;
  let baseVersion = 0;
  if (input.locationId) {
    const loc = await readLocationParts(userId, input.locationId);
    if (!loc || loc.projectId !== input.projectId) return { error: "No location with that id in this project" } as const;
    const check = applyChanges(loc.parts, input.changes);
    if (!check.ok) return { error: check.reason } as const;
    baseVersion = loc.version;
  } else if (input.changes.change.length || input.changes.remove.length) {
    return { error: "A new location can only add parts" } as const;
  }
  const [row] = await db
    .insert(proposals)
    .values({
      id: crypto.randomUUID(),
      userId,
      projectId: input.projectId,
      locationId: input.locationId ?? null,
      baseVersion,
      name: input.name,
      summary: input.summary,
      changes: JSON.stringify(input.changes),
    })
    .returning({ id: proposals.id });
  return { id: row!.id, status: "pending" as const };
}

export async function getProposal(userId: string, id: string) {
  const [row] = await db
    .select()
    .from(proposals)
    .where(and(eq(proposals.id, id), eq(proposals.userId, userId)));
  if (!row) return null;
  const changes = changesSchema.parse(JSON.parse(row.changes));
  let base = null as null | { name: string; version: number; scene: ReturnType<typeof parseScene> };
  if (row.locationId) {
    const [loc] = await db
      .select({ name: locations.name, version: locations.version, scene: locations.scene })
      .from(locations)
      .where(and(eq(locations.id, row.locationId), eq(locations.userId, userId)));
    if (loc) base = { name: loc.name, version: loc.version, scene: parseScene(loc.scene) };
  }
  return {
    id: row.id,
    name: row.name,
    summary: row.summary,
    status: row.status,
    projectId: row.projectId,
    locationId: row.locationId,
    baseVersion: row.baseVersion,
    changes,
    base,
  };
}

export type ApplyOutcome = { ok: true; locationId: string } | { ok: false; reason: string };

/**
 * Applies a pending proposal in one batch. When the location changed since
 * the proposal was made, the changes are checked again against it.
 */
export async function applyProposal(userId: string, id: string): Promise<ApplyOutcome | null> {
  const p = await getProposal(userId, id);
  if (!p) return null;
  if (p.status !== "pending") return { ok: false, reason: "This proposal was already handled." };
  const markApplied = db
    .update(proposals)
    .set({ status: "applied" })
    .where(and(eq(proposals.id, id), eq(proposals.userId, userId), eq(proposals.status, "pending")));
  if (!p.locationId) {
    const scene = newScene("empty");
    const result = applyChanges([], p.changes as Changes);
    if (!result.ok) return { ok: false, reason: result.reason };
    scene.parts = result.parts;
    const locationId = crypto.randomUUID();
    await db.batch([
      markApplied,
      db.insert(locations).values({ id: locationId, userId, projectId: p.projectId, name: p.name, scene: JSON.stringify(scene) }),
    ]);
    return { ok: true, locationId };
  }
  if (!p.base) return { ok: false, reason: "The location is no longer there." };
  const result = applyChanges(p.base.scene.parts, p.changes);
  if (!result.ok) return { ok: false, reason: result.reason };
  const scene = { ...p.base.scene, parts: result.parts };
  const [, updated] = await db.batch([
    markApplied,
    db
      .update(locations)
      .set({ scene: JSON.stringify(scene), version: p.base.version + 1 })
      .where(and(eq(locations.id, p.locationId), eq(locations.userId, userId), eq(locations.version, p.base.version)))
      .returning({ id: locations.id }),
  ]);
  if (updated.length === 0) {
    await db.update(proposals).set({ status: "pending" }).where(and(eq(proposals.id, id), eq(proposals.userId, userId)));
    return { ok: false, reason: "The location changed while saving. Try again." };
  }
  return { ok: true, locationId: p.locationId };
}

export async function discardProposal(userId: string, id: string) {
  const [row] = await db
    .update(proposals)
    .set({ status: "discarded" })
    .where(and(eq(proposals.id, id), eq(proposals.userId, userId), eq(proposals.status, "pending")))
    .returning({ id: proposals.id, projectId: proposals.projectId });
  return row ?? null;
}
