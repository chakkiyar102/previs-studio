// The app's tools for AI clients. The Gateway serves them at /mcp and calls
// each with the signed-in user; every query takes that user's id.
import { ToolError, defineTools } from "@every-app/sdk/server";
import { z } from "zod";
import * as projects from "@/server/projects";
import * as proposals from "@/server/proposals";

export const tools = defineTools(
  {
    list_projects: {
      description: "List the user's projects with their locations (id, name, version).",
      risk: "read",
      input: z.object({}).strict(),
      handler: (_input, { user }) => projects.listProjectsWithLocations(user.id),
    },
    read_location: {
      description:
        "Read a location's parts: blocking primitives (box, wall, floor) with id, name, position [x,y,z] in metres (y up, y is the part's centre), rotation [x,y,z] in degrees, size [w,h,d] in metres and colour token.",
      risk: "read",
      input: z.object({ locationId: z.string().min(1).max(64) }).strict(),
      handler: async (input, { user }) =>
        (await proposals.readLocationParts(user.id, String(input.locationId))) ?? raise("No location with that id"),
    },
    propose_location: {
      description:
        "Propose a new location (omit locationId; parts in `add` only) or a revision of one (parts to add, change by id, or remove by id). The proposal waits for the user to Save or Discard it in the app; nothing changes until then.",
      risk: "write",
      idempotent: false,
      input: proposals.proposeInput,
      handler: async (input, { user }) => {
        const result = await proposals.propose(user.id, input);
        if ("error" in result) raise(String(result.error));
        return result;
      },
    },
  },
  {
    instructions:
      "Call list_projects first; never guess ids. Read a location before proposing changes to it. Floors are thin boxes at y≈0; walls are about 0.2 m thick. Colour tokens: muted, secondary, accent, primary, chart-1 … chart-5, foreground.",
  },
);

function raise(message: string): never {
  throw new ToolError(message);
}
