import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const productInput = z.object({
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().trim().min(2).max(140),
  category: z.enum(["CLOTHING", "ACCESSORIES"]),
  price: z.number().int().min(1),
  description: z.string().trim().min(5).max(2000),
  image: z.string().url(),
  imageAlt: z.string().trim().min(2).max(200),
  label: z.string().trim().max(60).optional(),
  tone: z.string().trim().min(4).max(30),
  sizes: z.array(z.string().trim().min(1).max(16)),
  colors: z.array(z.object({ name: z.string().min(1), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), image: z.string().url().optional() })),
  productCode: z.string().trim().min(3).max(60),
  catalogueNumber: z.number().int().min(1).nullable().optional(),
  supplierSku: z.string().trim().max(100).nullable().optional(),
  mainCategory: z.string().trim().max(120).nullable().optional(),
  subCategory: z.string().trim().max(120).nullable().optional(),
  detailNote: z.string().trim().max(2000),
  active: z.boolean().default(true),
  featured: z.boolean().default(false),
  variants: z.array(z.object({
    id: z.string().min(2),
    sku: z.string().min(2),
    size: z.string().optional(),
    color: z.string().optional(),
    price: z.number().int().min(1).optional(),
    stockQuantity: z.number().int().min(0).nullable().optional(),
    availability: z.enum(["AVAILABLE", "SOLD_OUT"]).default("AVAILABLE"),
    image: z.string().url().optional(),
  })).min(1),
  gallery: z.array(z.object({ src: z.string().url(), alt: z.string().min(2) })).default([]),
});

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  try {
    const products = await prisma.product.findMany({
      include: {
        variants: { orderBy: [{ size: "asc" }, { color: "asc" }] },
        images: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });
    return Response.json({ products });
  } catch {
    return Response.json({ error: "Could not load products. Check the database." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const parsed = productInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid product data.", details: parsed.error.flatten() }, { status: 400 });

  const data = parsed.data;
  try {
    const product = await prisma.product.create({
      data: {
        id: data.slug,
        slug: data.slug,
        name: data.name,
        category: data.category,
        price: data.price,
        description: data.description,
        image: data.image,
        imageAlt: data.imageAlt,
        label: data.label,
        tone: data.tone,
        sizes: data.sizes,
        colors: data.colors as Prisma.InputJsonValue,
        productCode: data.productCode,
        catalogueNumber: data.catalogueNumber ?? null,
        supplierSku: data.supplierSku ?? null,
        mainCategory: data.mainCategory ?? null,
        subCategory: data.subCategory ?? null,
        detailNote: data.detailNote,
        active: data.active,
        featured: data.featured,
        variants: { create: data.variants },
        images: { create: data.gallery.map((image, sortOrder) => ({ ...image, sortOrder })) },
      },
      include: { variants: true, images: true },
    });
    return Response.json({ product }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create product.";
    return Response.json({ error: message }, { status: 409 });
  }
}
