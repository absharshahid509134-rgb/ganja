export type ProductCategory = "Clothing" | "Accessories";

export type ProductImage = {
  src: string;
  alt: string;
};

export type ProductOption = {
  name: string;
  hex: string;
  /** Optional colour-specific mockup. When supplied, the product gallery leads with it. */
  image?: string;
};

export type VariantAvailability = "available" | "sold-out";

export type ProductVariant = {
  id: string;
  sku: string;
  size?: string;
  color?: string;
  /** Overrides the product's base price when this variant has a different price. */
  price?: number;
  /** Optional supplier-fed quantity. Omit until real inventory data is connected. */
  stockQuantity?: number;
  availability: VariantAvailability;
  image?: string;
};

export type Product = {
  id: string;
  name: string;
  category: ProductCategory;
  price: number;
  description: string;
  image: string;
  imageAlt: string;
  gallery: ProductImage[];
  label?: string;
  tone: string;
  sizes: string[];
  colors: ProductOption[];
  variants: ProductVariant[];
  productCode: string;
  /** Original Qikink product code supplied in the master catalogue, when present. */
  supplierSku?: string;
  /** Original top-level and subcategory labels from the supplier catalogue. */
  mainCategory?: string;
  subCategory?: string;
  detailNote: string;
};

type VariantOverride = Partial<Pick<ProductVariant, "sku" | "price" | "stockQuantity" | "availability" | "image">> & {
  size?: string;
  color?: string;
};

const slugify = (value: string) =>
  value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Build one SKU-backed variant for every valid size/colour combination.
 * Override entries can set a distinct SKU, price, availability, stock quantity or image.
 * This is starter catalogue data: replace availability and SKUs with confirmed supplier data.
 */
function createVariantMatrix(
  productCode: string,
  sizes: string[],
  colors: ProductOption[],
  overrides: VariantOverride[] = [],
): ProductVariant[] {
  const sizeOptions: Array<string | undefined> = sizes.length > 0 ? sizes : [undefined];
  const colorOptions: Array<ProductOption | undefined> = colors.length > 0 ? colors : [undefined];

  return sizeOptions.flatMap((size) =>
    colorOptions.map((color) => {
      const colorName = color?.name;
      const override = overrides.find(
        (item) => (item.size ?? undefined) === size && (item.color ?? undefined) === colorName,
      );
      const suffix = [size, colorName].filter(Boolean).map((value) => slugify(value as string).toUpperCase());
      const skuSuffix = suffix.length > 0 ? suffix.join("-") : "DEFAULT";
      const id = `${productCode.toLowerCase()}-${suffix.map((part) => part.toLowerCase()).join("-") || "default"}`;

      return {
        id,
        sku: override?.sku ?? `${productCode}-${skuSuffix}`,
        ...(size ? { size } : {}),
        ...(colorName ? { color: colorName } : {}),
        ...(override?.price !== undefined ? { price: override.price } : {}),
        ...(override?.stockQuantity !== undefined ? { stockQuantity: override.stockQuantity } : {}),
        availability: override?.availability ?? "available",
        ...((override?.image ?? color?.image) ? { image: override?.image ?? color?.image } : {}),
      };
    }),
  );
}

const APPAREL_SIZES = ["S", "M", "L", "XL", "XXL"];
const NO_SIZES: string[] = [];

const HEAVYWEIGHT_TEE_COLORS: ProductOption[] = [
  { name: "Chalk", hex: "#e9e5dc" },
  { name: "Ink", hex: "#292a25" },
  { name: "Stone", hex: "#bdb8ad" },
];

const OVERSIZED_TEE_COLORS: ProductOption[] = [
  { name: "Oat", hex: "#d9d2c5" },
  { name: "Washed Black", hex: "#343430" },
  { name: "Off White", hex: "#f0eee7" },
];

const HOODIE_COLORS: ProductOption[] = [
  { name: "Marl Grey", hex: "#a9a8a2" },
  { name: "Black", hex: "#292a25" },
  { name: "Oat", hex: "#d9d2c5" },
];

const TOTE_COLORS: ProductOption[] = [
  { name: "Natural", hex: "#d7cbb5" },
  { name: "Black", hex: "#292a25" },
];

