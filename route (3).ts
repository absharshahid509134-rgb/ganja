import { z } from "zod";
import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };
const updateSchema = z.object({
  status: z.enum(["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  paymentStatus: z.enum(["PENDING", "PAID", "FAILED", "REFUNDED"]).optional(),
  qikinkOrderId: z.string().trim().max(100).optional(),
  paymentReference: z.string().trim().max(150).optional(),
});

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) {
    return Response.json({ error: "Invalid or empty update." }, { status: 400 });
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id }, include: { items: true } });
      if (!existing) throw new Error("Order not found.");

      const releasingInventory =
        (parsed.data.status === "CANCELLED" || parsed.data.paymentStatus === "FAILED") &&
        existing.stockReleasedAt === null;
      if (releasingInventory) {
        for (const item of existing.items) {
          if (!item.variantId) continue;
          await tx.productVariant.updateMany({
            where: { id: item.variantId, stockQuantity: { not: null } },
            data: { stockQuantity: { increment: item.quantity } },
          });
        }
      }

      return tx.order.update({
        where: { id },
        data: { ...parsed.data, ...(releasingInventory ? { stockReleasedAt: new Date() } : {}) },
        include: { items: true },
      });
    });
    return Response.json({ order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update order.";
    return Response.json({ error: message }, { status: message === "Order not found." ? 404 : 409 });
  }
}
