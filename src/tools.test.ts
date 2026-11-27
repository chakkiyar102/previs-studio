import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { callTool, listTools } from "@every-app/sdk/testing";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

// The tools called the way the Gateway calls them, on in-memory SQLite.
const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));

const { tools } = await import("./tools");
const projects = await import("@/server/projects");
const proposals = await import("@/server/proposals");
const locations = await import("@/server/locations");

beforeAll(async () => {
  const db = drizzle(createClient({ url: ":memory:" }), { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });
  testDb.current = db;
});

function text(response: unknown): string {
  return (response as { result: { content: { text: string }[] } }).result.content[0]!.text;
}

const crane = {
  name: "Crane",
  kind: "box",
  position: [4, 3, -6],
  rotation: [0, 0, 0],
  size: [1, 6, 1],
  color: "chart-3",
};

describe("tools", () => {
  it("lists each tool with its risk", async () => {
    const { tools: listed } = await listTools(tools);
    expect(listed.map(({ name, risk }) => [name, risk])).toEqual([
      ["list_projects", "read"],
      ["propose_location", "write"],
      ["read_location", "read"],
    ]);
  });

  it("lists, reads and proposes on the caller's own projects only", async () => {
    const p = await projects.createProject("ana", { name: "Ana film" });
    const loc = await projects.createLocation("ana", { projectId: p.id, name: "Street", source: "street" });
    const listed = JSON.parse(text(await callTool(tools, "list_projects", {}, { user: { id: "ana" } })));
    expect(listed[0].locations[0].id).toBe(loc!.id);
    expect(text(await callTool(tools, "list_projects", {}, { user: { id: "bo" } }))).toBe("[]");

    const read = JSON.parse(text(await callTool(tools, "read_location", { locationId: loc!.id }, { user: { id: "ana" } })));
    expect(read.parts.length).toBeGreaterThan(3);
    const boRead = await callTool(tools, "read_location", { locationId: loc!.id }, { user: { id: "bo" } });
    expect(JSON.stringify(boRead)).toContain("No location with that id");

    const proposed = JSON.parse(
      text(
        await callTool(
          tools,
          "propose_location",
          { projectId: p.id, locationId: loc!.id, name: "Add crane", changes: { add: [crane], remove: ["bench"] } },
          { user: { id: "ana" } },
        ),
      ),
    );
    expect(proposed.status).toBe("pending");
    const boPropose = await callTool(
      tools,
      "propose_location",
      { projectId: p.id, name: "Sneaky", changes: { add: [crane] } },
      { user: { id: "bo" } },
    );
    expect(JSON.stringify(boPropose)).toContain("No project with that id");

    // Nothing changes until the user saves it; then it applies at once.
    const before = await locations.getLocation("ana", loc!.id);
    expect(before!.scene.parts.some((x) => x.name === "Crane")).toBe(false);
    expect(await proposals.applyProposal("bo", proposed.id)).toBeNull();
    const applied = await proposals.applyProposal("ana", proposed.id);
    expect(applied).toEqual({ ok: true, locationId: loc!.id });
    const after = await locations.getLocation("ana", loc!.id);
    expect(after!.scene.parts.some((x) => x.name === "Crane")).toBe(true);
    expect(after!.scene.parts.some((x) => x.id === "bench")).toBe(false);
  });

  it("rechecks a proposal whose location changed and says why it can't apply", async () => {
    const p = await projects.createProject("cy", { name: "Cy film" });
    const loc = await projects.createLocation("cy", { projectId: p.id, name: "Flat", source: "apartment" });
    const made = await proposals.propose("cy", {
      projectId: p.id,
      locationId: loc!.id,
      name: "Move sofa",
      summary: "",
      changes: { add: [], change: [{ id: "sofa", position: [0, 0.4, -2] }], remove: [] },
    });
    const current = await locations.getLocation("cy", loc!.id);
    await locations.saveScene("cy", {
      id: loc!.id,
      version: current!.version,
      scene: { ...current!.scene, parts: current!.scene.parts.filter((x) => x.id !== "sofa") },
    });
    const result = await proposals.applyProposal("cy", (made as { id: string }).id);
    expect(result).toMatchObject({ ok: false });
    expect((result as { reason: string }).reason).toContain("no longer");
  });

  it("refuses a caller whose connection may only read", async () => {
    const response = await callTool(
      tools,
      "propose_location",
      { projectId: "x", name: "Nope", changes: { add: [crane] } },
      { scopes: ["mcp:read"] },
    );
    expect(response).toMatchObject({ error: { code: "forbidden" } });
  });
});
