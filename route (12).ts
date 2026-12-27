import { checkoutSchema } from "@/lib/checkout-schema";
import { createPendingOrder } from "@/lib/order-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (process.env.STORE_ORDERS_ENABLED !== "true") {
    return Response.json(
      { error: "Order creation is disabled until payment, shipping and fulfilment integrations are configured." },
      { status: 503 },
    );
  }

  const input = checkoutSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) {
    return Response.json({ error: "Invalid order details.", details: input.error.flatten() }, { status: 400 });
  }
  if (input.data.paymentMethod === "PREPAID") {
    return Response.json({ error: "Prepaid orders must use /api/payments/razorpay/create-order so payment is verified before the order is confirmed." }, { status: 400 });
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
    const order = await createPendingOrder(input.data);
    return Response.json({ order }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create order.";
    const isConflict = message.includes("no longer available") || message.includes("enough stock");
    return Response.json({ error: message }, { status: isConflict ? 409 : 500 });
  }
}
