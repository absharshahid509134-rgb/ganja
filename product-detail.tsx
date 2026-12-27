"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { addCartLine, CART_STORAGE_KEY, getCartLineKey, type CartLine } from "@/lib/cart";
import {
  getVariantForSelection,
  getVariantPrice,
  isVariantAvailable,
  type Product,
} from "@/lib/products";

type ProductDetailProps = { product: Product };

const formatPrice = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

function ArrowIcon({ diagonal = false }: { diagonal?: boolean }) {
  return diagonal ? (
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9" /></svg>
  ) : (
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10h13M10 4l6 6-6 6" /></svg>
  );
}

function BagIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 8.5h13l1 12h-15l1-12Z" /><path d="M9 9V6a3 3 0 0 1 6 0v3" /></svg>;
}

function readCart(): CartLine[] {
  try {
    const value = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!value) return [];
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((line): line is CartLine =>
      typeof line === "object" && line !== null &&
      "productId" in line && typeof line.productId === "string" &&
      "quantity" in line && typeof line.quantity === "number" && line.quantity > 0,
    );
  } catch {
    return [];
  }
}

export default function ProductDetail({ product }: ProductDetailProps) {
  const [activeImage, setActiveImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState(product.colors[0]?.name ?? "");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);

  const hasSizeOptions = product.sizes.length > 0;
  const hasColorOptions = product.colors.length > 0;
  const selectedVariant = getVariantForSelection(
    product,
    hasSizeOptions ? selectedSize : undefined,
    hasColorOptions ? selectedColor : undefined,
  );
  const selectedVariantIsAvailable = isVariantAvailable(selectedVariant);
  const selectedPrice = getVariantPrice(product, selectedVariant);
  const quantityLimit = Math.min(10, selectedVariant?.stockQuantity ?? 10);

  const gallery = useMemo(() => {
    const baseGallery = product.gallery.length > 0
      ? product.gallery
      : [{ src: product.image, alt: product.imageAlt }];

    if (selectedVariant?.image && !baseGallery.some((image) => image.src === selectedVariant.image)) {
      return [
        { src: selectedVariant.image, alt: `${product.name} in ${selectedColor}` },
        ...baseGallery,
      ];
    }
    return baseGallery;
  }, [product, selectedColor, selectedVariant?.image]);

  const currentImage = gallery[activeImage] ?? gallery[0];

  function sizeIsAvailable(size: string) {
    const variant = getVariantForSelection(
      product,
      size,
      hasColorOptions ? selectedColor : undefined,
    );
    return isVariantAvailable(variant);
  }

  function colorIsAvailable(colorName: string) {
    // Keep a colour selectable when it has any available size. If the current size
    // is not offered in that colour, changeColor clears the old size selection.
    return product.variants.some(
      (variant) => variant.color === colorName && isVariantAvailable(variant),
    );
  }

  function handleAddToBag() {
    if (hasSizeOptions && !selectedSize) {
      setError("Please select a size before adding this piece to your bag.");
      return;
    }
    if (hasColorOptions && !selectedColor) {
      setError("Please select a colour before adding this piece to your bag.");
      return;
    }
    if (!selectedVariant || !selectedVariantIsAvailable) {
      setError("This size and colour combination is currently unavailable. Please choose another option.");
      return;
    }

    const incoming: CartLine = {
      productId: product.id,
      variantId: selectedVariant.id,
      sku: selectedVariant.sku,
      quantity: Math.min(quantity, quantityLimit),
      ...(selectedVariant.size ? { size: selectedVariant.size } : {}),
      ...(selectedVariant.color ? { color: selectedVariant.color } : {}),
    };

    const currentCart = readCart();
    const existingLine = currentCart.find((line) => getCartLineKey(line) === getCartLineKey(incoming));
    if (
      selectedVariant.stockQuantity !== undefined &&
      (existingLine?.quantity ?? 0) + incoming.quantity > selectedVariant.stockQuantity
    ) {
      const remaining = Math.max(0, selectedVariant.stockQuantity - (existingLine?.quantity ?? 0));
      setError(remaining > 0
        ? `Only ${remaining} more can be added for this variant.`
        : "The available quantity for this variant is already in your bag.");
      return;
    }

    const nextCart = addCartLine(currentCart, incoming);
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
    setError("");
    setAdded(true);
  }

  function changeSize(size: string) {
    setSelectedSize(size);
    setQuantity(1);
    setError("");
    setAdded(false);
    setActiveImage(0);
  }

  function changeColor(color: string) {
    const currentSizeStillAvailable = !hasSizeOptions || isVariantAvailable(
      getVariantForSelection(product, selectedSize, color),
    );
    setSelectedColor(color);
    if (!currentSizeStillAvailable) setSelectedSize("");
    setQuantity(1);
    setError("");
    setAdded(false);
    setActiveImage(0);
  }

  return (
    <main className="product-page">
      <div className="announcement-bar">
        <span>Thoughtful pieces. Everyday presence.</span>
        <span className="announcement-right">Made to feel like you.</span>
      </div>

      <header className="site-header product-site-header">
        <nav className="desktop-nav" aria-label="Main navigation">
          <Link href="/#collection">Shop</Link>
          <Link href="/#story">Our approach</Link>
          <Link href="/#journal">Journal</Link>
        </nav>
        <Link className="wordmark" href="/" aria-label="Still Form Studio home">
          <span>STILL FORM</span>
          <small>STUDIO · INDIA</small>
        </Link>
        <div className="header-actions">
          <a className="account-link" href="mailto:hello@stillformstudio.in">Contact</a>
          <Link className="bag-button icon-button product-bag-link" href="/?bag=1" aria-label="Open shopping bag">
            <BagIcon /><span>Bag</span>
          </Link>
        </div>
      </header>

      <div className="product-breadcrumb">
        <Link href="/">Home</Link><span>/</span><Link href="/#collection">Shop</Link><span>/</span><span>{product.name}</span>
      </div>

      <section className="product-detail-layout" aria-labelledby="product-title">
        <div className="product-gallery">
          <div className="product-main-image" style={{ backgroundColor: product.tone }}>
            <Image
              src={currentImage.src}
              alt={currentImage.alt}
              fill
              priority
              sizes="(max-width: 760px) 100vw, 58vw"
              unoptimized
              className="product-detail-photo"
            />
            {product.label && <span className="product-label">{product.label}</span>}
            <span className="image-counter">{String(activeImage + 1).padStart(2, "0")} / {String(gallery.length).padStart(2, "0")}</span>
          </div>
          {gallery.length > 1 && (
            <div className="product-thumbnails" aria-label="Product images">
              {gallery.map((image, index) => (
                <button
                  className={activeImage === index ? "product-thumbnail active" : "product-thumbnail"}
                  key={image.src}
                  onClick={() => setActiveImage(index)}
                  aria-label={`View image ${index + 1}`}
                  aria-pressed={activeImage === index}
                >
                  <Image src={image.src} alt="" fill sizes="100px" unoptimized />
                </button>
              ))}
            </div>
          )}
          <p className="gallery-caption">STILL FORM OBJECTS · {product.productCode}</p>
        </div>

        <div className="product-detail-copy">
          <p className="eyebrow">{product.category.toUpperCase()} · THE FIRST EDIT</p>
          <h1 id="product-title">{product.name}</h1>
          <p className="product-detail-price">{formatPrice(selectedPrice)}</p>
          <p className="product-detail-description">{product.description}</p>

          <div className="product-detail-rule" />

          {hasSizeOptions && (
            <fieldset className="option-group">
              <legend className="option-heading">
                <span>Choose a size</span>
                <span>{selectedSize || "Select one"}</span>
              </legend>
              <div className="size-options">
                {product.sizes.map((size) => {
                  const available = sizeIsAvailable(size);
                  return (
                    <button
                      type="button"
                      className={`${selectedSize === size ? "size-option selected" : "size-option"}${available ? "" : " unavailable"}`}
                      key={size}
                      onClick={() => changeSize(size)}
                      disabled={!available}
                      aria-label={`Size ${size}${available ? "" : " — sold out"}`}
                      aria-pressed={selectedSize === size}
                      title={available ? `Select size ${size}` : `${size} is currently unavailable`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
              <span className="option-helper">Unavailable sizes are disabled. Confirm measurements against the final supplier size chart.</span>
            </fieldset>
          )}

          {hasColorOptions && (
            <fieldset className="option-group color-group">
              <legend className="option-heading">
                <span>Choose a colour</span>
                <span>{selectedColor || "Select one"}</span>
              </legend>
              <div className="color-options">
                {product.colors.map((color) => {
                  const available = colorIsAvailable(color.name);
                  return (
                    <button
                      type="button"
                      className={`${selectedColor === color.name ? "color-option selected" : "color-option"}${available ? "" : " unavailable"}`}
                      key={color.name}
                      onClick={() => changeColor(color.name)}
                      disabled={!available}
                      aria-label={`Choose ${color.name}${available ? "" : " — unavailable for the selected size"}`}
                      aria-pressed={selectedColor === color.name}
                      title={`${color.name}${available ? "" : " — unavailable"}`}
                    >
                      <span style={{ backgroundColor: color.hex }} />
                    </button>
                  );
                })}
              </div>
              <span className="color-name-label">{selectedColor}</span>
            </fieldset>
          )}

          <div className="variant-status" aria-live="polite">
            {selectedVariant ? (
              <>
                <span className={selectedVariantIsAvailable ? "availability-dot" : "availability-dot sold-out"} />
                <span>{selectedVariantIsAvailable ? "Available" : "Sold out"}</span>
                <span className="variant-sku">SKU · {selectedVariant.sku}</span>
              </>
            ) : (
              <span>{hasSizeOptions ? "Select a size to see availability and SKU." : "Choose your preferred option."}</span>
            )}
          </div>

          <div className="quantity-row">
            <span>Quantity</span>
            <div className="detail-quantity-control" aria-label="Quantity">
              <button
                type="button"
                onClick={() => { setQuantity((value) => Math.max(1, value - 1)); setAdded(false); }}
                aria-label="Decrease quantity"
                disabled={quantity <= 1}
              >−</button>
              <span aria-live="polite">{quantity}</span>
              <button
                type="button"
                onClick={() => { setQuantity((value) => Math.min(quantityLimit, value + 1)); setAdded(false); }}
                aria-label="Increase quantity"
                disabled={quantity >= quantityLimit}
              >+</button>
            </div>
          </div>

          {selectedVariant?.stockQuantity !== undefined && (
            <p className="inventory-note">{selectedVariant.stockQuantity > 0 ? `${selectedVariant.stockQuantity} available` : "Currently unavailable"}</p>
          )}
          {error && <p className="product-form-error" role="alert">{error}</p>}
          <button
            type="button"
            className="dark-button add-to-bag-button"
            onClick={handleAddToBag}
            disabled={Boolean(selectedVariant) && !selectedVariantIsAvailable}
          >
            {added ? "Added to your bag" : "Add to bag"}<ArrowIcon />
          </button>
          {added && (
            <div className="added-confirmation" role="status">
              <span>Your selection has been saved.</span>
              <Link href="/?bag=1">View your bag <ArrowIcon /></Link>
            </div>
          )}
          <p className="product-detail-note">Taxes, delivery and final availability will be confirmed at checkout. Online checkout is not connected yet.</p>

          <div className="product-info-accordions">
            <details open>
              <summary>About this piece <span>+</span></summary>
              <p>{product.detailNote}</p>
            </details>
            <details>
              <summary>Delivery & returns <span>+</span></summary>
              <p>Delivery timelines, shipping charges and return eligibility will be published once your fulfilment and returns policies are finalised.</p>
            </details>
            <details>
              <summary>Care <span>+</span></summary>
              <p>Care instructions depend on the final Qikink product blank and print method. Confirm the supplier guidance before publishing.</p>
            </details>
          </div>

          <Link className="back-to-shop-link" href="/#collection"><ArrowIcon diagonal /> Back to the collection</Link>
        </div>
      </section>

      <section className="product-detail-footnote">
        <p className="eyebrow">STILL FORM STUDIO · INDIA</p>
        <p>Wear what <em>feels like you.</em></p>
        <Link href="/#collection">Explore the collection <ArrowIcon /></Link>
      </section>
    </main>
  );
}
