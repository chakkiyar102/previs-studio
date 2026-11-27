import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Clapperboard, Pencil, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { NameDialog } from "@/client/components/NameDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Button } from "@/client/components/ui/button";
import { Input } from "@/client/components/ui/input";
import {
  createProject,
  deleteProject,
  getProjects,
  renameProject,
} from "@/serverFunctions/projects";

export const Route = createFileRoute("/")({
  loader: () => getProjects(),
  head: () => ({ meta: [{ title: "Projects · Previs Studio" }] }),
  component: Home,
});

function Home() {
  const projects = Route.useLoaderData();
  const router = useRouter();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    setPending(true);
    try {
      await createProject({ data: { name: name.trim() } });
      setName("");
      await router.invalidate();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Couldn't create the project.");
    } finally {
      setPending(false);
    }
  }

  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title="Projects" />
      <form onSubmit={create} className="flex gap-2">
        <Input
          data-testid="new-project-name"
          placeholder="Project name"
          aria-label="Project name"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" data-testid="create-project" pending={pending} disabled={!name.trim()}>
          New project
        </Button>
      </form>
      {projects.length === 0 ? (
        <EmptyState
          icon={Clapperboard}
          title="No projects yet"
          description="Create one to start building locations and shots."
        />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {projects.map((project) => (
            <li key={project.id} data-testid="project-row" className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link
                  to="/projects/$projectId"
                  params={{ projectId: project.id }}
                  className="block truncate font-medium hover:underline"
                >
                  {project.name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {project.locationCount === 1 ? "1 location" : `${project.locationCount} locations`}
                </p>
              </div>
              <Button variant="ghost" size="icon-sm" aria-label="Rename" data-testid="rename-project" onClick={() => setRenaming(project)}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Delete" data-testid="delete-project" onClick={() => setDeleting(project)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {renaming ? (
        <NameDialog
          title="Rename project"
          initial={renaming.name}
          onClose={() => setRenaming(null)}
          onSubmit={async (next) => {
            await renameProject({ data: { id: renaming.id, name: next } });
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
            await deleteProject({ data: { id: deleting.id } });
            setDeleting(null);
            await router.invalidate();
          }}
        >
          Its locations, cuts and takes are deleted too.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
