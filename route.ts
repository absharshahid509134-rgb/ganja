import { isAdminRequest, adminUnauthorized } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ORDER_STATUSES = ["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
const PAYMENT_STATUSES = ["PENDING", "PAID", "FAILED", "REFUNDED"] as const;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

function positiveInteger(value: string | null, fallback: number, max = Number.MAX_SAFE_INTEGER) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, max) : fallback;
}

export async function GET(request: Request) {
  if (!isAdminRequest(request)) return adminUnauthorized();

  const params = new URL(request.url).searchParams;
  const page = positiveInteger(params.get("page"), 1);
  const pageSize = positiveInteger(params.get("pageSize"), DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
  const query = (params.get("q") ?? "").trim().slice(0, 120);
  const requestedStatus = params.get("status");
  const requestedPaymentStatus = params.get("paymentStatus");
  const status = ORDER_STATUSES.includes(requestedStatus as typeof ORDER_STATUSES[number]) ? requestedStatus : null;
  const paymentStatus = PAYMENT_STATUSES.includes(requestedPaymentStatus as typeof PAYMENT_STATUSES[number]) ? requestedPaymentStatus : null;

  const where = {
    ...(status ? { status: status as typeof ORDER_STATUSES[number] } : {}),
    ...(paymentStatus ? { paymentStatus: paymentStatus as typeof PAYMENT_STATUSES[number] } : {}),
    ...(query ? {
      OR: [
        { orderNumber: { contains: query, mode: "insensitive" as const } },
        { customerName: { contains: query, mode: "insensitive" as const } },
        { customerEmail: { contains: query, mode: "insensitive" as const } },
        { customerPhone: { contains: query, mode: "insensitive" as const } },
        { qikinkOrderId: { contains: query, mode: "insensitive" as const } },
        { items: { some: { OR: [
          { productName: { contains: query, mode: "insensitive" as const } },
          { sku: { contains: query, mode: "insensitive" as const } },
        ] } } },
      ],
    } : {}),
  };

  try {
    const [orders, total, openOrders, unpaidOrders, paidRevenue, statusGroups] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.order.count({ where }),
      prisma.order.count({ where: { status: { notIn: ["DELIVERED", "CANCELLED"] } } }),
      prisma.order.count({ where: { paymentStatus: "PENDING" } }),
      prisma.order.aggregate({ where: { paymentStatus: "PAID" }, _sum: { total: true } }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);

    return Response.json({
      orders,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      stats: {
        totalOrders: await prisma.order.count(),
        openOrders,
        unpaidOrders,
        paidRevenue: paidRevenue._sum.total ?? 0,
        byStatus: Object.fromEntries(statusGroups.map((group) => [group.status, group._count._all])),
      },
    });
  } catch {
    return Response.json({ error: "Could not load orders. Check the database connection and schema." }, { status: 503 });
  }
}
