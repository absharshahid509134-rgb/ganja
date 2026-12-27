export type CartLine = {
  productId: string;
  quantity: number;
  /** The selected product-matrix variant, when the cart was created with the newer model. */
  variantId?: string;
  sku?: string;
  size?: string;
  color?: string;
};

export const CART_STORAGE_KEY = "still-form-cart";

/** Keep the historical size/colour key so carts saved by the previous milestone remain valid. */
export function getCartLineKey(line: CartLine) {
  return [line.productId, line.size ?? "", line.color ?? ""].join("::");
}

export function addCartLine(lines: CartLine[], incoming: CartLine): CartLine[] {
  const key = getCartLineKey(incoming);
  const existing = lines.find((line) => getCartLineKey(line) === key);

  if (existing) {
    return lines.map((line) =>
      getCartLineKey(line) === key
        ? {
            ...line,
            ...incoming,
            quantity: line.quantity + incoming.quantity,
          }
        : line,
    );
  }

  return [...lines, incoming];
}
