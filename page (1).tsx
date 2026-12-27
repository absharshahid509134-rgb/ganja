import Link from "next/link";

type PageProps = { searchParams: Promise<{ order?: string }> };

export const dynamic = "force-dynamic";

export default async function OrderConfirmationPage({ searchParams }: PageProps) {
  const { order } = await searchParams;
  return (
    <main className="order-confirmation-page">
      <div className="announcement-bar"><span>Thoughtful pieces. Everyday presence.</span><span className="announcement-right">Still Form Studio · India</span></div>
      <section className="confirmation-card">
        <span className="confirmation-check">✓</span>
        <p className="eyebrow">PAYMENT VERIFIED</p>
        <h1>Thank you.<br /><em>It’s yours.</em></h1>
        <p>Your payment has been verified and your order has been recorded.</p>
        {order && <div className="confirmation-order-number"><span>ORDER REFERENCE</span><strong>{order}</strong></div>}
        <Link className="dark-button" href="/">Return to the studio <span>→</span></Link>
      </section>
      <footer className="checkout-footer"><span>© 2026 STILL FORM STUDIO</span><span>MADE WITH INTENTION · INDIA</span></footer>
    </main>
  );
}
