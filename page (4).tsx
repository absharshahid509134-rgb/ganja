import Storefront from "@/components/storefront";
import { getCatalogFromDatabase } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await getCatalogFromDatabase();
  return <Storefront products={products} />;
}
