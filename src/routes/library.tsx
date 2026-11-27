import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Library as LibraryIcon, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { ConfirmDialog } from "@/client/components/ConfirmDialog";
import { EmptyState } from "@/client/components/EmptyState";
import { NameDialog } from "@/client/components/NameDialog";
import { PageHeader } from "@/client/components/PageHeader";
import { Badge } from "@/client/components/ui/badge";
import { Button } from "@/client/components/ui/button";
import { deleteLibraryItem, getLibrary, renameLibraryItem } from "@/serverFunctions/projects";

export const Route = createFileRoute("/library")({
  loader: () => getLibrary(),
  head: () => ({ meta: [{ title: "Library · Previs Studio" }] }),
  component: LibraryPage,
});

function LibraryPage() {
  const items = Route.useLoaderData();
  const router = useRouter();
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string } | null>(null);
  return (
    <AppShell nav={<AppNav />}>
      <PageHeader title="Library" />
      {items.length === 0 ? (
        <EmptyState icon={LibraryIcon} title="Nothing saved yet" description="In a set, save ticked blocks as a My Part or a figure's pose as a My Pose." />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {items.map((item) => (
            <li key={item.id} data-testid="library-row" className="flex items-center gap-3 px-4 py-3">
              <Badge variant="outline">{item.kind === "pose" ? "Pose" : "Part"}</Badge>
              <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
              <Button variant="ghost" size="icon-sm" aria-label="Rename" data-testid="library-rename" onClick={() => setRenaming(item)}>
                <Pencil />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label="Delete" data-testid="library-delete" onClick={() => setDeleting(item)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {renaming ? (
        <NameDialog
          title="Rename"
          initial={renaming.name}
          onClose={() => setRenaming(null)}
          onSubmit={async (name) => {
            await renameLibraryItem({ data: { id: renaming.id, name } });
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
            await deleteLibraryItem({ data: { id: deleting.id } });
            setDeleting(null);
            await router.invalidate();
          }}
        >
          Scenes that already use it keep their copy.
        </ConfirmDialog>
      ) : null}
    </AppShell>
  );
}
