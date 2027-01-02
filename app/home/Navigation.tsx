"use client";
import { useState, useEffect, useRef } from "react";

import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";
import {
  BookOpen,
  Headset,
  Mail,
  Sparkles,
  X,
  Heart,
  House,
  LayoutGrid,
  LogOut,
  Menu,
  PackageCheck,
  Search,
  ShoppingCart,
  UserRound,
  UsersRound,
} from "lucide-react";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { requireAuthentication, clearAuthSession } from "@/lib/authSession";
import { assignInternalRoute, navigateInternal } from "@/lib/safeNavigation";
import { useRouter, usePathname } from "next/navigation";
import axios from "axios";
import { toast } from "react-toastify";
import {
  formatProductDisplayName,
  getCatalogProducts,
  mapCatalogListings,
  isUpcoming,
  matchesSearchText,
} from "@/lib/catalog";
import { formatDeliveryRange, formatOrderNumber } from "@/lib/deliveryDisplay";
import { Skeleton } from "@/components/ui/skeleton";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const menuHeading = "px-3 py-1.5 text-xs font-bold tracking-widest text-brand-forest uppercase";
const menuItem =
  "min-h-11 cursor-pointer gap-3 rounded-lg px-3 font-medium text-brand-charcoal motion-safe:transition-colors";

const links = [
  ["Home", "/home", House],
  ["Categories", "/categories", LayoutGrid],
  ["New Arrivals", "/home#new", Sparkles],
  ["Our Story", "/about-us", BookOpen],
  ["Contact Us", "/contact-us", Mail],
] as const;
const mobileItem = "flex w-full min-h-11 items-center gap-3 rounded-lg px-3 font-medium ";
const api = process.env.NEXT_PUBLIC_API_URL;

type SearchSuggestion = {
  id: string;
  label: string;
  href: string;
};

