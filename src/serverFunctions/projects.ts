import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { ensureUserMiddleware } from "@every-app/sdk/tanstack-start";
import { z } from "zod";
import * as projects from "@/server/projects";
import * as library from "@/server/library";

const idParam = (data: unknown) => z.object({ id: z.string().min(1).max(64) }).parse(data);

export const getProjects = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(({ context }) => projects.listProjects(context.user.id));

export const createProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.createProjectInput.parse(data))
  .handler(({ data, context }) => projects.createProject(context.user.id, data));

export const renameProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.renameInput.parse(data))
  .handler(({ data, context }) => projects.renameProject(context.user.id, data));

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(({ data, context }) => projects.deleteProject(context.user.id, data));

export const getProject = createServerFn()
  .middleware([ensureUserMiddleware])
  .validator(idParam)
  .handler(async ({ data, context }) => {
    const project = await projects.getProject(context.user.id, data.id);
    if (!project) throw notFound();
    return project;
  });

export const createLocation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.createLocationInput.parse(data))
  .handler(async ({ data, context }) => {
    const row = await projects.createLocation(context.user.id, data);
    if (!row) throw notFound();
    return row;
  });

export const renameLocation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.renameInput.parse(data))
  .handler(({ data, context }) => projects.renameLocation(context.user.id, data));

export const deleteLocation = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(({ data, context }) => projects.deleteLocation(context.user.id, data));

export const getLibrary = createServerFn()
  .middleware([ensureUserMiddleware])
  .handler(({ context }) => library.listLibrary(context.user.id));

export const createLibraryItem = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => library.createLibraryInput.parse(data))
  .handler(({ data, context }) => library.createLibraryItem(context.user.id, data));

export const renameLibraryItem = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => library.renameLibraryInput.parse(data))
  .handler(({ data, context }) => library.renameLibraryItem(context.user.id, data));

export const deleteLibraryItem = createServerFn({ method: "POST" })
  .middleware([ensureUserMiddleware])
  .validator((data: unknown) => projects.idInput.parse(data))
  .handler(({ data, context }) => library.deleteLibraryItem(context.user.id, data));
