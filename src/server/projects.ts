import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { locations, projects, proposals } from "@/db/schema";
import { SAMPLE_LOCATIONS, newScene, type SampleKey } from "@/shared/scene";

const name = z.string().trim().min(1, "Name is required").max(120);
export const createProjectInput = z.object({ name }).strict();
export const renameInput = z.object({ id: z.string().min(1).max(64), name }).strict();
export const idInput = z.object({ id: z.string().min(1).max(64) }).strict();
export const createLocationInput = z
  .object({
    projectId: z.string().min(1).max(64),
    name,
    source: z.enum(["empty", ...(Object.keys(SAMPLE_LOCATIONS) as SampleKey[])]),
  })
  .strict();

export async function listProjects(userId: string) {
  return db
    .select({
      id: projects.id,
      name: projects.name,
      createdAt: projects.createdAt,
      locationCount: sql<number>`(select count(*) from ${locations} where ${locations.projectId} = ${projects.id})`,
    })
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt), desc(projects.id));
}

export async function createProject(userId: string, input: z.infer<typeof createProjectInput>) {
  const [row] = await db
    .insert(projects)
    .values({ id: crypto.randomUUID(), userId, name: input.name })
    .returning({ id: projects.id, name: projects.name });
  return row!;
}

export async function renameProject(userId: string, input: z.infer<typeof renameInput>) {
  const [row] = await db
    .update(projects)
    .set({ name: input.name })
    .where(and(eq(projects.id, input.id), eq(projects.userId, userId)))
    .returning({ id: projects.id, name: projects.name });
  return row ?? null;
}

export async function deleteProject(userId: string, { id }: { id: string }) {
  const [row] = await db
    .delete(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning({ id: projects.id });
  return row ?? null;
}

export async function getProject(userId: string, id: string) {
  const [project] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
  if (!project) return null;
  const locs = await db
    .select({ id: locations.id, name: locations.name, createdAt: locations.createdAt, scene: locations.scene })
    .from(locations)
    .where(and(eq(locations.projectId, id), eq(locations.userId, userId)))
    .orderBy(asc(locations.createdAt), asc(locations.id));
  const pending = await db
    .select({
      id: proposals.id,
      name: proposals.name,
      summary: proposals.summary,
      locationId: proposals.locationId,
      createdAt: proposals.createdAt,
    })
    .from(proposals)
    .where(and(eq(proposals.projectId, id), eq(proposals.userId, userId), eq(proposals.status, "pending")))
    .orderBy(asc(proposals.createdAt));
  return {
    project,
    locations: locs.map(({ scene, ...l }) => {
      const s = JSON.parse(scene) as { parts: unknown[]; objects: unknown[] };
      return { ...l, parts: s.parts.length, objects: s.objects.length };
    }),
    proposals: pending,
  };
}

export async function createLocation(userId: string, input: z.infer<typeof createLocationInput>) {
  const owned = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.userId, userId)));
  if (owned.length === 0) return null;
  const [row] = await db
    .insert(locations)
    .values({
      id: crypto.randomUUID(),
      userId,
      projectId: input.projectId,
      name: input.name,
      scene: JSON.stringify(newScene(input.source)),
    })
    .returning({ id: locations.id });
  return row!;
}

export async function renameLocation(userId: string, input: z.infer<typeof renameInput>) {
  const [row] = await db
    .update(locations)
    .set({ name: input.name })
    .where(and(eq(locations.id, input.id), eq(locations.userId, userId)))
    .returning({ id: locations.id });
  return row ?? null;
}

export async function deleteLocation(userId: string, { id }: { id: string }) {
  const [row] = await db
    .delete(locations)
    .where(and(eq(locations.id, id), eq(locations.userId, userId)))
    .returning({ id: locations.id });
  return row ?? null;
}

/** Projects with their locations, for the AI tools. */
export async function listProjectsWithLocations(userId: string) {
  const ps = await listProjects(userId);
  const ids = ps.map((p) => p.id);
  const locs = ids.length
    ? await db
        .select({ id: locations.id, name: locations.name, projectId: locations.projectId, version: locations.version })
        .from(locations)
        .where(and(eq(locations.userId, userId), inArray(locations.projectId, ids)))
    : [];
  return ps.map((p) => ({
    id: p.id,
    name: p.name,
    locations: locs.filter((l) => l.projectId === p.id).map(({ projectId: _p, ...l }) => l),
  }));
}
