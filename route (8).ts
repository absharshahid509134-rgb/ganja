import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const products = await prisma.product.findMany({
      where: { active: true },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        variants: { orderBy: [{ size: "asc" }, { color: "asc" }] },
      },
      orderBy: [{ featured: "desc" }, { createdAt: "asc" }],
    });
    return Response.json({ products });
  } catch {
    return Response.json(
      { error: "Product catalogue is unavailable. Check DATABASE_URL and run database migrations." },
      { status: 503 },
    );
  }
}
