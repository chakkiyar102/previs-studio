import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { libraryItems } from "@/db/schema";
import { objectSchema, partSchema, poseSchema } from "@/shared/scene";

const name = z.string().trim().min(1, "Name is required").max(80);
export const partData = z.object({
  parts: z.array(partSchema).max(500),
  objects: z.array(objectSchema).max(200),
});
export const poseData = z.object({ basePose: z.string().max(40), pose: poseSchema });
export const createLibraryInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("part"), name, data: partData }).strict(),
  z.object({ kind: z.literal("pose"), name, data: poseData }).strict(),
]);
export const renameLibraryInput = z.object({ id: z.string().min(1).max(64), name }).strict();

export async function listLibrary(userId: string) {
  const rows = await db
    .select({ id: libraryItems.id, kind: libraryItems.kind, name: libraryItems.name, data: libraryItems.data, createdAt: libraryItems.createdAt })
    .from(libraryItems)
    .where(eq(libraryItems.userId, userId))
    .orderBy(asc(libraryItems.createdAt), asc(libraryItems.id));
  return rows;
}

/** Always a new entry: re-saving a pose never overwrites the one applied. */
export async function createLibraryItem(userId: string, input: z.infer<typeof createLibraryInput>) {
  const [row] = await db
    .insert(libraryItems)
    .values({ id: crypto.randomUUID(), userId, kind: input.kind, name: input.name, data: JSON.stringify(input.data) })
    .returning({ id: libraryItems.id });
  return row!;
}

export async function renameLibraryItem(userId: string, input: z.infer<typeof renameLibraryInput>) {
  const [row] = await db
    .update(libraryItems)
    .set({ name: input.name })
    .where(and(eq(libraryItems.id, input.id), eq(libraryItems.userId, userId)))
    .returning({ id: libraryItems.id });
  return row ?? null;
}

export async function deleteLibraryItem(userId: string, { id }: { id: string }) {
  const [row] = await db
    .delete(libraryItems)
    .where(and(eq(libraryItems.id, id), eq(libraryItems.userId, userId)))
    .returning({ id: libraryItems.id });
  return row ?? null;
}
