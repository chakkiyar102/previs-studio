import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { Map as MapIcon, Pencil, Sparkles, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { NameDialog } from "@/client/components/NameDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Button, buttonVariants } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/client/components/ui/select";
import { SAMPLE_LOCATIONS } from "@/shared/scene";
import { createLocation, deleteLocation, getProject, renameLocation } from "@/serverFunctions/projects";

export const Route = createFileRoute("/projects/$projectId")({
  loader: ({ params }) => getProject({ data: { id: params.projectId } }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `${loaderData.project.name} · Previs Studio` }] : [] }),
  component: ProjectPage,
});

const SOURCES = [
  ...Object.entries(SAMPLE_LOCATIONS).map(([value, s]) => ({ value, label: s.label })),
  { value: "empty", label: "Empty floor" },
];

function ProjectPage() {
  const { project, locations, proposals } = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [source, setSource] = useState("street");
  const [pending, setPending] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setPending(true);
    try {
      const row = await createLocation({
        data: { projectId: project.id, name: name.trim(), source: source as "empty" },
      });
      await navigate({ to: "/locations/$locationId", params: { locationId: row.id } });
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't add the location.");
      setPending(false);
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title={project.name} />
      {proposals.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">Waiting for review</h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {proposals.map((p) => (
              <li key={p.id} data-testid="proposal-row" className="flex items-center gap-3 px-4 py-3">
                <Sparkles className="size-4 text-primary" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.locationId
                      ? `Changes to ${locations.find((l) => l.id === p.locationId)?.name ?? "a location"}`
                      : "New location"}
                  </p>
                </div>
                <Link to="/proposals/$proposalId" params={{ proposalId: p.id }} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  Review
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section className="space-y-3">
        <h2 className="text-sm font-medium">Locations</h2>
        <form onSubmit={create} className="flex flex-wrap gap-2">
          <Input
            data-testid="new-location-name"
            placeholder="Location name"
            aria-label="Location name"
            className="min-w-48 flex-1"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <Select value={source} onValueChange={(v) => v && setSource(v)} items={SOURCES}>
            <SelectTrigger data-testid="location-source" aria-label="Start from" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCES.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button type="submit" data-testid="create-location" pending={pending} disabled={!name.trim()}>
            Add location
          </Button>
        </form>
        {locations.length === 0 ? (
          <EmptyState icon={MapIcon} title="No locations yet" description="Start from a sample set or an empty floor." />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {locations.map((loc) => (
              <li key={loc.id} data-testid="location-row" className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <Link to="/locations/$locationId" params={{ locationId: loc.id }} className="block truncate font-medium hover:underline">
                    {loc.name}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {loc.parts} parts · {loc.objects} figures and props
                  </p>
                </div>
                <Button size="sm" variant="outline" nativeButton={false} render={<Link to="/locations/$locationId/cuts" params={{ locationId: loc.id }} />}>
                  Cut List
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Rename" onClick={() => setRenaming(loc)}>
                  <Pencil />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label="Delete" onClick={() => setDeleting(loc)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {renaming ? (
        <NameDialog
          title="Rename location"
          initial={renaming.name}
          onClose={() => setRenaming(null)}
          onSubmit={async (next) => {
            await renameLocation({ data: { id: renaming.id, name: next } });
            await router.invalidate();
          }}
        />
      ) : null}
      {deleting ? (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          confirmLabel="Delete"
          destructive
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await deleteLocation({ data: { id: deleting.id } });
            setDeleting(null);
            await router.invalidate();
          }}
        >
          Its cuts and takes are deleted too.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
