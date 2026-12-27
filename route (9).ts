import { z } from "zod";
import { cancelPendingOrder } from "@/lib/order-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const cancelSchema = z.object({ internalOrderId: z.string().min(1), razorpayOrderId: z.string().min(1) });

export async function POST(request: Request) {
  const parsed = cancelSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid order reference." }, { status: 400 });
  try {
    await cancelPendingOrder(parsed.data.internalOrderId, parsed.data.razorpayOrderId);
    return Response.json({ cancelled: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not cancel pending order.";
    return Response.json({ error: message }, { status: message === "Order not found." ? 404 : 409 });
  }
}
