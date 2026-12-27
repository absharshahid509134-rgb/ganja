import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { products as sampleProducts, type Product, type ProductOption } from "@/lib/products";

const productInclude = {
  images: { orderBy: { sortOrder: "asc" as const } },
  variants: { orderBy: [{ size: "asc" as const }, { color: "asc" as const }] },
};

function toStorefrontProduct(record: Prisma.ProductGetPayload<{ include: typeof productInclude }>): Product {
  const colors = Array.isArray(record.colors)
    ? (record.colors as unknown as ProductOption[])
    : [];
  const gallery = record.images.map((image) => ({ src: image.src, alt: image.alt }));

  return {
    id: record.id,
    name: record.name,
    category: record.category === "CLOTHING" ? "Clothing" : "Accessories",
    price: record.price,
    description: record.description,
    image: record.image,
    imageAlt: record.imageAlt,
    gallery: gallery.length ? gallery : [{ src: record.image, alt: record.imageAlt }],
    ...(record.label ? { label: record.label } : {}),
    tone: record.tone,
    sizes: record.sizes,
    colors,
    variants: record.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      ...(variant.size ? { size: variant.size } : {}),
      ...(variant.color ? { color: variant.color } : {}),
      ...(variant.price !== null ? { price: variant.price } : {}),
      ...(variant.stockQuantity !== null ? { stockQuantity: variant.stockQuantity } : {}),
      availability: variant.availability === "AVAILABLE" ? "available" : "sold-out",
      ...(variant.image ? { image: variant.image } : {}),
    })),
    productCode: record.productCode,
    ...(record.supplierSku ? { supplierSku: record.supplierSku } : {}),
    ...(record.mainCategory ? { mainCategory: record.mainCategory } : {}),
    ...(record.subCategory ? { subCategory: record.subCategory } : {}),
    detailNote: record.detailNote,
  };
}

export async function getCatalogFromDatabase(): Promise<Product[]> {
  try {
    const records = await prisma.product.findMany({
      where: { active: true },
      include: productInclude,
      orderBy: [{ featured: "desc" }, { createdAt: "asc" }],
    });
    return records.map(toStorefrontProduct);
  } catch (error) {
    // Keep the design preview usable before DATABASE_URL and migrations are configured.
    console.warn("Database catalogue unavailable; using sample catalogue.", error);
    return sampleProducts;
  }
}

export async function getProductFromDatabase(slug: string): Promise<Product | undefined> {
  try {
    const record = await prisma.product.findFirst({
      where: { slug, active: true },
      include: productInclude,
    });
    return record ? toStorefrontProduct(record) : undefined;
  } catch (error) {
    console.warn("Database product lookup unavailable; using sample catalogue.", error);
    return sampleProducts.find((product) => product.id === slug);
  }
}
