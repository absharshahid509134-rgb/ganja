import { z } from "zod";
import { checkoutSchema } from "@/lib/checkout-schema";
import { cancelPendingOrder, createPendingOrder } from "@/lib/order-service";
import { createRazorpayOrder, getRazorpayKeyId } from "@/lib/razorpay";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const prepaidCheckoutSchema = checkoutSchema.extend({ paymentMethod: z.literal("PREPAID") });

export async function POST(request: Request) {
  if (process.env.STORE_ORDERS_ENABLED !== "true" || process.env.PREPAID_ORDERS_ENABLED !== "true") {
    return Response.json({ error: "Prepaid checkout is disabled. Finish testing the payment and fulfilment setup before enabling it." }, { status: 503 });
  }
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) {
    return Response.json({ error: "Razorpay webhook verification is not configured yet." }, { status: 503 });
  }
  let razorpayKeyId: string;
  try {
    razorpayKeyId = getRazorpayKeyId();
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "Razorpay credentials are missing." }, { status: 503 });
  }

  const parsed = prepaidCheckoutSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Please check your contact, delivery and product details.", details: parsed.error.flatten() }, { status: 400 });
  }

  let internalOrderId: string | undefined;
  try {
    const internalOrder = await createPendingOrder(parsed.data);
    internalOrderId = internalOrder.id;

    const expectedAmountPaise = internalOrder.total * 100;
    const gatewayOrder = await createRazorpayOrder({
      amountPaise: expectedAmountPaise,
      receipt: internalOrder.orderNumber,
      notes: {
        internal_order_id: internalOrder.id,
        order_number: internalOrder.orderNumber,
      },
    });
    if (gatewayOrder.amount !== expectedAmountPaise || gatewayOrder.currency !== "INR") {
      throw new Error("Razorpay returned an amount or currency that does not match this order.");
    }

    await prisma.order.update({
      where: { id: internalOrder.id },
      data: { razorpayOrderId: gatewayOrder.id },
    });

    return Response.json({
      internalOrderId: internalOrder.id,
      orderNumber: internalOrder.orderNumber,
      razorpayOrderId: gatewayOrder.id,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      keyId: razorpayKeyId,
      customer: {
        name: parsed.data.customer.fullName,
        email: parsed.data.customer.email,
        contact: parsed.data.customer.phone,
      },
    }, { status: 201 });
  } catch (error) {
    if (internalOrderId) {
      await cancelPendingOrder(internalOrderId).catch((releaseError) => {
        console.error("Failed to release stock after Razorpay order creation error:", releaseError);
      });
    }
    const message = error instanceof Error ? error.message : "Could not start payment.";
    const conflict = message.includes("no longer available") || message.includes("enough stock");
    return Response.json({ error: message }, { status: conflict ? 409 : 502 });
  }
}
