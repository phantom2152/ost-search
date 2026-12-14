import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";
import { AppHeader } from "@/components/ui/app-header";

export default async function Home() {
  const cookieStore = await cookies();
  if (!verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value)) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen w-full space-y-8 px-4 py-6 sm:px-6 lg:px-8">
      <AppHeader />
      <p className="text-sm text-muted">
        <span className="text-accent">$</span> search coming next
      </p>
    </main>
  );
}
