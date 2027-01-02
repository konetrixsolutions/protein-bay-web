"use client";

import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export function ShopLoading({ label }: { label: string }) {
  return (
    <main className="shop-page" aria-busy="true">
      <div className="shop-wrap space-y-5" role="status" aria-label={label}>
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-44 rounded-lg" />
          <Skeleton className="h-8 w-24 rounded-lg" />
        </div>
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <div className="rounded-2xl border border-brand-border bg-white p-5">
            <Skeleton className="h-6 w-40" />
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="rounded-2xl border border-brand-border p-3">
                  <Skeleton className="aspect-square w-full rounded-xl" />
                  <Skeleton className="mt-3 h-4 w-3/4" />
                  <Skeleton className="mt-2 h-3 w-1/2" />
                  <Skeleton className="mt-4 h-9 w-full rounded-xl" />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-brand-border bg-white p-5">
            <Skeleton className="h-6 w-40" />
            <div className="mt-6 space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
            <Skeleton className="mt-6 h-11 w-full rounded-xl" />
          </div>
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
