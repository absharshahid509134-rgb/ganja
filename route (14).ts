import { getCatalogFromDatabase } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const products = await getCatalogFromDatabase();
  return Response.json({ products });
}
