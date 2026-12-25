import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border text-sm font-medium transition-[background-color,color,border-color,box-shadow,scale] duration-200 cursor-pointer outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-primary text-primary-foreground",

        /** Brand actions for pages adopting the Protein Bay design system. */
        gold:
          "border-transparent bg-brand-gold text-brand-charcoal",

        forest:
          "border-transparent bg-brand-forest text-white",

        "gold-outline":
          "border-brand-gold bg-white text-brand-charcoal",

        outline:
          "border-primary bg-background text-primary",

        secondary:
          "border-transparent bg-secondary text-secondary-foreground",

        ghost:
          "border-transparent bg-transparent text-foreground",

        destructive:
          "border-transparent bg-destructive text-white",

        link: "border-transparent bg-transparent p-0 text-primary ",
      },

      size: {
        default: "h-11 px-4 gap-2",
        sm: "h-9 px-3 gap-1.5 text-sm",
        lg: "h-11 px-6 gap-2.5 text-base",

        icon: "size-10",
        "icon-sm": "size-9",
        "icon-lg": "size-11",
      },
    },

    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
