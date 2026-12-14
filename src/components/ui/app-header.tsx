import { LogoutButton } from "@/app/logout-button";
import Link from "next/link";

export function AppHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-4">
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-lg text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <span className="text-accent" aria-hidden="true">
          &gt;
        </span>
        <span className="font-bold">ost-search</span>
      </Link>
      <div className="flex items-center gap-4">
        <span className="text-sm text-muted">subtitle search</span>
        <LogoutButton variant="secondary" />
      </div>
    </header>
  );
}
