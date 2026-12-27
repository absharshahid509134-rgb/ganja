import { randomUUID } from "node:crypto";
import { VariantAvailability } from "@/generated/prisma/client";
import type { PaymentMethod, Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const orderSchema = z.object({
  customer: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().regex(/^[+0-9 ()-]{8,18}$/),
  }),
  shipping: z.object({
    name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^[+0-9 ()-]{8,18}$/),
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().regex(/^[0-9]{6}$/),
    country: z.string().trim().min(2).max(60).default("India"),
  }),
  paymentMethod: z.enum(["PREPAID", "COD"]),
  customerNote: z.string().trim().max(1000).optional(),
  items: z.array(z.object({
    productId: z.string().min(1),
    variantId: z.string().min(1),
    quantity: z.number().int().min(1).max(10),
  })).min(1).max(30),
});

export async function POST(request: Request) {
  if (process.env.STORE_ORDERS_ENABLED !== "true") {
    return Response.json(
      { error: "Order creation is disabled until payment, shipping and fulfilment integrations are configured." },
      { status: 503 },
    );
  }

  const input = orderSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "Invalid order details.", details: input.error.flatten() }, { status: 400 });
  }
  const methodEnabled = input.data.paymentMethod === "PREPAID"
    ? process.env.PREPAID_ORDERS_ENABLED === "true"
    : process.env.COD_ORDERS_ENABLED === "true";
  if (!methodEnabled) {
    return Response.json(
      { error: `${input.data.paymentMethod} ordering is not enabled. Complete and test that payment flow first.` },
      { status: 503 },
    );
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const email = input.data.customer.email.toLowerCase();
      const customer = await tx.customer.upsert({
        where: { email },
        create: {
          email,
          fullName: input.data.customer.fullName,
          phone: input.data.customer.phone,
        },
        update: {
          fullName: input.data.customer.fullName,
          phone: input.data.customer.phone,
        },
      });

      const orderItems: Prisma.OrderItemCreateWithoutOrderInput[] = [];
      let subtotal = 0;

      for (const requested of input.data.items) {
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

      const readNonNegativeAmount = (raw: string | undefined, fallback: number) => {
        const parsed = Number(raw ?? fallback);
        return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : fallback;
      };
      const freeShippingThreshold = readNonNegativeAmount(process.env.FREE_SHIPPING_THRESHOLD_INR, 1999);
      const configuredShippingFee = readNonNegativeAmount(process.env.SHIPPING_FEE_INR, 79);
      const shippingFee = subtotal >= freeShippingThreshold ? 0 : configuredShippingFee;
      const orderNumber = `SFS-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;

      const order = await tx.order.create({
        data: {
          orderNumber,
          customer: { connect: { id: customer.id } },
          customerName: input.data.customer.fullName,
          customerEmail: email,
          customerPhone: input.data.customer.phone,
          paymentMethod: input.data.paymentMethod as PaymentMethod,
          subtotal,
          shippingFee,
          total: subtotal + shippingFee,
          shippingName: input.data.shipping.name,
          shippingPhone: input.data.shipping.phone,
          addressLine1: input.data.shipping.addressLine1,
          ...(input.data.shipping.addressLine2 ? { addressLine2: input.data.shipping.addressLine2 } : {}),
          city: input.data.shipping.city,
          state: input.data.shipping.state,
          postalCode: input.data.shipping.postalCode,
          country: input.data.shipping.country,
          ...(input.data.customerNote ? { customerNote: input.data.customerNote } : {}),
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

      return order;
    });

    return Response.json({ order: result }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create order.";
    const isConflict = message.includes("no longer available") || message.includes("enough stock");
    const isInputError = message.includes("Invalid") || message.includes("required");
    return Response.json({ error: message }, { status: isConflict ? 409 : isInputError ? 400 : 500 });
  }
}
