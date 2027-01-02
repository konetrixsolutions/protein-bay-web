export interface CatalogCategory {
  id: string;
  name: string;
}

export interface CatalogPackageVariant {
  id: string;
  name: string;
  packageSize: number;
  packageUnit: "g" | "kg";
  weightInGrams: number;
  sku: string | null;
  price: number | string;
  mrp: number | string;
  stock: number;
  isActive: boolean;
  isDefault: boolean;
}

export interface CatalogSubProduct {
  id: string;
  productId: string;
  name: string;
  description: string | null;
  shortDescription: string | null;
  ingredients: unknown;
  nutritionFacts: unknown;
  howToUse: unknown;
  benefits: unknown;
  tags: unknown;
  imageUrls: unknown;
  badges: unknown;
  storageInformation: string | null;
  rating: number | string;
  reviewCount: number;
  isActive: boolean;
  createdAt: string;
  productVariants: CatalogPackageVariant[];
}

export interface CatalogProduct {
  createdAt: string;
  id: string;
  name: string;
  categoryId: string;
  category: CatalogCategory;
  subProducts: CatalogSubProduct[];
}

export interface CatalogListingItem {
  productCreatedAt?: string;
  id: string;
  productId: string;
  productName: string;
  subProductId: string;
  subProductName: string;
  displayName: string;
  categoryId: string;
  categoryName: string;
  description: string;
  imageUrls: string[];
  rating: number;
  reviewCount: number;
  badges: string[];
  variants: CatalogPackageVariant[];
  createdAt: string;
}

export interface ProductCardData extends CatalogListingItem {
  variantId: string | null;
  variantName: string;
  packageSizeLabel: string;
  price: number;
  mrp: number;
  stock: number;
  isAvailable: boolean;
  image: string;
  badge?: string;
}

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const imageList = (value: unknown): string[] =>
  stringList(value)
    .map((url) => url.trim())
    .filter(Boolean);

export const formatProductDisplayName = (productName: string, subProductName: string) => {
  const parent = productName.trim();
  const subProduct = subProductName.trim();
  if (!subProduct) return parent;
  if (subProduct.toLocaleLowerCase().includes(parent.toLocaleLowerCase())) return subProduct;
  return `${parent} - ${subProduct}`;
};

export const getCatalogProducts = (value: unknown): CatalogProduct[] => {
  const records = Array.isArray(value)
    ? value
    : value &&
        typeof value === "object" &&
        Array.isArray((value as { products?: unknown }).products)
      ? (value as { products: unknown[] }).products
      : value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items)
        ? (value as { items: unknown[] }).items
        : [];

  return records.filter((item): item is CatalogProduct =>
    Boolean(
      item && typeof item === "object" && "id" in item && "name" in item && "subProducts" in item,
    ),
  );
};

export const mapCatalogListings = (products: CatalogProduct[]): CatalogListingItem[] =>
  products.flatMap((product) =>
    (product.subProducts ?? [])
      .filter((subProduct) => subProduct.isActive)
      .map((subProduct) => ({
        id: subProduct.id,
        productId: product.id,
        productCreatedAt: product.createdAt,
        productName: product.name,
        subProductId: subProduct.id,
        subProductName: subProduct.name,
        displayName: formatProductDisplayName(product.name, subProduct.name),
        categoryId: product.categoryId,
        categoryName: product.category?.name ?? "",
        description: subProduct.shortDescription ?? subProduct.description ?? "",
        imageUrls: imageList(subProduct.imageUrls),
        rating: Number(subProduct.rating ?? 0),
        reviewCount: subProduct.reviewCount ?? 0,
        badges: stringList(subProduct.badges),
        variants: (subProduct.productVariants ?? []).filter((variant) => variant.isActive),
        createdAt: subProduct.createdAt,
      }))
      .filter((item) => item.variants.length > 0),
  );

export const getPreferredVariant = (variants: CatalogPackageVariant[]) =>
  variants.find((variant) => variant.isDefault) ?? variants[0] ?? null;

export const getAvailableVariant = (variants: CatalogPackageVariant[]) =>
  variants.find((variant) => variant.isDefault && variant.stock > 0) ??
  variants.find((variant) => variant.stock > 0) ??
  getPreferredVariant(variants);

export function formatGrams(grams: number) {
  return grams >= 1000 ? `${grams / 1000} kg` : `${grams} g`;
}

export const formatPackageSize = (variant: CatalogPackageVariant) =>
  formatGrams(variant.packageSize * (variant.packageUnit === "kg" ? 1000 : 1));

export const normalizeSearchText = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .toLocaleLowerCase()
    .trim();

export const normalizeSearchToken = (token: string) => {
  if (token.endsWith("ies") && token.length > 4) return token.slice(0, -1);
  if (
    token.endsWith("ches") ||
    token.endsWith("shes") ||
    token.endsWith("xes") ||
    token.endsWith("zes") ||
    token.endsWith("ses")
  ) {
    return token.slice(0, -2);
  }
  if (token.endsWith("s") && token.length > 3) return token.slice(0, -1);
  return token;
};

export const searchTokens = (value: string) =>
  normalizeSearchText(value).split(/\s+/).filter(Boolean).map(normalizeSearchToken);

export const searchTokenAlternatives = (token: string) => {
  const alternatives = new Set([token]);
  if (token.endsWith("ie")) alternatives.add(token.slice(0, -2) + "y");
  if (token.endsWith("y") && token.length > 2) alternatives.add(token.slice(0, -1) + "ies");
  return [...alternatives];
};

export const matchesSearchText = (fields: string[], query: string) => {
  const tokens = searchTokens(query);
  const normalizedFields = fields.map(normalizeSearchText);
  return tokens.every((token) =>
    searchTokenAlternatives(token).some((alternative) =>
      normalizedFields.some((field) => field.includes(alternative)),
    ),
  );
};

export const isUpcoming = (badges: unknown) =>
  stringList(badges).some((badge) => /^upcoming$/i.test(badge.trim()));

export const mapProductCards = (products: CatalogProduct[]): ProductCardData[] =>
  mapCatalogListings(products).map((item) => {
    const variant = getAvailableVariant(item.variants);
    const price = Number(variant?.price ?? 0);
    return {
      ...item,
      variantId: variant?.id ?? null,
      variantName: variant?.name ?? "",
      packageSizeLabel: variant ? formatPackageSize(variant) : "",
      price,
      mrp: Number(variant?.mrp ?? price),
      stock: variant?.stock ?? 0,
      isAvailable: Boolean(variant && variant.stock > 0),
      image: item.imageUrls[0] ?? "/images/cookie.jpg",
      badge: item.badges[0],
    };
  });

export const collections = [
  { key: "best-sellers", title: "Best Sellers" },
  { key: "new", title: "New Arrivals" },
  { key: "upcoming", title: "Upcoming" },
] as const;

export type CollectionKey = (typeof collections)[number]["key"];

export function collectionProducts<T extends ProductCardData>(
  products: T[],
  key: CollectionKey,
): T[] {
  const created = (item: T) => Date.parse(item.productCreatedAt ?? item.createdAt);
  const upcoming = (item: T) => isUpcoming(item.badges);
  if (key === "upcoming") return products.filter((item) => upcoming(item) && !item.isAvailable);

  const available = products.filter((item) => item.isAvailable && !upcoming(item));
  if (key === "best-sellers") {
    return available.filter((item) =>
      item.badges.some((badge) => /^best[ -]?seller$/i.test(badge.trim())),
    );
  }
  return available
    .filter((item) => Number.isFinite(created(item)))
    .sort((a, b) => created(b) - created(a));
}
