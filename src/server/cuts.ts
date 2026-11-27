import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cuts, locations, takes } from "@/db/schema";
import { sceneSchema } from "@/shared/scene";

const id = z.string().min(1).max(64);
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const thumbnail = z
  .string()
  .max(400_000)
  .regex(/^(data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+)?$/);

export const createStillInput = z.object({ locationId: id, scene: sceneSchema, thumbnail }).strict();
export const updateCutInput = z
  .object({
    id,
    active: z.boolean().optional(),
    marked: z.boolean().optional(),
    durationTenths: z.number().int().min(1).max(6000).optional(),
    note: z.string().max(2000).optional(),
  })
  .strict();
export const reviseCutInput = z.object({ id, scene: sceneSchema, thumbnail }).strict();
export const reorderInput = z.object({ locationId: id, order: z.array(id).max(2000) }).strict();
export const bulkMarkInput = z.object({ ids: z.array(id).min(1).max(2000), marked: z.boolean() }).strict();
export const createTakeInput = z
  .object({
    locationId: id,
    durationMs: z.number().int().min(100).max(600_000),
    scene: sceneSchema,
    track: z.object({
      fps: z.number().int().min(1).max(60),
      camera: z.array(z.object({ position: vec3, target: vec3, lens: z.number() })).max(20_000),
      objects: z.record(z.string(), z.array(vec3).max(20_000)),
    }),
    thumbnail,
  })
  .strict();
export const takeToCutInput = z.object({ takeId: id, replaceCutId: id.optional() }).strict();

async function ownsLocation(userId: string, locationId: string) {
  const rows = await db
    .select({ id: locations.id })
    .from(locations)
    .where(and(eq(locations.id, locationId), eq(locations.userId, userId)));
  return rows.length > 0;
}

export async function listCuts(userId: string, locationId: string) {
  return db
    .select({
      id: cuts.id,
      position: cuts.position,
      kind: cuts.kind,
      active: cuts.active,
      marked: cuts.marked,
      durationTenths: cuts.durationTenths,
      note: cuts.note,
      lensMm: cuts.lensMm,
      thumbnail: cuts.thumbnail,
      snapshot: cuts.snapshot,
      track: cuts.track,
    })
    .from(cuts)
    .where(and(eq(cuts.locationId, locationId), eq(cuts.userId, userId)))
    .orderBy(asc(cuts.position), asc(cuts.createdAt));
}

export async function getCut(userId: string, cutId: string) {
  const [row] = await db
    .select({ id: cuts.id, locationId: cuts.locationId, snapshot: cuts.snapshot })
    .from(cuts)
    .where(and(eq(cuts.id, cutId), eq(cuts.userId, userId)));
  if (!row) return null;
  return { ...row, number: await cutNumber(userId, row.locationId, row.id) };
}

async function nextPosition(locationId: string) {
  const [row] = await db
    .select({ max: sql<number | null>`max(${cuts.position})` })
    .from(cuts)
    .where(eq(cuts.locationId, locationId));
  return (row?.max ?? 0) + 1;
}

async function cutNumber(userId: string, locationId: string, cutId: string) {
  const list = await db
    .select({ id: cuts.id })
    .from(cuts)
    .where(and(eq(cuts.locationId, locationId), eq(cuts.userId, userId)))
    .orderBy(asc(cuts.position), asc(cuts.createdAt));
  return list.findIndex((c) => c.id === cutId) + 1;
}

/** Save Shot: a still cut at the end of the Cut List. */
export async function createStill(userId: string, input: z.infer<typeof createStillInput>) {
  if (!(await ownsLocation(userId, input.locationId))) return null;
  const cutId = crypto.randomUUID();
  await db.insert(cuts).values({
    id: cutId,
    userId,
    locationId: input.locationId,
    position: await nextPosition(input.locationId),
    kind: "still",
    durationTenths: 20,
    lensMm: Math.round(input.scene.camera.lens),
    snapshot: JSON.stringify(input.scene),
    thumbnail: input.thumbnail,
  });
  return { id: cutId, number: await cutNumber(userId, input.locationId, cutId) };
}

export async function updateCut(userId: string, { id: cutId, ...change }: z.infer<typeof updateCutInput>) {
  const [row] = await db
    .update(cuts)
    .set(change)
    .where(and(eq(cuts.id, cutId), eq(cuts.userId, userId)))
    .returning({ id: cuts.id });
  return row ?? null;
}

