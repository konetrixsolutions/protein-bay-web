"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { checkAuthSession } from "@/lib/authSession";
import { navigateInternal } from "@/lib/safeNavigation";
import { getCartCount } from "@/lib/cartApi";
import { Navigation } from "./home/Navigation";

export default function Navbar() {
  const pathname = usePathname();
  // Home supplies the same header with its live cart and catalogue state.
  if (["/", "/home", "/auth/login", "/auth/signup"].includes(pathname)) return null;
  return <PortalNavigation key={pathname} />;
}

function PortalNavigation() {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(false);
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState(() =>
    typeof window === "undefined"
      ? ""
      : (new URLSearchParams(window.location.search).get("q") ?? ""),
  );
  const router = useRouter();

  useEffect(() => {
    let request = 0;
    async function refresh() {
      const current = ++request;
      try {
        const signedIn = await checkAuthSession();
        if (current !== request) return;
        setAuthenticated(signedIn);
        const total = signedIn ? await getCartCount() : 0;
        if (current === request) setCount(total);
      } catch {
        // Keep the last confirmed count on transient network failures.
      }
    }
    void refresh();
    window.addEventListener("cartUpdated", refresh);
    window.addEventListener("authChanged", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      request++;
      window.removeEventListener("cartUpdated", refresh);
      window.removeEventListener("authChanged", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);

  useEffect(() => {
    const clearWishlistSearch = () => setSearch("");
    window.addEventListener("wishlistSearchClear", clearWishlistSearch);
    return () => window.removeEventListener("wishlistSearchClear", clearWishlistSearch);
  }, []);

  useEffect(() => {
    const syncSearchFromHistory = () => {
      setSearch(new URLSearchParams(window.location.search).get("q") ?? "");
    };
    window.addEventListener("popstate", syncSearchFromHistory);
    return () => window.removeEventListener("popstate", syncSearchFromHistory);
  }, []);

  return (
    <Navigation
      search={search}
      setSearch={setSearch}
      count={count}
      authenticated={authenticated}
      showSearch={
        !["/my-profile", "/contact-us", "/about-us", "/cart", "/orders"].includes(pathname) &&
        !pathname.startsWith("/order-confirmation") &&
        !pathname.startsWith("/orders/")
      }
      onSearch={() => {
        const url = new URL(window.location.href);
        const query = search.trim();
        if (!query) return;
        url.searchParams.set("q", query);
        navigateInternal(
          router,
          url.pathname + "?" + url.searchParams.toString() + (url.hash || ""),
          window.location.origin,
        );
      }}
      onSearchChange={
        pathname === "/wishlist"
          ? (value) =>
              window.dispatchEvent(new CustomEvent("wishlistSearchChange", { detail: value }))
          : undefined
      }
    />
  );
}
