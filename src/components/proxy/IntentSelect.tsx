import type { SelectHTMLAttributes } from "react";
import { ChevronDown } from "lucide-react";
import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A native picker with the same height, focus ring and chevron as other form fields. */
export function IntentSelect({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cn("relative block min-w-0", className)}>
      <select
        {...props}
        className={cn(
          fieldClass,
          "block h-control min-w-0 max-w-full appearance-none truncate py-0 pe-7 text-caption",
        )}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute end-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-3"
      />
    </span>
  );
}
