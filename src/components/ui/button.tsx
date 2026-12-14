import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
};

const variants = {
  primary: "border-accent bg-accent text-bg hover:bg-accent/90",
  secondary: "border-border bg-surface text-fg hover:border-muted",
  danger: "border-danger bg-surface text-danger hover:bg-danger/10",
};

export function Button({
  className = "",
  variant = "secondary",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`inline-flex h-9 shrink-0 items-center justify-center rounded-lg border px-3 text-sm pointer-coarse:h-11 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${className}`}
      {...props}
    />
  );
}
