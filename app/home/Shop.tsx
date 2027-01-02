import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef, useId } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, PackageOpen, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WishlistButton } from "@/components/storefront/wishlist-button";
import { formatPackageSize, type CollectionKey, type ProductCardData } from "@/lib/catalog";

const imageBaseUrl = process.env.NEXT_PUBLIC_IMAGE_BASE_URL || "https://cdn-dev.proteinbay.in";
const imageHost = (() => {
  try {
    return new URL(imageBaseUrl).hostname;
  } catch {
    return "cdn-dev.proteinbay.in";
  }
})();

export function Photo({ src, sizes }: { src?: string; sizes: string }) {
  const [broken, setBroken] = useState<string>();
  if (
    !src ||
    broken === src ||
    !(
      /^\/images\/[a-z0-9_-]+\/[a-z0-9_-]+\.jpg$/i.test(src) ||
      (() => {
        try {
          const imageUrl = new URL(src);
          return (
            imageUrl.protocol === "https:" &&
            imageUrl.hostname === imageHost &&
            /^\/(products|categories)\//.test(imageUrl.pathname)
          );
        } catch {
          return false;
        }
      })()
    )
  )
    return (
      <span className="absolute inset-0 grid place-items-center bg-brand-cream text-brand-forest/50">
        <PackageOpen aria-hidden size={42} />
      </span>
    );
  return (
    <Image
      fill
      alt=""
      src={src}
      sizes={sizes}
      onError={() => setBroken(src)}
      className="pb-card-image object-cover"
    />
  );
}

type Actions = {
  saved: Map<string, string>;
  quantities: Record<string, number>;
  busy: boolean;
  wishlist: (item: ProductCardData) => void;
  change: (item: ProductCardData, quantity: number, mode?: "add" | "set") => void;
};

