"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CART_STORAGE_KEY, getCartLineKey, type CartLine } from "@/lib/cart";
import {
  getProductStartingPrice,
  getVariantForCartLine,
  getVariantPrice,
  hasVariantPriceDifferences,
  isVariantAvailable,
  type Product,
  type ProductVariant,
} from "@/lib/products";
type StorefrontProps = { products: Product[] };
type Filter = "All pieces" | "Clothing" | "Accessories";

const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function BagIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5.5 8.5h13l1 12h-15l1-12Z" />
      <path d="M9 9V6a3 3 0 0 1 6 0v3" />
    </svg>
  );
}

function ArrowIcon({ diagonal = false }: { diagonal?: boolean }) {
  return diagonal ? (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M5 15 15 5M6 5h9v9" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M3 10h13M10 4l6 6-6 6" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="m4 4 12 12M16 4 4 16" />
    </svg>
  );
}

export default function Storefront({ products }: StorefrontProps) {
  const [filter, setFilter] = useState<Filter>("All pieces");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hasLoadedCart, setHasLoadedCart] = useState(false);

  useEffect(() => {
    try {
      const savedCart = window.localStorage.getItem(CART_STORAGE_KEY);
      if (savedCart) setCart(JSON.parse(savedCart) as CartLine[]);
      const url = new URL(window.location.href);
      if (url.searchParams.get("bag") === "1") {
        setCartOpen(true);
        url.searchParams.delete("bag");
        window.history.replaceState({}, "", `${url.pathname}${url.hash}`);
      }
    } catch {
      window.localStorage.removeItem(CART_STORAGE_KEY);
    } finally {
      setHasLoadedCart(true);
    }
  }, []);

  useEffect(() => {
    if (hasLoadedCart) {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    }
  }, [cart, hasLoadedCart]);

  const visibleProducts = useMemo(
    () =>
      filter === "All pieces"
        ? products
        : products.filter((product) => product.category === filter),
    [filter, products],
  );

  const cartDetails = useMemo(
    () =>
      cart
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          if (!product) return null;
          return {
            ...line,
            product,
            variant: getVariantForCartLine(product, line),
          };
        })
        .filter(
          (line): line is CartLine & { product: Product; variant: ProductVariant | undefined } =>
            line !== null,
        ),
    [cart, products],
  );

  const itemCount = cartDetails.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = cartDetails.reduce(
    (sum, line) => sum + getVariantPrice(line.product, line.variant) * line.quantity,
    0,
  );

  function updateQuantity(target: CartLine, change: number) {
    const targetKey = getCartLineKey(target);
    const product = products.find((item) => item.id === target.productId);
    const variant = product ? getVariantForCartLine(product, target) : undefined;
    const maximum = variant?.stockQuantity;

    setCart((current) =>
      current
        .map((line) => {
          if (getCartLineKey(line) !== targetKey) return line;
          const nextQuantity = line.quantity + change;
          if (change > 0 && maximum !== undefined && nextQuantity > maximum) return line;
          return { ...line, quantity: nextQuantity };
        })
        .filter((line) => line.quantity > 0),
    );
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <main>
      <div className="announcement-bar">
        <span>Thoughtful pieces. Everyday presence.</span>
        <span className="announcement-right">Made to feel like you.</span>
      </div>

      <header className="site-header">
        <button
          className="mobile-menu-button icon-button"
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen((open) => !open)}
        >
          <span className={mobileMenuOpen ? "menu-lines menu-lines-open" : "menu-lines"}>
            <i />
            <i />
          </span>
        </button>

        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#collection">Shop</a>
          <a href="#story">Our approach</a>
          <a href="#journal">Journal</a>
        </nav>

        <a className="wordmark" href="#top" aria-label="Still Form Studio home">
          <span>STILL FORM</span>
          <small>STUDIO · INDIA</small>
        </a>

        <div className="header-actions">
          <a className="account-link" href="mailto:hello@stillformstudio.in">
            Contact
          </a>
          <button
            className="bag-button icon-button"
            aria-label={`Open shopping bag, ${itemCount} items`}
            onClick={() => setCartOpen(true)}
          >
            <BagIcon />
            <span>Bag ({itemCount})</span>
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <nav className="mobile-menu" aria-label="Mobile navigation">
          <a href="#collection" onClick={closeMobileMenu}>Shop collection <ArrowIcon /></a>
          <a href="#story" onClick={closeMobileMenu}>Our approach <ArrowIcon /></a>
          <a href="#journal" onClick={closeMobileMenu}>Journal <ArrowIcon /></a>
          <a href="mailto:hello@stillformstudio.in" onClick={closeMobileMenu}>Contact <ArrowIcon /></a>
        </nav>
      )}

      <section className="hero" id="top" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow">A STUDY IN EVERYDAY FORM · VOL. 01</p>
          <h1 id="hero-title">Less, but<br /><em>more</em> meaning.</h1>
          <p className="hero-description">
            Everyday pieces, thoughtfully considered. Designed to become part of
            your own expression.
          </p>
          <a className="text-link hero-link" href="#collection">
            Discover the collection <ArrowIcon />
          </a>
          <div className="hero-index"><span>01</span><span className="index-rule" /><span>04</span></div>
        </div>
        <div className="hero-visual">
          <Image
            src="https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=1600&q=90"
            alt="Editorial fashion portrait in understated neutral styling"
            fill
            priority
            sizes="(max-width: 760px) 100vw, 55vw"
            unoptimized
            className="hero-image"
          />
          <div className="hero-image-note"><span>THE STILL FORM EDIT</span><span>01 / 26</span></div>
        </div>
        <div className="hero-bottomline"><span>FORM FOLLOWS FEELING</span><span>EST. 2026</span></div>
      </section>

      <section className="intro-strip" id="story">
        <p className="eyebrow">OUR POINT OF VIEW</p>
        <p className="intro-statement">
          Not made for the moment.<br />Made to <em>move with you.</em>
        </p>
        <p className="intro-support">
          We believe the most personal things are often the simplest. A quieter
          wardrobe, a clearer point of view, and room to make it your own.
        </p>
      </section>

      <section className="collection-section" id="collection">
        <div className="section-heading">
          <div>
            <p className="eyebrow">THE FIRST EDIT · 001</p>
            <h2>Considered <em>essentials.</em></h2>
          </div>
          <p className="section-aside">A small collection of everyday forms.<br />Built around how you choose to live.</p>
        </div>

        <div className="collection-toolbar">
          <div className="filter-tabs" role="group" aria-label="Filter products">
            {(["All pieces", "Clothing", "Accessories"] as Filter[]).map((item) => (
              <button
                key={item}
                className={filter === item ? "filter-tab active" : "filter-tab"}
                onClick={() => setFilter(item)}
                aria-pressed={filter === item}
              >
                {item}
              </button>
            ))}
          </div>
          <span className="piece-count">{visibleProducts.length.toString().padStart(2, "0")} PIECES</span>
        </div>

        <div className="product-grid">
          {visibleProducts.map((product, index) => (
            <article className="product-card" key={product.id}>
              <div className="product-image-wrap" style={{ backgroundColor: product.tone }}>
                <Link href={`/products/${product.id}`} className="product-image-link" aria-label={`View ${product.name}`}>
                  <Image
                    src={product.image}
                    alt={product.imageAlt}
                    fill
                    sizes="(max-width: 640px) 50vw, (max-width: 1000px) 33vw, 25vw"
                    unoptimized
                    className="product-image"
                  />
                </Link>
                {product.label && <span className="product-label">{product.label}</span>}
                <Link
                  className="quick-add"
                  href={`/products/${product.id}`}
                  aria-label={`Choose options for ${product.name}`}
                >
                  <span>View piece</span><span>+</span>
                </Link>
              </div>
              <div className="product-meta">
                <div>
                  <h3><Link href={`/products/${product.id}`}>{product.name}</Link></h3>
                  <p>{product.category} · One considered essential</p>
                </div>
                <span className="product-price">{hasVariantPriceDifferences(product) ? "From " : ""}{formatPrice(getProductStartingPrice(product))}</span>
              </div>
              <p className="product-description">{product.description}</p>
              <span className="product-number">0{index + 1} / STILL FORM OBJECTS</span>
            </article>
          ))}
        </div>
        <div className="collection-footer">
          <span>THE BEGINNING OF SOMETHING PERSONAL.</span>
          <span>MORE PIECES, IN GOOD TIME.</span>
        </div>
      </section>

      <section className="manifesto" id="journal">
        <div className="manifesto-image">
          <Image
            src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1400&q=85"
            alt="Minimal, light-filled fashion studio interior"
            fill
            sizes="(max-width: 760px) 100vw, 50vw"
            unoptimized
            className="manifesto-photo"
          />
          <span className="manifesto-image-label">A SPACE TO BE YOURSELF</span>
        </div>
        <div className="manifesto-copy">
          <p className="eyebrow">A NOTE FROM THE STUDIO</p>
          <h2>Make space<br />for <em>yourself.</em></h2>
          <p>
            Still Form Studio is an exploration of everyday design — pared back,
            expressive, and open to interpretation. We make the canvas. You make
            it yours.
          </p>
          <a className="text-link" href="mailto:hello@stillformstudio.in">
            A little more about us <ArrowIcon />
          </a>
          <span className="manifesto-mark">S/F—001</span>
        </div>
      </section>

      <section className="closing-note">
        <p className="eyebrow">STILL FORM STUDIO · INDIA</p>
        <p>Wear what <em>feels like you.</em></p>
        <a href="#collection" aria-label="Back to collection"><ArrowIcon diagonal /></a>
      </section>

      <footer className="site-footer">
        <div className="footer-top">
          <a className="footer-wordmark" href="#top">STILL FORM<br /><span>STUDIO</span></a>
          <p>Considered everyday forms.<br />A quieter kind of statement.</p>
          <div className="footer-links">
            <a href="#collection">Shop collection</a>
            <a href="#story">Our approach</a>
            <a href="mailto:hello@stillformstudio.in">Get in touch</a>
            <a href="#top">Instagram ↗</a>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 STILL FORM STUDIO. ALL RIGHTS RESERVED.</span>
          <span>MADE WITH INTENTION · INDIA</span>
          <span>PRIVACY · SHIPPING · RETURNS</span>
        </div>
      </footer>

      {cartOpen && (
        <div className="drawer-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setCartOpen(false);
        }}>
          <aside className="cart-drawer" role="dialog" aria-modal="true" aria-labelledby="cart-title">
            <div className="drawer-heading">
              <div><p className="eyebrow">YOUR SELECTION</p><h2 id="cart-title">The bag <em>({itemCount})</em></h2></div>
              <button className="icon-button close-drawer" onClick={() => setCartOpen(false)} aria-label="Close bag"><CloseIcon /></button>
            </div>
            {cartDetails.length === 0 ? (
              <div className="empty-cart">
                <span className="empty-bag-icon"><BagIcon /></span>
                <h3>Your bag is taking a moment.</h3>
                <p>There is nothing here just yet. Find a piece that feels like you.</p>
                <button className="dark-button" onClick={() => setCartOpen(false)}>Explore the collection <ArrowIcon /></button>
              </div>
            ) : (
              <>
                <div className="cart-lines">
                  {cartDetails.map(({ product, quantity, size, color, sku, variant }) => {
                    const line = { productId: product.id, quantity, size, color };
                    const variantLabel = [size, color].filter(Boolean).join(" · ");
                    const unitPrice = getVariantPrice(product, variant);
                    const cartImage = variant?.image ?? product.image;
                    const variantAvailable = isVariantAvailable(variant);
                    const exceedsStock = variant?.stockQuantity !== undefined && quantity > variant.stockQuantity;

                    return (
                      <div className="cart-line" key={getCartLineKey(line)}>
                        <div className="cart-thumb"><Image src={cartImage} alt={variant?.color ? `${product.name} in ${variant.color}` : product.imageAlt} fill sizes="96px" unoptimized /></div>
                        <div className="cart-line-info">
                          <h3>{product.name}</h3>
                          <span>{formatPrice(unitPrice)}</span>
                          {variantLabel && <span className="cart-variant-note">{variantLabel}</span>}
                          {(variant?.sku ?? sku) && <span className="cart-variant-note">SKU · {variant?.sku ?? sku}</span>}
                          {!variantAvailable && <span className="cart-unavailable-note">This variant is currently unavailable.</span>}
                          {variantAvailable && exceedsStock && <span className="cart-unavailable-note">Only {variant?.stockQuantity} available. Reduce the quantity.</span>}
                          <div className="quantity-control">
                            <button onClick={() => updateQuantity(line, -1)} aria-label={`Remove one ${product.name}`}>−</button>
                            <span>{quantity}</span>
                            <button
                              onClick={() => updateQuantity(line, 1)}
                              aria-label={`Add one ${product.name}`}
                              disabled={!variantAvailable || exceedsStock || (variant?.stockQuantity !== undefined && quantity >= variant.stockQuantity)}
                            >+</button>
                          </div>
                        </div>
                        <strong>{formatPrice(unitPrice * quantity)}</strong>
                      </div>
                    );
                  })}
                </div>
                <div className="cart-summary">
                  <div><span>Subtotal</span><strong>{formatPrice(subtotal)}</strong></div>
                  <p>Shipping and taxes are calculated at checkout.</p>
                  <button className="dark-button checkout-button" disabled>Checkout — coming next <ArrowIcon /></button>
                  <span className="checkout-note">Checkout is not connected yet. This is a storefront preview.</span>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