/** Saves a revised shot back into the same cut and position. */
export async function reviseCut(userId: string, input: z.infer<typeof reviseCutInput>) {
  const [row] = await db
    .update(cuts)
    .set({
      snapshot: JSON.stringify(input.scene),
      lensMm: Math.round(input.scene.camera.lens),
      thumbnail: input.thumbnail,
      kind: "still",
      track: null,
    })
    .where(and(eq(cuts.id, input.id), eq(cuts.userId, userId)))
    .returning({ id: cuts.id, locationId: cuts.locationId });
  if (!row) return null;
  return { id: row.id, number: await cutNumber(userId, row.locationId, row.id) };
}

export async function deleteCut(userId: string, { id: cutId }: { id: string }) {
  const [row] = await db
    .delete(cuts)
    .where(and(eq(cuts.id, cutId), eq(cuts.userId, userId)))
    .returning({ id: cuts.id });
  return row ?? null;
}

export async function reorderCuts(userId: string, input: z.infer<typeof reorderInput>) {
  const current = await db
    .select({ id: cuts.id })
    .from(cuts)
    .where(and(eq(cuts.locationId, input.locationId), eq(cuts.userId, userId)));
  const ids = new Set(current.map((c) => c.id));
  if (input.order.length !== ids.size || !input.order.every((i) => ids.has(i))) return null;
  const [first, ...rest] = input.order.map((cutId, i) =>
    db
      .update(cuts)
      .set({ position: i + 1 })
      .where(and(eq(cuts.id, cutId), eq(cuts.userId, userId))),
  );
  if (first) await db.batch([first, ...rest]);
  return { ok: true };
}

export async function bulkMark(userId: string, input: z.infer<typeof bulkMarkInput>) {
  const rows = await db
    .update(cuts)
    .set({ marked: input.marked })
    .where(and(inArray(cuts.id, input.ids), eq(cuts.userId, userId)))
    .returning({ id: cuts.id });
  return { count: rows.length };
}

export async function listTakes(userId: string, locationId: string) {
  return db
    .select({
      id: takes.id,
      number: takes.number,
      durationMs: takes.durationMs,
      lensMm: takes.lensMm,
      snapshot: takes.snapshot,
      track: takes.track,
      thumbnail: takes.thumbnail,
    })
    .from(takes)
    .where(and(eq(takes.locationId, locationId), eq(takes.userId, userId)))
    .orderBy(asc(takes.number));
}

export async function createTake(userId: string, input: z.infer<typeof createTakeInput>) {
  if (!(await ownsLocation(userId, input.locationId))) return null;
  const [row] = await db
    .select({ max: sql<number | null>`max(${takes.number})` })
    .from(takes)
    .where(eq(takes.locationId, input.locationId));
  const [take] = await db
    .insert(takes)
    .values({
      id: crypto.randomUUID(),
      userId,
      locationId: input.locationId,
      number: (row?.max ?? 0) + 1,
      durationMs: input.durationMs,
      lensMm: Math.round(input.scene.camera.lens),
      snapshot: JSON.stringify(input.scene),
      track: JSON.stringify(input.track),
      thumbnail: input.thumbnail,
    })
    .returning({ id: takes.id, number: takes.number });
  return take!;
}

export async function deleteTake(userId: string, { id: takeId }: { id: string }) {
  const [row] = await db
    .delete(takes)
    .where(and(eq(takes.id, takeId), eq(takes.userId, userId)))
    .returning({ id: takes.id });
  return row ?? null;
}

/** A take as a video cut: appended, or in place of an existing cut. */
export async function takeToCut(userId: string, input: z.infer<typeof takeToCutInput>) {
  const [take] = await db
    .select()
    .from(takes)
    .where(and(eq(takes.id, input.takeId), eq(takes.userId, userId)));
  if (!take) return null;
  const data = {
    kind: "video" as const,
    durationTenths: Math.max(1, Math.round(take.durationMs / 100)),
    lensMm: take.lensMm,
    snapshot: take.snapshot,
    track: take.track,
    thumbnail: take.thumbnail,
  };
  if (input.replaceCutId) {
    const [row] = await db
      .update(cuts)
      .set(data)
      .where(and(eq(cuts.id, input.replaceCutId), eq(cuts.userId, userId), eq(cuts.locationId, take.locationId)))
      .returning({ id: cuts.id });
    if (!row) return null;
    return { id: row.id, number: await cutNumber(userId, take.locationId, row.id) };
  }
  const cutId = crypto.randomUUID();
  await db.insert(cuts).values({
    id: cutId,
    userId,
    locationId: take.locationId,
    position: await nextPosition(take.locationId),
    ...data,
  });
  return { id: cutId, number: await cutNumber(userId, take.locationId, cutId) };
}
