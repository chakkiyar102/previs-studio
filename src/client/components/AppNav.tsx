import { Link } from "@tanstack/react-router";

const LINK =
  "text-sm text-muted-foreground transition-colors hover:text-foreground data-[status=active]:text-foreground";

export function AppNav() {
  return (
    <nav className="flex items-center gap-3">
      <Link to="/" className={LINK} activeOptions={{ exact: true }}>
        Projects
      </Link>
      <Link to="/library" className={LINK} data-testid="nav-library">
        Library
      </Link>
    </nav>
  );
}
