import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as locations from "@/server/locations";
import * as cuts from "@/server/cuts";
import * as proposals from "@/server/proposals";
import { idInput } from "@/server/projects";

const idParam = (data: unknown) => z.object({ id: z.string().min(1).max(64) }).parse(data);

export const getLocation = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(async ({ data, context }) => {
    const row = await locations.getLocation(context.user.id, data.id);
    if (!row) throw notFound();
    return row;
  });

export const saveScene = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => locations.saveSceneInput.parse(data))
  .handler(({ data, context }) => locations.saveScene(context.user.id, data));

export const getCuts = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(async ({ data, context }) => {
    const loc = await locations.getLocation(context.user.id, data.id);
    if (!loc) throw notFound();
    const list = await cuts.listCuts(context.user.id, data.id);
    return { location: { id: loc.id, name: loc.name, projectId: loc.projectId, projectName: loc.projectName }, cuts: list };
  });

export const getCut = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(({ data, context }) => cuts.getCut(context.user.id, data.id));

export const createStill = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.createStillInput.parse(data))
  .handler(({ data, context }) => cuts.createStill(context.user.id, data));

export const updateCut = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.updateCutInput.parse(data))
  .handler(({ data, context }) => cuts.updateCut(context.user.id, data));

export const reviseCut = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.reviseCutInput.parse(data))
  .handler(({ data, context }) => cuts.reviseCut(context.user.id, data));

export const deleteCut = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context }) => cuts.deleteCut(context.user.id, data));

export const reorderCuts = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.reorderInput.parse(data))
  .handler(({ data, context }) => cuts.reorderCuts(context.user.id, data));

export const bulkMark = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.bulkMarkInput.parse(data))
  .handler(({ data, context }) => cuts.bulkMark(context.user.id, data));

export const getTakes = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(({ data, context }) => cuts.listTakes(context.user.id, data.id));

export const createTake = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.createTakeInput.parse(data))
  .handler(({ data, context }) => cuts.createTake(context.user.id, data));

export const deleteTake = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context }) => cuts.deleteTake(context.user.id, data));

export const takeToCut = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => cuts.takeToCutInput.parse(data))
  .handler(({ data, context }) => cuts.takeToCut(context.user.id, data));

export const getProposal = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(async ({ data, context }) => {
    const row = await proposals.getProposal(context.user.id, data.id);
    if (!row) throw notFound();
    return row;
  });

export const applyProposal = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context }) => proposals.applyProposal(context.user.id, data.id));

export const discardProposal = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => idInput.parse(data))
  .handler(({ data, context }) => proposals.discardProposal(context.user.id, data.id));
