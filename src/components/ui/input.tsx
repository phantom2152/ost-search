import type { InputHTMLAttributes } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  prefix?: string;
};

export function Input({ className = "", prefix, ...props }: InputProps) {
  return (
    <div className="flex h-9 items-center gap-2 pointer-coarse:h-11 rounded-lg border border-border bg-surface px-3 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
      {prefix && (
        <span aria-hidden="true" className="text-accent">
          {prefix}
        </span>
      )}
      <input
        className={`min-w-0 flex-1 bg-transparent text-sm text-fg pointer-coarse:text-base placeholder:text-muted focus-visible:outline-none ${className}`}
        {...props}
      />
    </div>
  );
}
