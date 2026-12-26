"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { checkAuthSession } from "@/lib/authSession";
import { getCartCount } from "@/lib/cartApi";
import { Navigation } from "./home/Navigation";

export default function Navbar() {
  const pathname = usePathname();
  // Home supplies the same header with its live cart and catalogue state.
  if (["/", "/home", "/auth/login", "/auth/signup"].includes(pathname))
    return null;
  return <PortalNavigation key={pathname} />;
}

function PortalNavigation() {
  const pathname = usePathname();
  const [authenticated, setAuthenticated] = useState(false);
  const [count, setCount] = useState(0);
  const [search, setSearch] = useState("");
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
    return () => {
      request++;
      window.removeEventListener("cartUpdated", refresh);
      window.removeEventListener("authChanged", refresh);
    };
  }, []);

  useEffect(() => {
    const clearWishlistSearch = () => setSearch("");
    window.addEventListener("wishlistSearchClear", clearWishlistSearch);
    return () => window.removeEventListener("wishlistSearchClear", clearWishlistSearch);
  }, []);

  return (
    <Navigation
      search={search}
      setSearch={setSearch}
      count={count}
      authenticated={authenticated}
      showSearch={!(["/my-profile", "/contact-us", "/about-us"].includes(pathname))}
      onSearch={() => {
        if (pathname === "/wishlist") return;
        router.push("/home?q=" + encodeURIComponent(search.trim()));
      }}
      onSearchChange={pathname === "/wishlist"
        ? (value) => window.dispatchEvent(new CustomEvent("wishlistSearchChange", { detail: value }))
        : undefined}
    />
  );
}
