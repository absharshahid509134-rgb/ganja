import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RazorpayWebhookBody = {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; amount?: number; currency?: string; status?: string } };
    order?: { entity?: { id?: string; amount?: number; currency?: string; status?: string } };
  };
};

export async function POST(request: Request) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(rawBody, signature)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 400 });
  }

  let body: RazorpayWebhookBody;
  try {
    const parsedBody: unknown = JSON.parse(rawBody);
    if (!parsedBody || typeof parsedBody !== "object") {
      return Response.json({ error: "Invalid webhook payload." }, { status: 400 });
    }
    body = parsedBody as RazorpayWebhookBody;
  } catch {
    return Response.json({ error: "Invalid webhook payload." }, { status: 400 });
  }

  const eventType = body.event ?? "unknown";
  const eventId = request.headers.get("x-razorpay-event-id") ?? createHash("sha256").update(rawBody).digest("hex");
  const payment = body.payload?.payment?.entity;
  const gatewayOrder = body.payload?.order?.entity;
  const capturedEvent = eventType === "payment.captured" || eventType === "order.paid";
  const gatewayOrderId = payment?.order_id ?? gatewayOrder?.id;
  const paymentId = payment?.id;
  const amount = payment?.amount ?? gatewayOrder?.amount;
  const currency = payment?.currency ?? gatewayOrder?.currency ?? "INR";

  try {
    await prisma.$transaction(async (tx) => {
      await tx.razorpayWebhookEvent.create({
        data: { eventKey: eventId, eventType },
      });

      if (!capturedEvent || !gatewayOrderId) return;
      const order = await tx.order.findUnique({ where: { razorpayOrderId: gatewayOrderId } });
      if (!order || order.paymentMethod !== "PREPAID") throw new Error("No prepaid Still Form Studio order matches this Razorpay order.");
      if (currency !== "INR" || amount === undefined || amount !== order.total * 100) {
        throw new Error("Razorpay webhook amount or currency does not match the store order.");
      }
      if (order.paymentStatus === "PAID") return;

      const markedPaid = await tx.order.updateMany({
        where: { id: order.id, paymentStatus: { not: "PAID" } },
        data: {
          paymentStatus: "PAID",
          status: order.status === "CANCELLED" ? "CANCELLED" : "PROCESSING",
          ...(paymentId ? { paymentReference: paymentId, razorpayPaymentId: paymentId } : {}),
          paymentVerifiedAt: new Date(),
        },
      });
      if (markedPaid.count === 1) {
        await tx.orderActivity.create({
          data: { orderId: order.id, type: "PAYMENT_CAPTURED", message: "Razorpay confirmed that payment was captured.", actor: "SYSTEM" },
        });
      }
    });
    return Response.json({ received: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed.";
    if (message.toLowerCase().includes("unique constraint")) {
      return Response.json({ received: true, duplicate: true });
    }
    return Response.json({ error: message }, { status: 500 });
  }
}
