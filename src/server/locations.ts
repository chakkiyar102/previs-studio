import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { cuts, locations, projects, proposals } from "@/db/schema";
import { parseScene, sceneSchema } from "@/shared/scene";

export const saveSceneInput = z
  .object({ id: z.string().min(1).max(64), version: z.number().int(), scene: sceneSchema })
  .strict();

export async function getLocation(userId: string, id: string) {
  const [row] = await db
    .select({
      id: locations.id,
      name: locations.name,
      scene: locations.scene,
      version: locations.version,
      projectId: locations.projectId,
      projectName: projects.name,
    })
    .from(locations)
    .innerJoin(projects, eq(projects.id, locations.projectId))
    .where(and(eq(locations.id, id), eq(locations.userId, userId)));
  if (!row) return null;
  const [counted] = await db
    .select({ count: sql<number>`count(*)` })
    .from(cuts)
    .where(and(eq(cuts.locationId, id), eq(cuts.userId, userId)));
  const pending = await db
    .select({ id: proposals.id, name: proposals.name, summary: proposals.summary })
    .from(proposals)
    .where(and(eq(proposals.locationId, id), eq(proposals.userId, userId), eq(proposals.status, "pending")))
    .orderBy(asc(proposals.createdAt));
  return { ...row, scene: parseScene(row.scene), cutCount: counted?.count ?? 0, proposals: pending };
}

/** Saves only over the version the editor loaded; null when it changed since. */
export async function saveScene(userId: string, input: z.infer<typeof saveSceneInput>) {
  const [row] = await db
    .update(locations)
    .set({ scene: JSON.stringify(input.scene), version: input.version + 1 })
    .where(and(eq(locations.id, input.id), eq(locations.userId, userId), eq(locations.version, input.version)))
    .returning({ version: locations.version });
  return row ?? null;
}
