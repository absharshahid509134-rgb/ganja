import { randomUUID } from "node:crypto";
import { VariantAvailability } from "@/generated/prisma/client";
import type { PaymentMethod, Prisma } from "@/generated/prisma/client";
import type { CheckoutInput } from "@/lib/checkout-schema";
import { prisma } from "@/lib/prisma";

function readNonNegativeAmount(raw: string | undefined, fallback: number) {
  const parsed = Number(raw ?? fallback);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

export async function createPendingOrder(input: CheckoutInput) {
  return prisma.$transaction(async (tx) => {
    const email = input.customer.email.toLowerCase();
    const customer = await tx.customer.upsert({
      where: { email },
      create: {
        email,
        fullName: input.customer.fullName,
        phone: input.customer.phone,
      },
      update: {
        fullName: input.customer.fullName,
        phone: input.customer.phone,
      },
    });

    const orderItems: Prisma.OrderItemCreateWithoutOrderInput[] = [];
    let subtotal = 0;

    for (const requested of input.items) {
      const variant = await tx.productVariant.findUnique({
        where: { id: requested.variantId },
        include: { product: true },
      });

      if (
        !variant ||
        variant.productId !== requested.productId ||
        !variant.product.active ||
        variant.availability !== VariantAvailability.AVAILABLE
      ) {
        throw new Error("A selected product option is no longer available. Refresh your bag and try again.");
      }

      if (variant.stockQuantity !== null) {
        const reservation = await tx.productVariant.updateMany({
          where: {
            id: variant.id,
            availability: VariantAvailability.AVAILABLE,
            stockQuantity: { gte: requested.quantity },
          },
          data: { stockQuantity: { decrement: requested.quantity } },
        });
        if (reservation.count !== 1) {
          throw new Error(`${variant.sku} does not have enough stock for this quantity.`);
        }
      }

      const unitPrice = variant.price ?? variant.product.price;
      const lineTotal = unitPrice * requested.quantity;
      subtotal += lineTotal;
      orderItems.push({
        product: { connect: { id: variant.productId } },
        variant: { connect: { id: variant.id } },
        productName: variant.product.name,
        sku: variant.sku,
        size: variant.size,
        color: variant.color,
        unitPrice,
        quantity: requested.quantity,
        lineTotal,
      });
    }

    const freeShippingThreshold = readNonNegativeAmount(process.env.FREE_SHIPPING_THRESHOLD_INR, 1999);
    const configuredShippingFee = readNonNegativeAmount(process.env.SHIPPING_FEE_INR, 79);
    const shippingFee = subtotal >= freeShippingThreshold ? 0 : configuredShippingFee;
    const orderNumber = `SFS-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

    const createdOrder = await tx.order.create({
      data: {
        orderNumber,
        customer: { connect: { id: customer.id } },
        customerName: input.customer.fullName,
        customerEmail: email,
        customerPhone: input.customer.phone,
        paymentMethod: input.paymentMethod as PaymentMethod,
        subtotal,
        shippingFee,
        total: subtotal + shippingFee,
        shippingName: input.shipping.name,
        shippingPhone: input.shipping.phone,
        addressLine1: input.shipping.addressLine1,
        ...(input.shipping.addressLine2 ? { addressLine2: input.shipping.addressLine2 } : {}),
        city: input.shipping.city,
        state: input.shipping.state,
        postalCode: input.shipping.postalCode,
        country: input.shipping.country,
        ...(input.customerNote ? { customerNote: input.customerNote } : {}),
        items: { create: orderItems },
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        subtotal: true,
        shippingFee: true,
        total: true,
        createdAt: true,
      },
    });
    await tx.orderActivity.create({
      data: {
        orderId: createdOrder.id,
        type: "ORDER_CREATED",
        message: `Order ${createdOrder.orderNumber} was created.`,
        actor: "SYSTEM",
      },
    });
    return createdOrder;
  });
}

/** Cancels an unpaid order and restores finite inventory at most once. */
export async function cancelPendingOrder(orderId: string, expectedRazorpayOrderId?: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!existing) throw new Error("Order not found.");
    if (expectedRazorpayOrderId && existing.razorpayOrderId !== expectedRazorpayOrderId) {
      throw new Error("Payment order reference does not match.");
    }
    if (existing.paymentStatus === "PAID") throw new Error("A paid order cannot be cancelled by this endpoint.");

    if (existing.stockReleasedAt === null) {
      // Claim the one-time release inside the transaction before incrementing stock.
      const claim = await tx.order.updateMany({
        where: { id: orderId, stockReleasedAt: null, paymentStatus: { not: "PAID" } },
        data: { status: "CANCELLED", paymentStatus: "FAILED", stockReleasedAt: new Date() },
      });
      if (claim.count === 1) {
        for (const item of existing.items) {
          if (!item.variantId) continue;
          await tx.productVariant.updateMany({
            where: { id: item.variantId, stockQuantity: { not: null } },
            data: { stockQuantity: { increment: item.quantity } },
          });
        }
        await tx.orderActivity.create({
          data: { orderId, type: "ORDER_CANCELLED", message: "Unpaid checkout was cancelled and reserved stock was released.", actor: "SYSTEM" },
        });
      }
    }

    const cancelled = await tx.order.findUnique({ where: { id: orderId } });
    if (!cancelled) throw new Error("Order not found.");
    if (cancelled.paymentStatus === "PAID") throw new Error("A paid order cannot be cancelled by this endpoint.");
    if (cancelled.stockReleasedAt === null) {
      return tx.order.update({
        where: { id: orderId },
        data: { status: "CANCELLED", paymentStatus: "FAILED" },
      });
    }
    return cancelled;
  });
}

export async function confirmPrepaidOrder(orderId: string, paymentId: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({ where: { id: orderId } });
    if (!existing) throw new Error("Order not found.");
    if (existing.paymentStatus === "PAID") return existing;

    const updatedCount = await tx.order.updateMany({
      where: { id: orderId, paymentStatus: { not: "PAID" } },
      data: {
        paymentStatus: "PAID",
        status: existing.status === "CANCELLED" ? "CANCELLED" : "PROCESSING",
        paymentReference: paymentId,
        razorpayPaymentId: paymentId,
        paymentVerifiedAt: new Date(),
      },
    });
    if (updatedCount.count === 1) {
      await tx.orderActivity.create({
        data: { orderId, type: "PAYMENT_CAPTURED", message: "Prepaid payment was verified and captured by Razorpay.", actor: "SYSTEM" },
      });
    }
    return tx.order.findUniqueOrThrow({ where: { id: orderId } });
  });
}
