import { z } from "zod";
import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ id: string }> };

const nullableText = (max: number) => z.string().trim().max(max).optional();
const updateSchema = z.object({
  status: z.enum(["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]).optional(),
  fulfillmentCarrier: nullableText(100),
  trackingNumber: nullableText(120),
  trackingUrl: z.union([z.string().trim().url().max(500), z.literal("")]).optional(),
  qikinkOrderId: nullableText(100),
  adminNote: nullableText(5000),
  codPaymentReceived: z.boolean().optional(),
  paymentReference: nullableText(150),
}).strict().refine((value) => Object.values(value).some((entry) => entry !== undefined), {
  message: "At least one field is required.",
});

const allowedTransitions: Record<string, string[]> = {
  PENDING: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export async function GET(request: Request, { params }: RouteContext) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const { id } = await params;
  try {
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        activities: { orderBy: { createdAt: "desc" }, take: 50 },
      },
    });
    if (!order) return Response.json({ error: "Order not found." }, { status: 404 });
    return Response.json({ order });
  } catch {
    return Response.json({ error: "Could not load order details." }, { status: 503 });
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  if (!isAdminRequest(request)) return adminUnauthorized();
  const { id } = await params;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid order update.", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.order.findUnique({ where: { id }, include: { items: true } });
      if (!existing) throw new Error("ORDER_NOT_FOUND");

      const data = parsed.data;
      const nextStatus = data.status ?? existing.status;
      const statusChanged = nextStatus !== existing.status;

      if (statusChanged && !allowedTransitions[existing.status].includes(nextStatus)) {
        throw new Error(`STATUS_TRANSITION_NOT_ALLOWED:${existing.status}:${nextStatus}`);
      }
      if (nextStatus === "CANCELLED" && existing.paymentStatus === "PAID") {
        throw new Error("PAID_ORDER_REQUIRES_REFUND");
      }
      if (data.trackingUrl && !/^https:\/\//i.test(data.trackingUrl)) {
        throw new Error("TRACKING_URL_MUST_USE_HTTPS");
      }

      const updateData: Prisma.OrderUpdateInput = {};
      if (data.status !== undefined) updateData.status = data.status;
      if (statusChanged && nextStatus === "CANCELLED" && existing.paymentStatus !== "PAID") updateData.paymentStatus = "FAILED";
      if (data.fulfillmentCarrier !== undefined) updateData.fulfillmentCarrier = data.fulfillmentCarrier || null;
      if (data.trackingNumber !== undefined) updateData.trackingNumber = data.trackingNumber || null;
      if (data.trackingUrl !== undefined) updateData.trackingUrl = data.trackingUrl || null;
      if (data.qikinkOrderId !== undefined) updateData.qikinkOrderId = data.qikinkOrderId || null;
      if (data.adminNote !== undefined) updateData.adminNote = data.adminNote || null;

      const now = new Date();
      if (data.codPaymentReceived) {
        if (existing.paymentMethod !== "COD") throw new Error("COD_PAYMENT_ONLY");
        if (existing.paymentStatus === "PAID") throw new Error("COD_ALREADY_PAID");
        if (existing.status === "CANCELLED") throw new Error("CANCELLED_ORDER_PAYMENT");
        updateData.paymentStatus = "PAID";
        updateData.paymentVerifiedAt = now;
        updateData.paymentReference = data.paymentReference || `COD-${existing.orderNumber}`;
      } else if (data.paymentReference !== undefined) {
        throw new Error("PAYMENT_REFERENCE_REQUIRES_COD_CONFIRMATION");
      }
      if (statusChanged && nextStatus === "SHIPPED") updateData.shippedAt = now;
      if (statusChanged && nextStatus === "DELIVERED") updateData.deliveredAt = now;
      if (statusChanged && nextStatus === "CANCELLED") updateData.cancelledAt = now;

      if (statusChanged && nextStatus === "CANCELLED" && existing.stockReleasedAt === null) {
        const claim = await tx.order.updateMany({
          where: { id, stockReleasedAt: null },
          data: { stockReleasedAt: now },
        });
        if (claim.count === 1) {
          for (const item of existing.items) {
            if (!item.variantId) continue;
            await tx.productVariant.updateMany({
              where: { id: item.variantId, stockQuantity: { not: null } },
              data: { stockQuantity: { increment: item.quantity } },
            });
          }
        }
      }

      await tx.order.update({ where: { id }, data: updateData });

      if (statusChanged) {
        await tx.orderActivity.create({
          data: {
            orderId: id,
            type: "STATUS_CHANGED",
            message: `Order status changed from ${existing.status} to ${nextStatus}.`,
            actor: "ADMIN",
          },
        });
      }
      const logisticsChanged =
        (data.fulfillmentCarrier !== undefined && data.fulfillmentCarrier !== (existing.fulfillmentCarrier ?? "")) ||
        (data.trackingNumber !== undefined && data.trackingNumber !== (existing.trackingNumber ?? "")) ||
        (data.trackingUrl !== undefined && data.trackingUrl !== (existing.trackingUrl ?? "")) ||
        (data.qikinkOrderId !== undefined && data.qikinkOrderId !== (existing.qikinkOrderId ?? ""));
      if (logisticsChanged) {
        await tx.orderActivity.create({
          data: { orderId: id, type: "FULFILMENT_UPDATED", message: "Shipping or fulfilment information was updated.", actor: "ADMIN" },
        });
      }
      if (data.codPaymentReceived) {
        await tx.orderActivity.create({
          data: { orderId: id, type: "COD_PAYMENT_RECEIVED", message: "Cash on Delivery payment was marked as collected by an administrator.", actor: "ADMIN" },
        });
      }
      if (data.adminNote !== undefined && data.adminNote !== (existing.adminNote ?? "")) {
        await tx.orderActivity.create({
          data: { orderId: id, type: "NOTE_UPDATED", message: "Internal order note was updated.", actor: "ADMIN" },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id },
        include: { items: true, activities: { orderBy: { createdAt: "desc" }, take: 50 } },
      });
    });
    return Response.json({ order });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update order.";
    if (message === "ORDER_NOT_FOUND") return Response.json({ error: "Order not found." }, { status: 404 });
    if (message === "PAID_ORDER_REQUIRES_REFUND") {
      return Response.json({ error: "This order has been paid. Process and confirm the refund before cancelling it." }, { status: 409 });
    }
    if (message === "COD_PAYMENT_ONLY") return Response.json({ error: "Only Cash on Delivery orders can be marked as COD collected." }, { status: 409 });
    if (message === "COD_ALREADY_PAID") return Response.json({ error: "This COD order is already marked as paid." }, { status: 409 });
    if (message === "CANCELLED_ORDER_PAYMENT") return Response.json({ error: "A cancelled order cannot be marked as paid." }, { status: 409 });
    if (message === "PAYMENT_REFERENCE_REQUIRES_COD_CONFIRMATION") return Response.json({ error: "Payment reference can only be added while confirming COD collection." }, { status: 400 });
    if (message === "TRACKING_URL_MUST_USE_HTTPS") {
      return Response.json({ error: "Tracking links must use HTTPS." }, { status: 400 });
    }
    if (message.startsWith("STATUS_TRANSITION_NOT_ALLOWED:")) {
      const [, current, next] = message.split(":");
      return Response.json({ error: `Cannot move an order from ${current} to ${next}. Check the order workflow.` }, { status: 409 });
    }
    return Response.json({ error: "Could not update order. Please retry." }, { status: 409 });
  }
}