export function Orders({
  open,
  onOpenChange,
  onSignIn,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  onSignIn?: () => void;
}) {
  const [orders, setOrders] = useState<
    {
      id: string;
      orderNumber: string;
      status: string;
      finalAmount: string;
      orderItems?: {
        deliveryDate: string | null;
        deliverySlotName: string | null;
        deliveryStartTime: string | null;
        deliveryEndTime: string | null;
      }[];
      shipments?: {
        shipmentNumber: number;
        deliveryDate: string | null;
        deliverySlotName: string | null;
        deliveryStartTime: string | null;
        deliveryEndTime: string | null;
        items: { productName: string; quantity: number }[];
      }[];
    }[]
  >([]);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    async function load() {
      setOrders([]);
      setMessage("Loading orders...");
      try {
        const { data } = await axios.get(api + "/orders", {
          withCredentials: true,
          signal: controller.signal,
        });
        setMessage(data.data.length ? "" : "No orders yet.");
        setOrders(data.data);
      } catch (error) {
        if (controller.signal.aborted) return;
        setMessage(
          axios.isAxiosError(error) && error.response?.status === 401
            ? "Sign in to see your orders."
            : "Unable to load orders.",
        );
      }
    }
    void load();
    return () => controller.abort();
  }, [open]);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        className="w-[92vw] gap-0 bg-brand-cream text-brand-charcoal data-[side=right]:w-[92vw] data-[side=right]:sm:max-w-md"
      >
        <SheetTitle className="flex min-h-16 items-center gap-3 border-b border-brand-border px-5 text-xl font-bold text-brand-charcoal">
          <PackageCheck className="text-brand-forest" />
          My orders
        </SheetTitle>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {message && (
            <p role="status" className="py-3 text-sm text-brand-muted">
              {message}
            </p>
          )}
          {message === "Loading orders..." && (
            <div
              aria-hidden="true"
              className="h-24 rounded-2xl bg-brand-forest/5 motion-safe:animate-pulse"
            />
          )}
          {message.startsWith("Sign in") && (
            <Link
              href="/auth/login"
              onClick={(event) => {
                if (onSignIn) {
                  event.preventDefault();
                  onSignIn();
                }
              }}
              className="inline-flex min-h-11 items-center rounded-xl bg-brand-gold px-5 font-semibold"
            >
              Sign in
            </Link>
          )}
          {orders.map((o) => (
            <article
              key={o.id}
              className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm"
            >
              <p className="shop-kicker">Order number</p>
              <strong className="mt-1 block break-all text-sm">
                {formatOrderNumber(o.orderNumber)}
              </strong>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-brand-cream px-3 py-1 text-xs font-bold text-brand-forest">
                  {o.status.replaceAll("_", " ")}
                </span>
                <span className="font-bold">&#8377;{o.finalAmount}</span>
              </div>
              {o.shipments?.length ? (
                <div className="mt-3 border-t border-brand-border pt-3 text-xs text-brand-muted">
                  <p className="font-semibold text-brand-charcoal">
                    {o.shipments.length} shipment{o.shipments.length === 1 ? "" : "s"}
                  </p>
                  {o.shipments.map((shipment) => (
                    <p key={`${o.id}-${shipment.shipmentNumber}`} className="mt-1">
                      Shipment {shipment.shipmentNumber}:{" "}
                      {shipment.deliveryDate
                        ? new Date(shipment.deliveryDate).toLocaleDateString("en-IN", {
                            dateStyle: "medium",
                          })
                        : "Schedule pending"}{" "}
                      · {shipment.deliverySlotName ?? "Pending"}
                    </p>
                  ))}
                </div>
              ) : (
                o.orderItems?.some((item) => item.deliveryDate && item.deliverySlotName) && (
                  <div className="mt-3 border-t border-brand-border pt-3 text-xs text-brand-muted">
                    {o.orderItems
                      .filter((item) => item.deliveryDate && item.deliverySlotName)
                      .map((item, index) => (
                        <p key={`${o.id}-delivery-${index}`}>
                          Delivery:{" "}
                          {new Date(item.deliveryDate as string).toLocaleDateString("en-IN", {
                            dateStyle: "medium",
                            timeZone: "Asia/Kolkata",
                          })}{" "}
                          · {item.deliverySlotName} (
                          {formatDeliveryRange(item.deliveryStartTime, item.deliveryEndTime)})
                        </p>
                      ))}
                  </div>
                )
              )}
            </article>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Navigation({
  search,
  setSearch,
  count,
  authenticated,
  onSearch,
  onSearchChange,
  onClearSearch,
  onNavigateCleanup,
  showSearch = true,
}: {
  search: string;
  setSearch: (s: string) => void;
  count: number;
  authenticated: boolean;
  onSearch?: () => void;
  onSearchChange?: (value: string) => void;
  onClearSearch?: () => void;
  onNavigateCleanup?: () => void;
  showSearch?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const home = pathname === "/home";
  const [menu, setMenu] = useState<"mobile" | "desktop" | null>(null);
  const scrollToArrivals = useRef(false);
  const [newArrivals, setNewArrivals] = useState(false);
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const close = () => setMenu(null);
    desktop.addEventListener("change", close);
    return () => desktop.removeEventListener("change", close);
  }, []);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [submittedQueryState, setSubmittedQueryState] = useState<string | null>(null);
  const searchBoxRef = useRef<HTMLFormElement>(null);
  const suggestionsRequest = useRef<AbortController | null>(null);
  const suggestionsTimer = useRef<number | null>(null);
  const autocompleteVersion = useRef(0);
  const submittedQuery = useRef<string | null>(null);

  function closeSuggestions() {
    autocompleteVersion.current += 1;
    if (suggestionsTimer.current) window.clearTimeout(suggestionsTimer.current);
    suggestionsRequest.current?.abort();
    suggestionsRequest.current = null;
    setSuggestions([]);
    setSuggestionsLoading(false);
    setSuggestionsOpen(false);
    setActiveSuggestion(-1);
  }

  useEffect(() => {
    if (!showSearch || pathname === "/wishlist") {
      return;
    }

    const query = search.trim();
    if (query.length < 2) {
      return;
    }
    if (submittedQuery.current === search.trim()) {
      return;
    }

    if (suggestionsTimer.current) window.clearTimeout(suggestionsTimer.current);
    suggestionsRequest.current?.abort();
    suggestionsTimer.current = window.setTimeout(async () => {
      if (submittedQuery.current === search.trim()) return;
      const version = ++autocompleteVersion.current;
      const controller = new AbortController();
      suggestionsRequest.current = controller;
      setSuggestions([]);
      setSuggestionsLoading(true);
      setSuggestionsOpen(true);
      try {
        const response = await axios.get(`${api}/products`, {
          params: { search: search.trim() },
          signal: controller.signal,
        });
        const listings = mapCatalogListings(getCatalogProducts(response.data?.data)).filter(
          (item) => !isUpcoming(item.badges) && item.variants.some((variant) => variant.stock > 0),
        );
        const seen = new Set<string>();
        const next = listings
          .filter((item) =>
            matchesSearchText(
              [item.productName, item.subProductName, item.categoryName, ...item.badges],
              query,
            ),
          )
          .map((item): SearchSuggestion => ({
            id: item.subProductId,
            label: formatProductDisplayName(item.productName, item.subProductName),
            href: `/products/${item.productId}?subProductId=${item.subProductId}`,
          }))
          .filter((item) => !seen.has(item.id) && seen.add(item.id))
          .slice(0, 8);
        if (!controller.signal.aborted && version === autocompleteVersion.current) {
          setSuggestions(next);
          setActiveSuggestion(-1);
        }
      } catch {
        if (!controller.signal.aborted && version === autocompleteVersion.current)
          setSuggestions([]);
      } finally {
        if (!controller.signal.aborted && version === autocompleteVersion.current)
          setSuggestionsLoading(false);
      }
    }, 300);

    return () => {
      if (suggestionsTimer.current) window.clearTimeout(suggestionsTimer.current);
      suggestionsRequest.current?.abort();
      autocompleteVersion.current += 1;
    };
  }, [pathname, search, showSearch]);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!searchBoxRef.current?.contains(event.target as Node)) {
        closeSuggestions();
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  function prepareNavigation() {
    closeSuggestions();
    setSubmittedQueryState(null);
    setSearch("");
    onNavigateCleanup?.();
  }

  function clearSearch() {
    submittedQuery.current = null;
    setSubmittedQueryState(null);
    closeSuggestions();
    setSearch("");
    onSearchChange?.("");
    onClearSearch?.();

    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    const destination = url.pathname + (url.search ? url.search : "") + (url.hash || "");
    if (pathname === "/wishlist") {
      window.dispatchEvent(new Event("wishlistSearchClear"));
    }
    if (destination !== window.location.pathname + window.location.search + window.location.hash) {
      navigateInternal(router, destination, window.location.origin);
    }
  }

  function selectSuggestion(suggestion: SearchSuggestion) {
    submittedQuery.current = suggestion.label;
    setSubmittedQueryState(suggestion.label);
    closeSuggestions();
    setSearch(suggestion.label);
    navigateInternal(router, suggestion.href, window.location.origin);
  }

  async function visit(returnTo: string) {
    if (await requireAuthentication(router, { kind: "navigate", returnTo }))
      navigateInternal(router, returnTo, window.location.origin);
  }
  async function logout() {
    try {
      await axios.post(api + "/auth/logout", {}, { withCredentials: true });
      clearAuthSession();
      assignInternalRoute("/home", window.location.origin);
    } catch {
      toast.error("Unable to sign out.");
    }
  }
  const profile = "/my-profile";
  return (
    <>
      {home && (
        <div className="bg-brand-forest py-2 text-center text-xs font-semibold tracking-wide text-white">
          Cash on delivery available
        </div>
      )}
      <TooltipProvider delayDuration={250}>
        <header className="border-b border-brand-forest/10 bg-brand-cream text-brand-forest [&_button]:cursor-pointer ">
          <div className="mx-auto flex w-[calc(100%-2*clamp(1rem,3.25vw,6rem))] max-w-[104rem] items-center py-1 sm:gap-2 lg:min-h-[4.5rem]">
            <Sheet
              open={menu === "mobile"}
              onOpenChange={(open) => {
                if (open) setNewArrivals(home && window.location.hash === "#new");
                setMenu(open ? "mobile" : null);
              }}
            >
              <Tooltip label="Menu">
                <SheetTrigger
                  aria-label="Menu"
                  className="group -ml-2 grid size-11 place-items-center lg:hidden"
                >
                  <Menu
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                </SheetTrigger>
              </Tooltip>
              <SheetContent
                side="left"
                onCloseAutoFocus={(event) => {
                  // Focus restoration can undo same-page anchor scrolling.
                  if (!scrollToArrivals.current) return;
                  scrollToArrivals.current = false;
                  event.preventDefault();
                  document.getElementById("new")?.scrollIntoView();
                }}
                aria-describedby={undefined}
                showCloseButton={false}
                overlayClassName="bg-black/45 duration-200 motion-reduce:animate-none! lg:hidden"
                className="gap-0 bg-brand-cream text-brand-charcoal data-[side=left]:w-[83vw] max-w-[340px] data-[side=left]:sm:max-w-[340px] data-[side=left]:data-open:slide-in-from-left data-[side=left]:data-closed:slide-out-to-left duration-300 motion-reduce:animate-none! lg:hidden"
              >
                <div className="flex shrink-0 items-center justify-between border-b border-brand-forest/15 px-4 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2">
                  <SheetTitle>
                    <Image
                      src="/images/protein-bay-logo.jpeg"
                      alt="Protein Bay"
                      width={124}
                      height={47}
                      className="mix-blend-multiply"
                    />
                  </SheetTitle>
                  <SheetClose
                    aria-label="Close menu"
                    className="grid size-11 place-items-center rounded-lg text-brand-forest"
                  >
                    <X size={22} />
                  </SheetClose>
                </div>
                <nav
                  aria-label="Mobile navigation"
                  className="min-h-0 flex-1 divide-y divide-brand-forest/15 overflow-y-auto overscroll-contain px-3 pb-[calc(1rem+env(safe-area-inset-bottom))] [&_svg]:size-5 [&_svg]:text-brand-forest"
                >
                  {[
                    { title: "Shop", items: links.slice(0, 3) },
                    { title: "Explore", items: links.slice(3) },
                  ].map(({ title, items }) => (
                    <section key={title} className="py-2">
                      <h3 className={menuHeading}>{title}</h3>
                      {items.map(([label, href, Icon]) => (
                        <SheetClose key={href} asChild>
                          <Link
                            href={href}
                            className={mobileItem}
                            aria-current={
                              (newArrivals ? "/home#new" : pathname) === href ? "page" : undefined
                            }
                            onClick={() => {
                              prepareNavigation();
                              scrollToArrivals.current = home && href === "/home#new";
                            }}
                          >
                            <Icon />
                            {label}
                          </Link>
                        </SheetClose>
                      ))}
                    </section>
                  ))}
                  <section className="py-2">
                    <h3 className={menuHeading}>My Account</h3>
                    {!authenticated && (
                      <SheetClose asChild>
                        <Link href="/auth/login" className={mobileItem} onClick={prepareNavigation}>
                          <UserRound />
                          Sign In
                        </Link>
                      </SheetClose>
                    )}
                    {authenticated && (
                      <SheetClose asChild>
                        <Link
                          href={profile}
                          className={mobileItem}
                          aria-current={pathname === profile ? "page" : undefined}
                          onClick={prepareNavigation}
                        >
                          <UserRound />
                          My Profile
                        </Link>
                      </SheetClose>
                    )}
                    <SheetClose
                      className={mobileItem}
                      onClick={() => {
                        prepareNavigation();
                        void visit("/orders");
                      }}
                    >
                      <PackageCheck />
                      Orders
                    </SheetClose>
                    <SheetClose
                      className={mobileItem}
                      aria-current={pathname === "/wishlist" ? "page" : undefined}
                      onClick={() => {
                        prepareNavigation();
                        void visit("/wishlist");
                      }}
                    >
                      <Heart />
                      Wishlist
                    </SheetClose>
                    <SheetClose
                      className={mobileItem}
                      aria-current={pathname === "/cart" ? "page" : undefined}
                      onClick={() => {
                        prepareNavigation();
                        void visit("/cart");
                      }}
                    >
                      <ShoppingCart />
                      Cart
                    </SheetClose>
                    {authenticated && (
                      <SheetClose asChild>
                        <Link
                          href="/my-referral"
                          className={mobileItem}
                          aria-current={pathname === "/my-referral" ? "page" : undefined}
                          onClick={(event) => {
                            prepareNavigation();
                            if (!authenticated) {
                              event.preventDefault();
                              void visit("/my-referral");
                            }
                          }}
                        >
                          <UsersRound />
                          My Referrals
                        </Link>
                      </SheetClose>
                    )}
                    {authenticated && (
                      <SheetClose
                        className={mobileItem}
                        onClick={() => {
                          prepareNavigation();
                          void logout();
                        }}
                      >
                        <LogOut />
                        Sign Out
                      </SheetClose>
                    )}
                  </section>
                  <section className="py-2">
                    <h3 className={menuHeading}>Support</h3>
                    <SheetClose asChild>
                      <Link href="/contact-us" className={mobileItem} onClick={prepareNavigation}>
                        <Headset />
                        Customer Support
                      </Link>
                    </SheetClose>
                  </section>
                </nav>
              </SheetContent>
            </Sheet>
            <DropdownMenu
              modal={false}
              open={menu === "desktop"}
              onOpenChange={(open) => setMenu(open ? "desktop" : null)}
            >
              <Tooltip label="Menu">
                <DropdownMenuTrigger
                  aria-label="Menu"
                  className="group -ml-2 hidden size-11 place-items-center lg:grid"
                >
                  <Menu
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                </DropdownMenuTrigger>
              </Tooltip>
              <DropdownMenuContent
                align="start"
                sideOffset={6}
                collisionPadding={8}
                aria-label="Account and support"
                className="max-lg:hidden w-60 max-w-[calc(100vw-1rem)] rounded-[var(--brand-radius-card)] border border-brand-forest bg-brand-cream p-2 text-brand-charcoal shadow-lg shadow-brand-forest/10 ring-0 duration-200 data-closed:slide-out-to-top-2 motion-reduce:animate-none!"
              >
                <DropdownMenuGroup aria-label="Account">
                  <DropdownMenuLabel className={menuHeading}>Account</DropdownMenuLabel>
                  {authenticated ? (
                    <>
                      <DropdownMenuItem asChild className={menuItem}>
                        <Link href={profile} onClick={prepareNavigation}>
                          <UserRound className="size-[18px] text-brand-forest" />
                          My Profile
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className={menuItem}>
                        <Link href="/my-referral" onClick={prepareNavigation}>
                          <UsersRound className="size-[18px] text-brand-forest" />
                          My Referrals
                        </Link>
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem asChild className={menuItem}>
                      <Link href="/auth/login" onClick={prepareNavigation}>
                        <UserRound className="size-[18px] text-brand-forest" />
                        Sign In
                      </Link>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="mx-2 my-1.5 bg-brand-forest/15" />
                <DropdownMenuGroup aria-label="Support">
                  <DropdownMenuLabel className={menuHeading}>Support</DropdownMenuLabel>
                  <DropdownMenuItem asChild className={menuItem}>
                    <Link href="/contact-us" onClick={prepareNavigation}>
                      <Headset className="size-[18px] text-brand-forest" />
                      Customer Support
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                {authenticated && (
                  <DropdownMenuItem onSelect={logout} className={menuItem}>
                    <LogOut className="size-[18px] text-brand-forest" />
                    Sign Out
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Link
              href="/home"
              aria-label="Protein Bay home"
              className="shrink-0"
              onClick={prepareNavigation}
            >
              <Image
                src="/images/protein-bay-logo.jpeg"
                alt="Protein Bay"
                width={148}
                height={56}
                className="w-28 mix-blend-multiply sm:w-32 xl:w-36 2xl:w-40"
              />
            </Link>
            <nav
              aria-label="Primary"
              className="mx-auto hidden shrink-0 items-center gap-5 whitespace-nowrap text-base font-semibold lg:flex xl:gap-8 2xl:gap-10"
            >
              {links.map(([label, url]) => (
                <Link
                  key={url}
                  href={url}
                  aria-current={pathname === url ? "page" : undefined}
                  onClick={prepareNavigation}
                  className="flex min-h-11 items-center rounded-xl px-2 motion-safe:transition-transform motion-safe:duration-200 motion-safe:hover:scale-[1.10]"
                >
                  {label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto flex shrink-0 items-center text-sm font-semibold lg:ml-0 xl:gap-1 2xl:gap-3">
              <Tooltip label="Orders">
                <button
                  aria-label="Orders"
                  className="group hidden size-11 place-items-center lg:grid"
                  onClick={() => void visit("/orders")}
                >
                  <PackageCheck
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                </button>
              </Tooltip>
              <Tooltip label="Wishlist">
                <button
                  aria-label="Wishlist"
                  className="group grid size-11 place-items-center"
                  onClick={() => visit("/wishlist")}
                >
                  <Heart
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                </button>
              </Tooltip>
              <Tooltip label="My Profile">
                <Link
                  href={profile}
                  aria-label="My Profile"
                  className="group hidden size-11 place-items-center lg:grid"
                  onClick={(event) => {
                    if (!authenticated) {
                      event.preventDefault();
                      void visit("/my-profile");
                    }
                  }}
                >
                  <UserRound
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                </Link>
              </Tooltip>
              <Tooltip label="Cart">
                <button
                  className="group relative grid size-11 place-items-center"
                  aria-label={"Cart, " + count + " items"}
                  onClick={() => visit("/cart")}
                >
                  <ShoppingCart
                    size={22}
                    className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]"
                  />
                  {count > 0 && (
                    <span
                      key={count}
                      className="absolute top-0 right-0 rounded-full bg-brand-gold px-1.5 text-xs font-bold text-brand-charcoal motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-200"
                    >
                      {count}
                    </span>
                  )}
                </button>
              </Tooltip>
            </div>
          </div>
          {showSearch && (
            <form
              ref={searchBoxRef}
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                if (activeSuggestion >= 0 && suggestions[activeSuggestion]) {
                  selectSuggestion(suggestions[activeSuggestion]);
                  return;
                }
                submittedQuery.current = search.trim();
                setSubmittedQueryState(search.trim());
                closeSuggestions();
                const query = search.trim();
                if (!query) {
                  event.currentTarget.querySelector("input")?.focus();
                  return;
                }
                if (onSearch) onSearch();
                else {
                  window.history.replaceState(null, "", "/home?q=" + encodeURIComponent(query));
                }
              }}
              className="relative mx-auto mb-2.5 flex w-[calc(100%-2rem)] max-w-[44rem] items-center rounded-[var(--brand-radius-control)] border border-[var(--brand-border-subtle)] bg-brand-cream transition-colors lg:mb-3"
            >
              <input
                id="catalog-search"
                type="text"
                aria-label="Search products and categories"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={suggestionsOpen}
                aria-controls="catalog-search-suggestions"
                aria-activedescendant={
                  activeSuggestion >= 0 ? `catalog-suggestion-${activeSuggestion}` : undefined
                }
                placeholder="Search products and categories"
                value={search}
                onChange={(e) => {
                  const value = e.target.value;
                  if (submittedQuery.current !== null && value.trim() !== submittedQuery.current) {
                    submittedQuery.current = null;
                    setSubmittedQueryState(null);
                  }
                  if (value.trim().length < 2) closeSuggestions();
                  setSearch(value);
                  onSearchChange?.(value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "ArrowDown" && suggestions.length) {
                    event.preventDefault();
                    setActiveSuggestion((index) => (index + 1) % suggestions.length);
                  } else if (event.key === "ArrowUp" && suggestions.length) {
                    event.preventDefault();
                    setActiveSuggestion((index) =>
                      index <= 0 ? suggestions.length - 1 : index - 1,
                    );
                  } else if (event.key === "Escape") {
                    closeSuggestions();
                  }
                }}
                className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base text-brand-charcoal outline-none transition-colors placeholder:text-sm placeholder:text-brand-charcoal/70 focus:bg-white/40 sm:px-5 sm:placeholder:text-base"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={clearSearch}
                  className="mr-1 grid size-9 shrink-0 place-items-center rounded-full text-brand-forest transition-colors hover:bg-brand-forest/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-forest/30"
                >
                  <X size={16} aria-hidden />
                </button>
              )}
              <Button
                type="submit"
                aria-label="Search"
                variant="gold"
                className="-m-px ml-0 h-11 rounded-l-none rounded-r-[var(--brand-radius-control)] px-3.5 font-semibold sm:px-6"
              >
                <Search size={18} />
                <span className="hidden sm:inline">Search</span>
              </Button>
              {pathname !== "/wishlist" &&
                suggestionsOpen &&
                submittedQueryState !== search.trim() && (
                  <div
                    id="catalog-search-suggestions"
                    role="listbox"
                    className="absolute inset-x-0 top-[calc(100%+0.4rem)] z-50 overflow-hidden rounded-xl border border-brand-border bg-white p-1.5 text-left shadow-lg shadow-brand-forest/10 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-top-1 motion-safe:duration-150"
                  >
                    {suggestionsLoading && (
                      <div
                        className="space-y-3 px-3 py-3"
                        role="status"
                        aria-label="Loading search suggestions"
                      >
                        {Array.from({ length: 3 }, (_, index) => (
                          <div className="flex items-center gap-3" key={index}>
                            <Skeleton className="size-10 shrink-0 rounded-lg" />
                            <div className="min-w-0 flex-1 space-y-2">
                              <Skeleton className="h-3 w-4/5" />
                              <Skeleton className="h-2.5 w-2/5" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {!suggestionsLoading &&
                      suggestions.map((suggestion, index) => (
                        <button
                          key={suggestion.id}
                          id={`catalog-suggestion-${index}`}
                          type="button"
                          role="option"
                          aria-selected={activeSuggestion === index}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => selectSuggestion(suggestion)}
                          className={`flex min-h-11 w-full items-center rounded-lg px-3 text-sm font-medium text-brand-charcoal transition-colors ${activeSuggestion === index ? "bg-brand-cream text-brand-forest" : "hover:bg-brand-cream hover:text-brand-forest"}`}
                        >
                          <Search
                            size={15}
                            className="mr-2 shrink-0 text-brand-forest"
                            aria-hidden
                          />
                          <span className="truncate">{suggestion.label}</span>
                        </button>
                      ))}
                    {!suggestionsLoading && suggestions.length === 0 && (
                      <p className="px-3 py-3 text-sm text-brand-muted">
                        No matching products found.
                      </p>
                    )}
                  </div>
                )}
            </form>
          )}
        </header>
      </TooltipProvider>
      {home && (
        <nav
          aria-label="Shopping"
          className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-white pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-[11px] font-semibold *:flex *:min-h-11 *:flex-col *:items-center *:justify-center *:gap-1 md:hidden"
        >
          <Link
            href="/home"
            aria-current="page"
            className="text-brand-forest"
            onClick={() => {
              setSearch("");
              window.scrollTo(0, 0);
            }}
          >
            <House size={20} />
            Home
          </Link>
          <Link href="/categories">
            <LayoutGrid size={20} />
            Categories
          </Link>
          <button onClick={() => visit("/wishlist")}>
            <Heart size={20} />
            Wishlist
          </button>
          <button onClick={() => void visit("/orders")}>
            <PackageCheck size={20} />
            Orders
          </button>
          <Link href={profile}>
            <UserRound size={20} />
            Profile
          </Link>
        </nav>
      )}
    </>
  );
}
