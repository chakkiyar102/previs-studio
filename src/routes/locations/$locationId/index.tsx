import { createFileRoute, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { Studio } from "@/client/studio/Studio";
import { parseScene } from "@/shared/scene";
import { getLibrary } from "@/serverFunctions/projects";
import { getCut, getLocation, getTakes } from "@/serverFunctions/studio";

export const Route = createFileRoute("/locations/$locationId/")({
  // The 3D view needs the browser.
  ssr: false,
  validateSearch: z.object({ cut: z.string().optional() }),
  loaderDeps: ({ search }) => ({ cut: search.cut }),
  loader: async ({ params, deps }) => {
    const [location, library, takes, cut] = await Promise.all([
      getLocation({ data: { id: params.locationId } }),
      getLibrary(),
      getTakes({ data: { id: params.locationId } }),
      deps.cut ? getCut({ data: { id: deps.cut } }) : Promise.resolve(null),
    ]);
    if (deps.cut && (!cut || cut.locationId !== location.id)) throw notFound();
    return { location, library, takes, cut };
  },
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `${loaderData.location.name} · Previs Studio` }] : [] }),
  component: StudioPage,
});

function StudioPage() {
  const { location, library, takes, cut } = Route.useLoaderData();
  const scene = cut ? parseScene(cut.snapshot) : location.scene;
  return (
    <Studio
      key={`${location.id}:${cut?.id ?? ""}:${location.version}`}
      location={location}
      scene={scene}
      editingCut={cut ? { id: cut.id, number: cut.number } : null}
      library={library}
      takes={takes}
    />
  );
}
