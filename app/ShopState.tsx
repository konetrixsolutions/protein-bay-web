"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function ShopLoading({ label }: { label: string }) {
  return (
    <main className="shop-page" aria-busy="true">
      <div className="shop-wrap space-y-5" role="status">
        <div className="flex items-center gap-2 font-semibold text-brand-forest">
          <LoaderCircle className="size-5 motion-safe:animate-spin" />
          {label}
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <Skeleton className="h-56 rounded-2xl bg-brand-forest/5" />
          <Skeleton className="h-40 rounded-2xl bg-brand-forest/5" />
        </div>
      </div>
    </main>
  );
}

export function ShopError({ message }: { message: string }) {
  return (
    <main className="shop-page">
      <div role="alert" className="shop-wrap text-center">
        <h1 className="mb-5 text-xl font-bold">{message}</h1>
        <Button variant="gold" onClick={() => window.location.reload()}>
          <RefreshCw /> Try again
        </Button>
      </div>
    </main>
  );
}
