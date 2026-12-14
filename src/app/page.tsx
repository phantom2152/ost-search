import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/ui/app-header";
import { SubtitleSearch } from "@/components/search/subtitle-search";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

export default async function Home() {
  const cookieStore = await cookies();
  if (!verifySessionToken(cookieStore.get(SESSION_COOKIE)?.value)) {
    redirect("/login");
  }

  return (
    <main className="min-h-screen w-full space-y-4 px-4 pt-3 pb-24 sm:px-6 lg:px-8">
      <AppHeader />
      <SubtitleSearch />
    </main>
  );
}
