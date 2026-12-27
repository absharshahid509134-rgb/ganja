import "dotenv/config";
import type { Prisma } from "../generated/prisma/client";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { masterCatalogue } from "../data/master-catalogue";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const sampleProductIds = [
  "sf-heavyweight-tee",
  "sf-studio-oversized-tee",
  "sf-everyday-hoodie",
  "sf-canvas-tote",
];

async function main() {
  // Remove the four earlier demo products. Their order-item snapshots remain intact
  // because the Product -> OrderItem relation uses SetNull on deletion.
  await prisma.product.deleteMany({ where: { id: { in: sampleProductIds } } });

  for (const item of masterCatalogue) {
    const draftDescription = "Catalogue item imported from the supplied Qikink master list. Add product details before publishing.";
    const draftDetailNote = "Draft listing. Confirm the supplier code, product mockups, retail price, available sizes, colours and variant-level SKUs before publishing.";

    await prisma.product.upsert({
      where: { id: item.id },
      create: {
        id: item.id,
        slug: item.slug,
        name: item.name,
        category: item.category,
        price: 0,
        description: draftDescription,
        image: "/images/product-placeholder.svg",
        imageAlt: `${item.name} — product image not added yet`,
        tone: "#e8e5df",
        sizes: [],
        colors: [] as Prisma.InputJsonValue,
        productCode: item.productCode,
        catalogueNumber: item.sourceNumber,
        supplierSku: item.supplierSku,
        mainCategory: item.mainCategory,
        subCategory: item.subCategory,
        detailNote: draftDetailNote,
        active: false,
        featured: false,
      },
      update: {
        name: item.name,
        category: item.category,
        productCode: item.productCode,
        catalogueNumber: item.sourceNumber,
        supplierSku: item.supplierSku,
        mainCategory: item.mainCategory,
        subCategory: item.subCategory,
        // Re-running the import refreshes catalogue metadata but does not overwrite
        // retail prices, imagery, variants or visibility after an admin has configured them.
      },
    });
  }

  const withSupplierSku = masterCatalogue.filter((item) => item.supplierSku).length;
  console.info(
    `Imported ${masterCatalogue.length} catalogue products (${withSupplierSku} with supplier codes, ${masterCatalogue.length - withSupplierSku} without). All new listings remain hidden drafts until merchandised.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
