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
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { requireAuthentication, clearAuthSession } from "@/lib/authSession";
import { useRouter, usePathname } from "next/navigation";
import axios from "axios";
import { toast } from "react-toastify";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const menuHeading =
  "px-3 py-1.5 text-xs font-bold tracking-widest text-brand-forest uppercase";
const menuItem =
  "min-h-11 cursor-pointer gap-3 rounded-lg px-3 font-medium text-brand-charcoal motion-safe:transition-colors";

const links = [
  ["Home", "/home", House],
  ["Categories", "/categories", LayoutGrid],
  ["New Arrivals", "/home#new", Sparkles],
  ["Our Story", "/about-us", BookOpen],
  ["Contact Us", "/contact-us", Mail],
] as const;
const mobileItem =
  "flex w-full min-h-11 items-center gap-3 rounded-lg px-3 font-medium ";
const api = process.env.NEXT_PUBLIC_API_URL;

function Orders({
  open,
  onOpenChange,
  onSignIn,
}: {
  open: boolean;
  onOpenChange: (value: boolean) => void;
  onSignIn?: () => void;
}) {
  const [orders, setOrders] = useState<
    { id: string; orderNumber: string; status: string; finalAmount: string }[]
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
                {o.orderNumber}
              </strong>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-brand-cream px-3 py-1 text-xs font-bold text-brand-forest">
                  {o.status.replaceAll("_", " ")}
                </span>
                <span className="font-bold">&#8377;{o.finalAmount}</span>
              </div>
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
  showSearch = true,
}: {
  search: string;
  setSearch: (s: string) => void;
  count: number;
  authenticated: boolean;
  onSearch?: () => void;
  onSearchChange?: (value: string) => void;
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
  const [ordersOpen, setOrdersOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/home" && new URLSearchParams(window.location.search).get("orders") === "1") {
      const timer = window.setTimeout(() => setOrdersOpen(true), 0);
      router.replace("/home");
      return () => window.clearTimeout(timer);
    }
  }, [pathname, router]);

  async function visit(returnTo: string) {
    if (await requireAuthentication(router, { kind: "navigate", returnTo }))
      router.push(returnTo);
  }
  async function logout() {
    try {
      await axios.post(api + "/auth/logout", {}, { withCredentials: true });
      clearAuthSession();
      window.location.assign("/home");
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
                if (open)
                  setNewArrivals(home && window.location.hash === "#new");
                setMenu(open ? "mobile" : null);
              }}
            >
              <Tooltip label="Menu">
                <SheetTrigger
                  aria-label="Menu"
                  className="group -ml-2 grid size-11 place-items-center lg:hidden"
                >
                  <Menu size={22} className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]" />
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
                              (newArrivals ? "/home#new" : pathname) === href
                                ? "page"
                                : undefined
                            }
                            onClick={() => {
                              scrollToArrivals.current =
                                home && href === "/home#new";
                              setSearch("");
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
                        <Link href="/auth/login" className={mobileItem}>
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
                        >
                          <UserRound />
                          My Profile
                        </Link>
                      </SheetClose>
                    )}
                    <SheetClose
                      className={mobileItem}
                      onClick={() => setOrdersOpen(true)}
                    >
                      <PackageCheck />
                      Orders
                    </SheetClose>
                    <SheetClose
                      className={mobileItem}
                      aria-current={
                        pathname === "/wishlist" ? "page" : undefined
                      }
                      onClick={() => visit("/wishlist")}
                    >
                      <Heart />
                      Wishlist
                    </SheetClose>
                    <SheetClose
                      className={mobileItem}
                      aria-current={pathname === "/cart" ? "page" : undefined}
                      onClick={() => visit("/cart")}
                    >
                      <ShoppingCart />
                      Cart
                    </SheetClose>
                    {authenticated && <SheetClose asChild>
                      <Link
                        href="/my-referral"
                        className={mobileItem}
                        aria-current={
                          pathname === "/my-referral" ? "page" : undefined
                        }
                        onClick={(event) => {
                          if (!authenticated) {
                            event.preventDefault();
                            void visit("/my-referral");
                          }
                        }}
                      >
                        <UsersRound />
                        My Referrals
                      </Link>
                    </SheetClose>}
                    {authenticated && (
                      <SheetClose className={mobileItem} onClick={logout}>
                        <LogOut />
                        Sign Out
                      </SheetClose>
                    )}
                  </section>
                  <section className="py-2">
                    <h3 className={menuHeading}>Support</h3>
                    <SheetClose asChild>
                      <Link href="/contact-us" className={mobileItem}>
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
                  <Menu size={22} className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]" />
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
                  <DropdownMenuLabel className={menuHeading}>
                    Account
                  </DropdownMenuLabel>
                  {authenticated ? (
                    <>
                      <DropdownMenuItem asChild className={menuItem}>
                        <Link href={profile}>
                          <UserRound className="size-[18px] text-brand-forest" />
                          My Profile
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild className={menuItem}>
                        <Link href="/my-referral">
                          <UsersRound className="size-[18px] text-brand-forest" />
                          My Referrals
                        </Link>
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem asChild className={menuItem}>
                      <Link href="/auth/login">
                        <UserRound className="size-[18px] text-brand-forest" />
                        Sign In
                      </Link>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator className="mx-2 my-1.5 bg-brand-forest/15" />
                <DropdownMenuGroup aria-label="Support">
                  <DropdownMenuLabel className={menuHeading}>
                    Support
                  </DropdownMenuLabel>
                  <DropdownMenuItem asChild className={menuItem}>
                    <Link href="/contact-us">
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
              onClick={() => setSearch("")}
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
                  onClick={() => setSearch("")}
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
                  onClick={() => setOrdersOpen(true)}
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
                  <Heart size={22} className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]" />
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
                  <ShoppingCart size={22} className="motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:scale-[1.15]" />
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
          {showSearch && <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              const query = search.trim();
              if (!query) {
                event.currentTarget.querySelector("input")?.focus();
                return;
              }
              if (onSearch) onSearch();
              else {
                window.history.replaceState(
                  null,
                  "",
                  "/home?q=" + encodeURIComponent(query),
                );
              }
            }}
            className="mx-auto flex w-[calc(100%-2rem)] mb-2.5 max-w-[44rem] items-center rounded-[var(--brand-radius-control)] border border-[var(--brand-border-subtle)] bg-brand-cream transition-colors lg:mb-3"
          >
            <input
              id="catalog-search"
              type="search"
              aria-label="Search products and categories"
              placeholder="Search products and categories"
              value={search}
              onChange={(e) => {
                const value = e.target.value;
                setSearch(value);
                onSearchChange?.(value);
              }}
              className="h-11 min-w-0 flex-1 bg-transparent px-3 text-base text-brand-charcoal placeholder:text-sm placeholder:text-brand-charcoal/70 sm:px-5 sm:placeholder:text-base"
            />
            <Button
              type="submit"
              aria-label="Search"
              variant="gold"
              className="-m-px ml-0 h-11 rounded-l-none rounded-r-[var(--brand-radius-control)] px-3.5 font-semibold sm:px-6"
            >
              <Search size={18} />
              <span className="hidden sm:inline">Search</span>
            </Button>
          </form>}
        </header>
      </TooltipProvider>
      <Orders
        open={ordersOpen}
        onOpenChange={setOrdersOpen}
        onSignIn={() => void visit("/home?orders=1")}
      />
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
          <button onClick={() => setOrdersOpen(true)}>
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
