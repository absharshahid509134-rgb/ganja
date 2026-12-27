import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const variantInput = z.object({
  id: z.string().min(2).optional(),
  sku: z.string().trim().min(2).max(120),
  size: z.string().trim().max(24).nullable().optional(),
  color: z.string().trim().max(60).nullable().optional(),
  price: z.number().int().min(1).nullable().optional(),
  stockQuantity: z.number().int().min(0).nullable().optional(),
  availability: z.enum(["AVAILABLE", "SOLD_OUT"]).default("SOLD_OUT"),
  image: z.string().max(2000).nullable().optional(),
});

const updateSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  price: z.number().int().min(1).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
  detailNote: z.string().trim().max(2000).optional(),
  productCode: z.string().trim().min(3).max(60).optional(),
  supplierSku: z.string().trim().max(100).nullable().optional(),
  catalogueNumber: z.number().int().min(1).nullable().optional(),
  mainCategory: z.string().trim().max(120).nullable().optional(),
  subCategory: z.string().trim().max(120).nullable().optional(),
  image: z.string().trim().min(1).max(2000).optional(),
  imageAlt: z.string().trim().min(2).max(200).optional(),
  tone: z.string().trim().min(4).max(30).optional(),
  sizes: z.array(z.string().trim().min(1).max(24)).optional(),
  colors: z.array(z.object({
    name: z.string().trim().min(1).max(60),
    hex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    image: z.string().url().optional(),
  })).optional(),
  variants: z.array(variantInput).optional(),
  gallery: z.array(z.object({ src: z.string().url(), alt: z.string().trim().min(2).max(200) })).optional(),
});

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return Response.json({ error: "Invalid or empty update.", details: parsed.success ? undefined : parsed.error.flatten() }, { status: 400 });
  }

  try {
    const current = await prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!current) return Response.json({ error: "Product not found." }, { status: 404 });

    const data = parsed.data;
    if (data.active === true) {
      const finalPrice = data.price ?? current.price;
      const finalImage = data.image ?? current.image;
      const finalVariants = data.variants ?? current.variants;
      const hasAvailableVariant = finalVariants.some((variant) =>
        variant.availability === "AVAILABLE" && (variant.stockQuantity === null || variant.stockQuantity === undefined || variant.stockQuantity > 0),
      );
      if (finalPrice <= 0) {
        return Response.json({ error: "Add a retail price before publishing this product." }, { status: 409 });
      }
      if (finalImage.includes("product-placeholder")) {
        return Response.json({ error: "Add a real product image before publishing this product." }, { status: 409 });
      }
      if (!hasAvailableVariant) {
        return Response.json({ error: "Add at least one available size/colour variant before publishing this product." }, { status: 409 });
      }
    }

    const { variants, gallery, colors, ...productData } = data;
    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          ...productData,
          ...(colors !== undefined ? { colors: colors as Prisma.InputJsonValue } : {}),
        },
      });

      if (variants !== undefined) {
        await tx.productVariant.deleteMany({ where: { productId: id } });
        if (variants.length) {
          await tx.productVariant.createMany({
            data: variants.map((variant) => ({
              id: variant.id ?? crypto.randomUUID(),
              productId: id,
              sku: variant.sku,
              size: variant.size ?? null,
              color: variant.color ?? null,
              price: variant.price ?? null,
              stockQuantity: variant.stockQuantity ?? null,
              availability: variant.availability,
              image: variant.image ?? null,
            })),
          });
        }
      }

      if (gallery !== undefined) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        if (gallery.length) {
          await tx.productImage.createMany({
            data: gallery.map((image, sortOrder) => ({ productId: id, ...image, sortOrder })),
          });
        }
      }
    });

    const product = await prisma.product.findUnique({
      where: { id },
      include: { variants: true, images: { orderBy: { sortOrder: "asc" } } },
    });
    return Response.json({ product });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update product.";
    return Response.json({ error: message }, { status: 409 });
  }
}
