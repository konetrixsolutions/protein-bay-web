import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full rounded-xl border border-brand-border bg-white px-3 text-sm transition-[border-color,box-shadow] duration-200 outline-none placeholder:text-muted-foreground focus:border-brand-forest focus:ring-2 focus:ring-brand-forest/20 focus:ring-offset-0 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
