"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type LogoutButtonProps = {
  variant?: "primary" | "secondary" | "danger";
};

export function LogoutButton({ variant = "secondary" }: LogoutButtonProps) {
  const router = useRouter();

  async function logout() {
    await fetch("/api/session", { method: "DELETE" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <Button onClick={logout} variant={variant}>
      log out
    </Button>
  );
}
