import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { slug } = await params;
  try {
    const product = await prisma.product.findFirst({
      where: { slug, active: true },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        variants: { orderBy: [{ size: "asc" }, { color: "asc" }] },
      },
    });
    if (!product) return Response.json({ error: "Product not found." }, { status: 404 });
    return Response.json({ product });
  } catch {
    return Response.json({ error: "Product lookup failed. Check the database connection." }, { status: 503 });
  }
}
