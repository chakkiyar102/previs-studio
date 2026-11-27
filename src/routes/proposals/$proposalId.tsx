import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppNav } from "@/client/components/AppNav";
import { AppShell } from "@/client/components/AppShell";
import { PageHeader } from "@/client/components/PageHeader";
import { Alert, AlertDescription } from "@/client/components/ui/alert";
import { Button } from "@/client/components/ui/button";
import { Stage } from "@/client/studio/engine";
import { applyChanges, countChanges } from "@/shared/proposals";
import { newScene } from "@/shared/scene";
import { applyProposal, discardProposal, getProposal } from "@/serverFunctions/studio";

export const Route = createFileRoute("/proposals/$proposalId")({
  ssr: false,
  loader: ({ params }) => getProposal({ data: { id: params.proposalId } }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: `${loaderData.name} · Previs Studio` }] : [] }),
  component: ProposalPage,
});

function ProposalPage() {
  const p = Route.useLoaderData();
  const navigate = useNavigate();
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<null | "save" | "discard">(null);
  const counts = countChanges(p.changes);
  const preview = useMemo(() => {
    const base = p.base?.scene ?? newScene("empty");
    const parts = p.base ? base.parts : [];
    const result = applyChanges(parts, p.changes);
    return { base, result };
  }, [p]);
  useEffect(() => {
    const stage = new Stage(hostRef.current!, { interactive: true });
    const { base, result } = preview;
    const scene = result.ok ? { ...base, parts: result.parts } : base;
    const changed = result.ok ? result.changedIds : [];
    stage.setScene(scene, { highlight: changed });
    stage.setCamera(base.camera);
    // Frame what the proposal changes.
    const points = scene.parts.filter((x) => changed.includes(x.id)).flatMap((x) => [
      [x.position[0] - x.size[0] / 2, x.position[1] - x.size[1] / 2, x.position[2] - x.size[2] / 2] as [number, number, number],
      [x.position[0] + x.size[0] / 2, x.position[1] + x.size[1] / 2, x.position[2] + x.size[2] / 2] as [number, number, number],
    ]);
    stage.frame3(points);
    return () => stage.dispose();
  }, [preview]);

  async function save() {
    setPending("save");
    setError(null);
    try {
      const res = await applyProposal({ data: { id: p.id } });
      if (!res) throw new Error("This proposal is gone.");
      if (!res.ok) {
        setError(res.reason);
        return;
      }
      await navigate({ to: "/locations/$locationId", params: { locationId: res.locationId } });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't save.");
    } finally {
      setPending(null);
    }
  }
  async function discard() {
    setPending("discard");
    await discardProposal({ data: { id: p.id } });
    await navigate({ to: "/projects/$projectId", params: { projectId: p.projectId } });
  }

  const target = p.locationId ? (p.base?.name ?? "a location") : "a new location";
  return (
    <AppShell wide nav={<AppNav />}>
      <PageHeader
        title={p.name}
        backLink={
          <Link to="/projects/$projectId" params={{ projectId: p.projectId }} className="text-sm text-muted-foreground hover:text-foreground">
            Back to the project
          </Link>
        }
        description={
          <span data-testid="proposal-summary">
            For {target} · {counts.added} added · {counts.changed} changed · {counts.removed} removed
          </span>
        }
        actions={
          p.status === "pending" ? (
            <>
              <Button variant="outline" data-testid="proposal-discard" pending={pending === "discard"} disabled={!!pending} onClick={discard}>
                Discard
              </Button>
              <Button data-testid="proposal-save" pending={pending === "save"} disabled={!!pending} onClick={save}>
                Save
              </Button>
            </>
          ) : null
        }
      />
      {p.summary ? <p className="text-sm">{p.summary}</p> : null}
      {p.status !== "pending" ? (
        <Alert>
          <AlertDescription>This proposal was already {p.status}.</AlertDescription>
        </Alert>
      ) : null}
      {error || !preview.result.ok ? (
        <Alert variant="destructive" data-testid="proposal-error">
          <AlertDescription>{error ?? (preview.result.ok ? "" : preview.result.reason)}</AlertDescription>
        </Alert>
      ) : null}
      <div ref={hostRef} data-testid="viewport" className="overflow-hidden rounded-lg border border-border bg-card" />
    </AppShell>
  );
}
