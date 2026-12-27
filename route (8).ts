import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { captureRazorpayPayment, fetchRazorpayPayment, verifyCheckoutSignature } from "@/lib/razorpay";
import { confirmPrepaidOrder } from "@/lib/order-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const verifySchema = z.object({
  internalOrderId: z.string().min(1),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(request: Request) {
  const parsed = verifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid payment verification details." }, { status: 400 });

  try {
    const { internalOrderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;
    const order = await prisma.order.findUnique({ where: { id: internalOrderId } });
    if (!order || order.paymentMethod !== "PREPAID" || !order.razorpayOrderId || order.razorpayOrderId !== razorpay_order_id) {
      return Response.json({ error: "The payment does not match this store order." }, { status: 400 });
    }

    if (!verifyCheckoutSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
      return Response.json({ error: "Payment signature verification failed." }, { status: 400 });
    }

    let payment = await fetchRazorpayPayment(razorpay_payment_id);
    if (payment.order_id !== order.razorpayOrderId || payment.amount !== order.total * 100 || payment.currency !== "INR") {
      return Response.json({ error: "Payment amount or order reference does not match." }, { status: 400 });
    }

    // If the Dashboard is not configured for automatic capture, capture an authorised payment here.
    if (payment.status === "authorized") {
      payment = await captureRazorpayPayment(payment.id, payment.amount);
    }
    if (payment.status !== "captured") {
      return Response.json({
        error: "The payment has not been captured yet. Do not retry the payment; the store will update its status when confirmation arrives.",
        paymentStatus: payment.status,
      }, { status: 409 });
    }

    const updated = await confirmPrepaidOrder(order.id, payment.id);
    return Response.json({
      success: true,
      orderNumber: updated.orderNumber,
      paymentStatus: updated.paymentStatus,
      orderStatus: updated.status,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not verify payment.";
    return Response.json({ error: message }, { status: 502 });
  }
}