function Product({
  item,
  actions,
  compactSpacing = false,
}: {
  item: ProductCardData;
  actions: Actions;
  compactSpacing?: boolean;
}) {
  const [selection, select] = useState(item.variantId);
  const variant = item.variants.find((v) => v.id === selection) ?? item.variants[0];
  const { id, stock } = variant;
  const price = Number(variant.price);
  const quantity = actions.quantities[id] ?? 0;
  const saved = actions.saved.has(item.subProductId);
  const isUpcoming = item.badges.some((badge) => /^upcoming$/i.test(badge.trim()));
  const current = {
    ...item,
    variantId: id,
    variantName: variant.name,
    packageSizeLabel: formatPackageSize(variant),
    price,
    mrp: Number(variant.mrp),
    stock,
    isAvailable: stock > 0,
  };
  const href = "/products/" + item.productId + "?subProductId=" + item.subProductId;
  return (
    <article className="group pb-product-card flex min-w-0 flex-col overflow-hidden rounded-2xl border border-brand-forest/10 bg-white shadow-sm">
      <div className="relative aspect-square overflow-hidden">
        <Link
          href={href}
          aria-label={item.productName + " " + item.subProductName}
          className="absolute inset-0"
        >
          <Photo
            src={item.imageUrls[0]}
            sizes="(min-width:1440px) 320px, (min-width:1024px) 25vw, (min-width:640px) 33vw, 52vw"
          />
        </Link>
        <WishlistButton
          active={saved}
          disabled={actions.busy}
          label={"Save " + item.productName + " " + formatPackageSize(variant)}
          onClick={() => actions.wishlist(current)}
          className="absolute top-2 right-2"
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3 md:p-4">
        <Link
          href={href}
          className={`${compactSpacing ? "" : "mb-auto "}font-bold leading-tight [overflow-wrap:anywhere] md:text-lg`}
        >
          {item.displayName}
        </Link>
        <div
          className="flex flex-wrap gap-1.5"
          aria-label={"Package sizes for " + item.productName}
        >
          {item.variants.map((v) => (
            <button
              key={v.id}
              type="button"
              disabled={v.stock <= 0 || actions.busy}
              aria-pressed={id === v.id}
              onClick={() => select(v.id)}
              className={`pb-variant-control min-h-9 rounded-lg border-2 px-2.5 text-xs font-semibold ${id === v.id ? "border-brand-gold bg-brand-cream text-brand-forest" : "border-brand-border bg-white text-brand-charcoal"} disabled:cursor-not-allowed disabled:opacity-45`}
            >
              {formatPackageSize(v)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 text-lg font-bold">
          ₹{price}
          {Number(variant.mrp) > price && (
            <del className="text-sm font-normal text-brand-charcoal/75">₹{variant.mrp}</del>
          )}
        </div>
        {isUpcoming ? null : quantity ? (
          <div className="flex h-11 items-center justify-between rounded-xl border border-brand-gold/50 bg-brand-cream px-1">
            <button
              className="grid size-10 place-items-center text-lg font-bold text-brand-forest"
              disabled={actions.busy}
              aria-label="Decrease quantity"
              onClick={() => actions.change(current, quantity - 1)}
            >
              <Minus size={16} />
            </button>
            <span className="min-w-8 text-center text-base font-bold text-brand-charcoal">
              {quantity}
            </span>
            <button
              className="grid size-10 place-items-center text-lg font-bold text-brand-forest disabled:opacity-40"
              disabled={actions.busy || quantity >= stock}
              aria-label="Increase quantity"
              onClick={() => actions.change(current, quantity + 1)}
            >
              <Plus size={16} />
            </button>
          </div>
        ) : (
          <Button
            variant="gold"
            className="h-11 w-full px-1 font-bold"
            disabled={actions.busy || !stock}
            onClick={() => actions.change(current, 1, "add")}
          >
            Add to cart
          </Button>
        )}
      </div>
    </article>
  );
}

export function Collection({
  title,
  collection,
  carousel = true,
  items,
  actions,
}: {
  title: string;
  collection?: CollectionKey;
  carousel?: boolean;
  items: ProductCardData[];
  actions: Actions;
}) {
  const track = useRef<HTMLDivElement>(null);
  const id = useId();
  const [edges, setEdges] = useState({ prev: false, next: false });

  useEffect(() => {
    const row = track.current;
    if (!row || !carousel) return;
    function update() {
      if (!row) return;
      const prev = row.scrollLeft > 1;
      const next = row.scrollWidth - row.clientWidth - row.scrollLeft > 1;
      setEdges((old) => (old.prev === prev && old.next === next ? old : { prev, next }));
    }
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    row.addEventListener("scroll", update, { passive: true });
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [carousel, items.length]);

  function move(direction: number) {
    const row = track.current;
    if (!row || row.children.length < 2) return;
    const step =
      row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    row.scrollBy({
      left:
        direction *
        step *
        Math.max(
          1,
          Math.floor(
            (row.clientWidth + step - row.children[0].getBoundingClientRect().width + 1) / step,
          ),
        ),
    });
  }

  return (
    <section id={collection} className="reveal min-w-0" aria-label={title}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="mr-auto">{title}</h2>
        {(edges.prev || edges.next) && (
          <div className="hidden gap-2 sm:flex">
            <button
              className="rail-control"
              aria-label={"Previous " + title}
              aria-controls={id}
              disabled={!edges.prev}
              onClick={() => move(-1)}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              className="rail-control"
              aria-label={"Next " + title}
              aria-controls={id}
              disabled={!edges.next}
              onClick={() => move(1)}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        )}
        {collection !== "upcoming" && (
          <Link
            href={collection ? "/categories?collection=" + collection : "/categories"}
            aria-label={"View all " + title}
            className="flex min-h-11 shrink-0 items-center text-sm font-bold text-brand-forest"
          >
            View All <ArrowUpRight size={17} />
          </Link>
        )}
      </div>
      <div
        id={id}
        ref={track}
        tabIndex={carousel ? 0 : undefined}
        className={
          carousel
            ? "product-rail"
            : "grid grid-cols-2 gap-3 sm:grid-cols-3 md:gap-5 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
        }
      >
        {items.map((item) => (
          <Product
            key={item.id}
            item={item}
            actions={actions}
            compactSpacing={collection === "best-sellers"}
          />
        ))}
      </div>
    </section>
  );
}
