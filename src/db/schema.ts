import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(current_timestamp)`);

// Every row carries the Gateway's user id (`user.id`); every query filters by it.
export const projects = sqliteTable(
  "projects",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("projects_user").on(t.userId)],
);

export const locations = sqliteTable(
  "locations",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // Scene JSON: parts, objects, camera, motion (src/shared/scene.ts).
    scene: text("scene").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index("locations_project").on(t.projectId)],
);

export const cuts = sqliteTable(
  "cuts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    kind: text("kind", { enum: ["still", "video"] }).notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    marked: integer("marked", { mode: "boolean" }).notNull().default(false),
    durationTenths: integer("duration_tenths").notNull(),
    note: text("note").notNull().default(""),
    lensMm: integer("lens_mm").notNull(),
    // Scene snapshot (with its camera) and, for a video cut, the take's track.
    snapshot: text("snapshot").notNull(),
    track: text("track"),
    thumbnail: text("thumbnail").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("cuts_location").on(t.locationId, t.position)],
);

export const takes = sqliteTable(
  "takes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    locationId: text("location_id")
      .notNull()
      .references(() => locations.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    durationMs: integer("duration_ms").notNull(),
    lensMm: integer("lens_mm").notNull(),
    snapshot: text("snapshot").notNull(),
    track: text("track").notNull(),
    thumbnail: text("thumbnail").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [index("takes_location").on(t.locationId)],
);

export const proposals = sqliteTable(
  "proposals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    // Null: a proposal for a new location.
    locationId: text("location_id").references(() => locations.id, {
      onDelete: "cascade",
    }),
    baseVersion: integer("base_version").notNull(),
    name: text("name").notNull(),
    summary: text("summary").notNull().default(""),
    changes: text("changes").notNull(),
    status: text("status", { enum: ["pending", "applied", "discarded"] })
      .notNull()
      .default("pending"),
    createdAt: createdAt(),
  },
  (t) => [index("proposals_project").on(t.projectId, t.status)],
);

export const libraryItems = sqliteTable(
  "library_items",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    kind: text("kind", { enum: ["part", "pose"] }).notNull(),
    name: text("name").notNull(),
    data: text("data").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("library_user").on(t.userId)],
);
