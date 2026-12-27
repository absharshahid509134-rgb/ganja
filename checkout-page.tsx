"use client";

import Script from "next/script";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CART_STORAGE_KEY, type CartLine } from "@/lib/cart";
import { getVariantForCartLine, getVariantPrice, isVariantAvailable, type Product, type ProductVariant } from "@/lib/products";

type CheckoutFields = {
  fullName: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  postalCode: string;
  customerNote: string;
};

type CreatePaymentResponse = {
  internalOrderId: string;
  orderNumber: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  customer: { name: string; email: string; contact: string };
};

type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayFailure = { error?: { description?: string; reason?: string } };
type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  notes: { orderNumber: string };
  theme: { color: string };
  handler: (response: RazorpaySuccess) => void | Promise<void>;
  modal: { ondismiss: () => void };
};
type RazorpayInstance = {
  open: () => void;
  on: (event: "payment.failed", callback: (response: RazorpayFailure) => void) => void;
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const initialFields: CheckoutFields = {
  fullName: "",
  email: "",
  phone: "",
  addressLine1: "",
  addressLine2: "",
  city: "",
  state: "",
  postalCode: "",
  customerNote: "",
};

const formatPrice = (amount: number) => new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
}).format(amount);

export default function CheckoutPage() {
  const router = useRouter();
  const [cart, setCart] = useState<CartLine[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [fields, setFields] = useState<CheckoutFields>(initialFields);
  const [scriptReady, setScriptReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const rawCart = window.localStorage.getItem(CART_STORAGE_KEY);
      const parsed: unknown = rawCart ? JSON.parse(rawCart) : [];
      setCart(Array.isArray(parsed) ? parsed as CartLine[] : []);
    } catch {
      setCart([]);
    }
    fetch("/api/products", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("The product catalogue could not be loaded.");
        const result = await response.json() as { products?: Product[] };
        setProducts(result.products ?? []);
      })
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load products.");
      })
      .finally(() => setLoaded(true));
  }, []);

  const lines = useMemo(() => cart.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    if (!product) return { ...line, product: undefined, variant: undefined as ProductVariant | undefined };
    return { ...line, product, variant: getVariantForCartLine(product, line) };
  }), [cart, products]);

  const subtotal = lines.reduce((sum, line) => {
    if (!line.product) return sum;
    return sum + getVariantPrice(line.product, line.variant) * line.quantity;
  }, 0);
  const cartIsValid = lines.length > 0 && lines.every((line) =>
    line.product && line.variant && isVariantAvailable(line.variant),
  );

  function updateField(name: keyof CheckoutFields, value: string) {
    setFields((current) => ({ ...current, [name]: value }));
  }

  async function cancelPendingOrder(internalOrderId: string, razorpayOrderId: string): Promise<boolean> {
    try {
      const response = await fetch("/api/payments/razorpay/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ internalOrderId, razorpayOrderId }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");

    if (!scriptReady || !window.Razorpay) {
      setError("Secure checkout is still loading. Please try again in a moment.");
      return;
    }
    if (!cartIsValid) {
      setError("Your bag has an unavailable or outdated product option. Return to the bag and select the current variant again.");
      return;
    }

    setBusy(true);
    let internalOrderId: string | undefined;
    let razorpayOrderId: string | undefined;
    let paymentSucceeded = false;
    try {
      const response = await fetch("/api/payments/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            fullName: fields.fullName,
            email: fields.email,
            phone: fields.phone,
          },
          shipping: {
            name: fields.fullName,
            phone: fields.phone,
            addressLine1: fields.addressLine1,
            addressLine2: fields.addressLine2,
            city: fields.city,
            state: fields.state,
            postalCode: fields.postalCode,
            country: "India",
          },
          paymentMethod: "PREPAID",
          customerNote: fields.customerNote,
          items: lines.map((line) => ({
            productId: line.productId,
            variantId: line.variant!.id,
            quantity: line.quantity,
          })),
        }),
      });
      const result = await response.json() as CreatePaymentResponse & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not start checkout.");
      internalOrderId = result.internalOrderId;
      razorpayOrderId = result.razorpayOrderId;
      const RazorpayConstructor = window.Razorpay;
      if (!RazorpayConstructor) throw new Error("The secure payment window is not available. Please refresh and try again.");

      const checkout = new RazorpayConstructor({
        key: result.keyId,
        amount: result.amount,
        currency: result.currency,
        name: "Still Form Studio",
        description: `Order ${result.orderNumber}`,
        order_id: result.razorpayOrderId,
        prefill: result.customer,
        notes: { orderNumber: result.orderNumber },
        theme: { color: "#292a25" },
        handler: async (paymentResponse) => {
          paymentSucceeded = true;
          setBusy(true);
          setError("");
          try {
            const verifyResponse = await fetch("/api/payments/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                internalOrderId: result.internalOrderId,
                ...paymentResponse,
              }),
            });
            const verification = await verifyResponse.json() as { success?: boolean; orderNumber?: string; error?: string };
            if (!verifyResponse.ok || !verification.success) {
              throw new Error(verification.error ?? "Payment verification is still pending. Do not pay again; please contact the studio with your order reference.");
            }
            window.localStorage.removeItem(CART_STORAGE_KEY);
            setCart([]);
            router.push(`/order-confirmation?order=${encodeURIComponent(verification.orderNumber ?? result.orderNumber)}`);
          } catch (verifyError) {
            setError(verifyError instanceof Error ? verifyError.message : "Payment verification is pending. Please contact the studio before trying again.");
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            if (!paymentSucceeded && internalOrderId && razorpayOrderId) {
              void cancelPendingOrder(internalOrderId, razorpayOrderId).then((cancelled) => {
                setNotice(cancelled
                  ? "Checkout was closed and the pending order was cancelled. You can try again from your bag."
                  : "Checkout was closed, but we could not confirm the pending order was cancelled. Please contact the studio before retrying if your account was debited.");
              });
            }
          },
        },
      });

      checkout.on("payment.failed", (failure) => {
        setError(failure.error?.description ?? failure.error?.reason ?? "Payment did not complete. You can retry within the payment window.");
      });
      checkout.open();
    } catch (submitError) {
      if (internalOrderId && razorpayOrderId) await cancelPendingOrder(internalOrderId, razorpayOrderId);
      setError(submitError instanceof Error ? submitError.message : "Could not start secure checkout.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="checkout-page">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
        onError={() => setError("The secure payment window could not be loaded. Check your connection and retry.")}
      />
      <div className="announcement-bar"><span>Thoughtful pieces. Everyday presence.</span><span className="announcement-right">Secure checkout · India</span></div>
      <header className="site-header checkout-header">
        <Link className="wordmark" href="/" aria-label="Still Form Studio home"><span>STILL FORM</span><small>STUDIO · INDIA</small></Link>
        <Link className="account-link" href="/?bag=1">Return to bag</Link>
      </header>

      <div className="checkout-shell">
        <div className="checkout-main">
          <div className="checkout-breadcrumb"><Link href="/">Home</Link><span>/</span><span>Checkout</span></div>
          <p className="eyebrow">THE FINAL DETAILS</p>
          <h1>Make it <em>yours.</em></h1>
          <p className="checkout-intro">Share your delivery details. You’ll complete payment securely with Razorpay.</p>

          {error && <p className="checkout-alert checkout-alert-error" role="alert">{error}</p>}
          {notice && <p className="checkout-alert checkout-alert-note" role="status">{notice}</p>}

          {loaded && cart.length === 0 ? (
            <div className="checkout-empty">
              <h2>Your bag is empty.</h2>
              <p>Choose a piece from the collection before checking out.</p>
              <Link className="dark-button" href="/#collection">Explore the collection <span>→</span></Link>
            </div>
          ) : (
            <form className="checkout-form" onSubmit={handleSubmit}>
              <section className="checkout-form-section">
                <div className="checkout-section-heading"><span>01</span><h2>Contact information</h2></div>
                <label>Full name<input required minLength={2} maxLength={120} autoComplete="name" value={fields.fullName} onChange={(event) => updateField("fullName", event.target.value)} placeholder="Your full name" /></label>
                <div className="checkout-field-grid">
                  <label>Email address<input required type="email" maxLength={254} autoComplete="email" value={fields.email} onChange={(event) => updateField("email", event.target.value)} placeholder="you@example.com" /></label>
                  <label>Mobile number<input required type="tel" minLength={8} maxLength={18} autoComplete="tel" value={fields.phone} onChange={(event) => updateField("phone", event.target.value)} placeholder="+91 98765 43210" /></label>
                </div>
              </section>

              <section className="checkout-form-section">
                <div className="checkout-section-heading"><span>02</span><h2>Delivery address</h2></div>
                <label>Address line 1<input required minLength={5} maxLength={200} autoComplete="address-line1" value={fields.addressLine1} onChange={(event) => updateField("addressLine1", event.target.value)} placeholder="House / flat, street, area" /></label>
                <label>Address line 2 <small>Optional</small><input maxLength={200} autoComplete="address-line2" value={fields.addressLine2} onChange={(event) => updateField("addressLine2", event.target.value)} placeholder="Landmark, apartment, etc." /></label>
                <div className="checkout-field-grid">
                  <label>City<input required minLength={2} maxLength={100} autoComplete="address-level2" value={fields.city} onChange={(event) => updateField("city", event.target.value)} placeholder="City" /></label>
                  <label>State<input required minLength={2} maxLength={100} autoComplete="address-level1" value={fields.state} onChange={(event) => updateField("state", event.target.value)} placeholder="State" /></label>
                </div>
                <div className="checkout-field-grid checkout-field-grid-short">
                  <label>PIN code<input required inputMode="numeric" pattern="[0-9]{6}" minLength={6} maxLength={6} autoComplete="postal-code" value={fields.postalCode} onChange={(event) => updateField("postalCode", event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="110001" /></label>
                  <label>Country<input value="India" disabled readOnly /></label>
                </div>
                <label>Order note <small>Optional</small><textarea rows={3} maxLength={1000} value={fields.customerNote} onChange={(event) => updateField("customerNote", event.target.value)} placeholder="Anything we should know about delivery?" /></label>
              </section>

              <div className="checkout-payment-note"><span className="checkout-lock">⌑</span><div><strong>Secure payment with Razorpay</strong><p>UPI, cards, net banking and other available methods. Your payment details are handled by Razorpay.</p></div></div>
              <button className="dark-button checkout-pay-button" type="submit" disabled={busy || !scriptReady || !cartIsValid}>
                {busy ? "Preparing secure checkout…" : !scriptReady ? "Loading secure checkout…" : "Continue to payment"}<span>→</span>
              </button>
              <p className="checkout-smallprint">Your order is confirmed only after the payment is verified by our server.</p>
            </form>
          )}
        </div>

        <aside className="checkout-summary">
          <p className="eyebrow">YOUR SELECTION</p>
          <h2>The bag <em>({cart.reduce((sum, line) => sum + line.quantity, 0)})</em></h2>
          {!loaded ? <p className="checkout-loading">Loading your bag…</p> : lines.map((line) => {
            if (!line.product) return <div className="checkout-summary-line" key={`${line.productId}-${line.size}-${line.color}`}><div><strong>Unavailable product</strong><span>Return to your bag and refresh.</span></div></div>;
            const variantLabel = [line.size, line.color].filter(Boolean).join(" · ");
            return (
              <div className="checkout-summary-line" key={`${line.productId}-${line.variant?.id ?? variantLabel}`}>
                <div><strong>{line.product.name}</strong><span>{variantLabel || "One size"} · Qty {line.quantity}</span></div>
                <b>{formatPrice(getVariantPrice(line.product, line.variant) * line.quantity)}</b>
              </div>
            );
          })}
          <div className="checkout-summary-totals"><div><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div><div><span>Shipping</span><span>Calculated before payment</span></div></div>
          <p className="checkout-summary-foot">Final shipping and total are calculated on the server using the store’s current delivery settings.</p>
          <Link href="/?bag=1" className="checkout-edit-link">Edit your bag <span>↗</span></Link>
        </aside>
      </div>
      <footer className="checkout-footer"><span>© 2026 STILL FORM STUDIO</span><span>MADE WITH INTENTION · INDIA</span></footer>
    </main>
  );
}