// Sample catalogue content for development. Replace product options, mockups, prices,
// SKUs and availability with approved Qikink data before accepting live orders.
export const products: Product[] = [
  {
    id: "sf-heavyweight-tee",
    name: "The Heavyweight Tee",
    category: "Clothing",
    price: 899,
    description: "A relaxed essential with a considered, substantial feel.",
    image:
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1200&q=90",
    gallery: [
      {
        src: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=1600&q=90",
        alt: "Front view of a minimal white T-shirt",
      },
      {
        src: "https://images.unsplash.com/photo-1523381210434-271e8be1f52b?auto=format&fit=crop&w=1200&q=85",
        alt: "Neutral everyday clothing laid out in a considered arrangement",
      },
    ],
    imageAlt: "Minimal white T-shirt on a neutral background",
    label: "Bestseller",
    tone: "#e9e5dc",
    sizes: APPAREL_SIZES,
    colors: HEAVYWEIGHT_TEE_COLORS,
    variants: createVariantMatrix("SFS-TEE-001", APPAREL_SIZES, HEAVYWEIGHT_TEE_COLORS, [
      // Example of variant-level pricing: remove or update this override with approved prices.
      { size: "XXL", color: "Ink", price: 949 },
    ]),
    productCode: "SFS-TEE-001",
    detailNote: "Relaxed everyday silhouette. Confirm the exact blank, fabric composition and size measurements against your Qikink catalogue before publishing.",
  },
  {
    id: "sf-studio-oversized-tee",
    name: "Studio Oversized Tee",
    category: "Clothing",
    price: 999,
    description: "An easy silhouette made for everyday rotation.",
    image:
      "https://images.unsplash.com/photo-1503341504253-dff4815485f1?auto=format&fit=crop&w=1200&q=90",
    imageAlt: "Neutral-toned oversized T-shirt styling",
    gallery: [
      {
        src: "https://images.unsplash.com/photo-1503341504253-dff4815485f1?auto=format&fit=crop&w=1600&q=90",
        alt: "Oversized neutral T-shirt in an editorial fashion photograph",
      },
      {
        src: "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1200&q=85",
        alt: "Minimal contemporary fashion styling",
      },
    ],
    label: "New",
    tone: "#dedbd3",
    sizes: APPAREL_SIZES,
    colors: OVERSIZED_TEE_COLORS,
    variants: createVariantMatrix("SFS-TEE-002", APPAREL_SIZES, OVERSIZED_TEE_COLORS),
    productCode: "SFS-TEE-002",
    detailNote: "An intentionally roomy silhouette. Confirm the exact blank, fabric composition and size measurements against your Qikink catalogue before publishing.",
  },
  {
    id: "sf-everyday-hoodie",
    name: "The Everyday Hoodie",
    category: "Clothing",
    price: 1799,
    description: "A comfortable layer with a clean, understated profile.",
    image:
      "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1200&q=90",
    imageAlt: "Neutral minimalist hoodie product styling",
    gallery: [
      {
        src: "https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=1600&q=90",
        alt: "Minimal hoodie in a neutral studio setting",
      },
      {
        src: "https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=1200&q=85",
        alt: "Close-up of understated casual clothing",
      },
    ],
    tone: "#ddd8cf",
    sizes: APPAREL_SIZES,
    colors: HOODIE_COLORS,
    variants: createVariantMatrix("SFS-HOD-001", APPAREL_SIZES, HOODIE_COLORS),
    productCode: "SFS-HOD-001",
    detailNote: "A simple layering piece. Confirm the exact blank, fabric composition and size measurements against your Qikink catalogue before publishing.",
  },
  {
    id: "sf-canvas-tote",
    name: "Daily Canvas Tote",
    category: "Accessories",
    price: 599,
    description: "A simple carry-all for the things you take everywhere.",
    image:
      "https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=1200&q=90",
    imageAlt: "Everyday canvas accessories and stationery",
    gallery: [
      {
        src: "https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=1600&q=90",
        alt: "Everyday carry accessories in a neutral setting",
      },
      {
        src: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=1200&q=85",
        alt: "Minimal everyday bag styling",
      },
    ],
    label: "Everyday essential",
    tone: "#e4e0d7",
    sizes: NO_SIZES,
    colors: TOTE_COLORS,
    variants: createVariantMatrix("SFS-ACC-001", NO_SIZES, TOTE_COLORS),
    productCode: "SFS-ACC-001",
    detailNote: "A simple everyday carry piece. Confirm dimensions, material composition and print area against your Qikink catalogue before publishing.",
  },
];

export function getProductBySlug(slug: string) {
  return products.find((product) => product.id === slug);
}

export function getVariantForSelection(
  product: Product,
  size?: string,
  color?: string,
): ProductVariant | undefined {
  return product.variants.find(
    (variant) => (variant.size ?? "") === (size ?? "") && (variant.color ?? "") === (color ?? ""),
  );
}

export function getVariantForCartLine(
  product: Product,
  selection: { variantId?: string; size?: string; color?: string },
): ProductVariant | undefined {
  if (selection.variantId) {
    const byId = product.variants.find((variant) => variant.id === selection.variantId);
    if (byId) return byId;
  }
  return getVariantForSelection(product, selection.size, selection.color);
}

export function getVariantPrice(product: Product, variant?: ProductVariant): number {
  return variant?.price ?? product.price;
}

export function isVariantAvailable(variant?: ProductVariant): boolean {
  return Boolean(
    variant &&
    variant.availability === "available" &&
    (variant.stockQuantity === undefined || variant.stockQuantity > 0),
  );
}


export function getProductStartingPrice(product: Product): number {
  return Math.min(product.price, ...product.variants.map((variant) => variant.price ?? product.price));
}

export function hasVariantPriceDifferences(product: Product): boolean {
  return product.variants.some((variant) => variant.price !== undefined && variant.price !== product.price);
}
