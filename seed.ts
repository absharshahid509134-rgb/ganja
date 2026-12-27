import "dotenv/config";
import type { Prisma } from "../generated/prisma/client";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { products } from "../lib/products";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  for (const item of products) {
    await prisma.product.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        slug: item.id,
        name: item.name,
        category: item.category === "Clothing" ? "CLOTHING" : "ACCESSORIES",
        price: item.price,
        description: item.description,
        image: item.image,
        imageAlt: item.imageAlt,
        label: item.label,
        tone: item.tone,
        sizes: item.sizes,
        colors: item.colors as Prisma.InputJsonValue,
        productCode: item.productCode,
        detailNote: item.detailNote,
        active: true,
        featured: item.label === "Bestseller",
      },
      update: {
        name: item.name,
        category: item.category === "Clothing" ? "CLOTHING" : "ACCESSORIES",
        price: item.price,
        description: item.description,
        image: item.image,
        imageAlt: item.imageAlt,
        label: item.label,
        tone: item.tone,
        sizes: item.sizes,
        colors: item.colors as Prisma.InputJsonValue,
        productCode: item.productCode,
        detailNote: item.detailNote,
      },
    });

    for (const [index, image] of item.gallery.entries()) {
      await prisma.productImage.upsert({
        where: { id: `${item.id}-image-${index + 1}` },
        create: {
          id: `${item.id}-image-${index + 1}`,
          productId: item.id,
          src: image.src,
          alt: image.alt,
          sortOrder: index,
        },
        update: { src: image.src, alt: image.alt, sortOrder: index },
      });
    }

    for (const variant of item.variants) {
      await prisma.productVariant.upsert({
        where: { id: variant.id },
        create: {
          id: variant.id,
          productId: item.id,
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          price: variant.price,
          stockQuantity: variant.stockQuantity,
          availability: variant.availability === "available" ? "AVAILABLE" : "SOLD_OUT",
          image: variant.image,
        },
        update: {
          sku: variant.sku,
          size: variant.size,
          color: variant.color,
          price: variant.price,
          stockQuantity: variant.stockQuantity,
          availability: variant.availability === "available" ? "AVAILABLE" : "SOLD_OUT",
          image: variant.image,
        },
      });
    }
  }

  console.info(`Seeded ${products.length} products and ${products.reduce((sum, item) => sum + item.variants.length, 0)} variants.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
