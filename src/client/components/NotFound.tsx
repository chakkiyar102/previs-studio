import { Link } from "@tanstack/react-router";
import { SearchX } from "lucide-react";
import { AppShell } from "@/client/components/AppShell";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

/** An address with no page behind it, or one that isn't yours. */
export function NotFound() {
  return (
    <AppShell>
      <div data-testid="not-found" className="pt-10">
        <EmptyState
          variant="plain"
          icon={SearchX}
          title="Not found"
          action={
            <Button nativeButton={false} render={<Link to="/" />}>
              Go to projects
            </Button>
          }
        />
      </div>
    </AppShell>
  );
}
