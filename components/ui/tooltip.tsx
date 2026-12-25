"use client";

import type { ReactElement } from "react";
import { Tooltip as Primitive } from "radix-ui";

export const TooltipProvider = Primitive.Provider;

export function Tooltip({
  label,
  children,
}: {
  label: string;
  children: ReactElement;
}) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          side="bottom"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 rounded-md bg-brand-forest px-3 py-1.5 text-sm font-medium text-white shadow-md motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150"
        >
          {label}
          <Primitive.Arrow className="fill-brand-forest" />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
