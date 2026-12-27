import { z } from "zod";
import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  price: z.number().int().min(1).optional(),
  description: z.string().trim().min(5).max(2000).optional(),
  active: z.boolean().optional(),
  featured: z.boolean().optional(),
  detailNote: z.string().trim().max(2000).optional(),
});

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return Response.json({ error: "Invalid or empty update." }, { status: 400 });
  }

  try {
    await prisma.product.update({ where: { id }, data: parsed.data });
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
