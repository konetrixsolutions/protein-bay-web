import type { ReactNode } from "react";
export default async function OrderDetailsLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orderId: string }>;
}) {
  await params;
  return <>{children}</>;
}
