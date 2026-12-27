import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetail from "@/components/product-detail";
import { getProductFromDatabase } from "@/lib/catalog";
import { products } from "@/lib/products";

export const dynamicParams = true;

type ProductPageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return products.map((product) => ({ slug: product.id }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductFromDatabase(slug);

  if (!product) return { title: "Piece not found" };

  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: `${product.name} | Still Form Studio`,
      description: product.description,
      images: [product.image],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProductFromDatabase(slug);
  if (!product) notFound();
  return <ProductDetail product={product} />;
}
