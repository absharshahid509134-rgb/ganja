"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type OrderStatus = "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "REFUNDED";
type AdminProduct = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  mainCategory: string | null;
  subCategory: string | null;
  supplierSku: string | null;
  catalogueNumber: number | null;
  productCode: string;
  image: string;
  variants: Array<{ id: string; sku: string; size: string | null; color: string | null; stockQuantity: number | null; availability: "AVAILABLE" | "SOLD_OUT" }>;
};
type OrderItem = {
  id: string;
  productName: string;
  sku: string;
  size: string | null;
  color: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};
type OrderActivity = { id: string; type: string; message: string; actor: string; createdAt: string };
type AdminOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  total: number;
  subtotal: number;
  shippingFee: number;
  discountAmount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: "PREPAID" | "COD";
  paymentReference?: string | null;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  qikinkOrderId?: string | null;
  fulfillmentCarrier?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  adminNote?: string | null;
  shippingName: string;
  shippingPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  customerNote?: string | null;
  createdAt: string;
  updatedAt: string;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  items: OrderItem[];
  activities?: OrderActivity[];
};
type OrderStats = {
  totalOrders: number;
  openOrders: number;
  unpaidOrders: number;
  paidRevenue: number;
  byStatus: Partial<Record<OrderStatus, number>>;
};
type OrderDraft = {
  status: OrderStatus;
  fulfillmentCarrier: string;
  trackingNumber: string;
  trackingUrl: string;
  qikinkOrderId: string;
  adminNote: string;
};

const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const statusLabel = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function AdminDashboard() {
  const [token, setToken] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [orderStats, setOrderStats] = useState<OrderStats>({ totalOrders: 0, openOrders: 0, unpaidOrders: 0, paidRevenue: 0, byStatus: {} });
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [orderTotal, setOrderTotal] = useState(0);
  const [orderSearchInput, setOrderSearchInput] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("ALL");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [orderDraft, setOrderDraft] = useState<OrderDraft | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const response = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error ?? `Request failed (${response.status}).`);
    return payload;
  }, [token]);

  const loadOrders = useCallback(async (page = 1, overrides?: { q?: string; status?: string; paymentStatus?: string }) => {
    const params = new URLSearchParams({ page: String(page), pageSize: "20" });
    const q = overrides?.q ?? orderSearch;
    const status = overrides?.status ?? orderStatusFilter;
    const paymentStatus = overrides?.paymentStatus ?? paymentStatusFilter;
    if (q.trim()) params.set("q", q.trim());
    if (status !== "ALL") params.set("status", status);
    if (paymentStatus !== "ALL") params.set("paymentStatus", paymentStatus);
    const data = await api(`/api/admin/orders?${params.toString()}`);
    setOrders(data.orders as AdminOrder[]);
    setOrderPage(data.pagination.page);
    setOrderTotalPages(data.pagination.totalPages);
    setOrderTotal(data.pagination.total);
    setOrderStats(data.stats as OrderStats);
  }, [api, orderSearch, orderStatusFilter, paymentStatusFilter]);

  function handleLoadOrders(page: number, overrides?: { q?: string; status?: string; paymentStatus?: string }) {
    void loadOrders(page, overrides).catch((problem) => {
      setError(problem instanceof Error ? problem.message : "Could not load orders.");
    });
  }

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const productData = await api("/api/admin/products");
      setProducts(productData.products);
      await loadOrders(1);
      setAuthenticated(true);
      sessionStorage.setItem("sfs-admin-token", token);
    } catch (problem) {
      setAuthenticated(false);
      setError(problem instanceof Error ? problem.message : "Could not connect to the admin API.");
    } finally {
      setLoading(false);
    }
  }, [api, loadOrders, token]);

  useEffect(() => {
    const savedToken = sessionStorage.getItem("sfs-admin-token");
    if (savedToken) setToken(savedToken);
  }, []);

  useEffect(() => {
    if (token && !authenticated && !loading && sessionStorage.getItem("sfs-admin-token") === token) {
      void refresh();
    }
  }, [authenticated, loading, refresh, token]);

  async function toggleProduct(product: AdminProduct) {
    setError("");
    setNotice("");
    try {
      await api(`/api/admin/products/${encodeURIComponent(product.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ active: !product.active }),
      });
      setProducts((current) => current.map((item) => item.id === product.id ? { ...item, active: !item.active } : item));
      setNotice(`${product.name} is now ${product.active ? "hidden" : "visible"}.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update product.");
    }
  }

  async function openOrder(orderId: string) {
    setDetailLoading(true);
    setError("");
    try {
      const data = await api(`/api/admin/orders/${encodeURIComponent(orderId)}`);
      const order = data.order as AdminOrder;
      setSelectedOrder(order);
      setOrderDraft({
        status: order.status,
        fulfillmentCarrier: order.fulfillmentCarrier ?? "",
        trackingNumber: order.trackingNumber ?? "",
        trackingUrl: order.trackingUrl ?? "",
        qikinkOrderId: order.qikinkOrderId ?? "",
        adminNote: order.adminNote ?? "",
      });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not load order details.");
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrder || !orderDraft) return;
    setSavingOrder(true);
    setError("");
    setNotice("");
    try {
      const data = await api(`/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`, {
        method: "PATCH",
        body: JSON.stringify(orderDraft),
      });
      setSelectedOrder(data.order as AdminOrder);
      setOrderDraft({
        status: data.order.status,
        fulfillmentCarrier: data.order.fulfillmentCarrier ?? "",
        trackingNumber: data.order.trackingNumber ?? "",
        trackingUrl: data.order.trackingUrl ?? "",
        qikinkOrderId: data.order.qikinkOrderId ?? "",
        adminNote: data.order.adminNote ?? "",
      });
      await loadOrders(orderPage);
      setNotice(`${selectedOrder.orderNumber} was updated successfully.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not save order changes.");
    } finally {
      setSavingOrder(false);
    }
  }

  async function markCodCollected() {
    if (!selectedOrder || selectedOrder.paymentMethod !== "COD" || selectedOrder.paymentStatus !== "PENDING") return;
    setSavingOrder(true);
    setError("");
    setNotice("");
    try {
      const data = await api(`/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ codPaymentReceived: true }),
      });
      setSelectedOrder(data.order as AdminOrder);
      await loadOrders(orderPage);
      setNotice(`${selectedOrder.orderNumber} marked as COD payment received.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update COD payment status.");
    } finally {
      setSavingOrder(false);
    }
  }

  function logout() {
    sessionStorage.removeItem("sfs-admin-token");
    setToken("");
    setAuthenticated(false);
    setProducts([]);
    setOrders([]);
    setSelectedOrder(null);
    setOrderDraft(null);
  }

  const visibleProductCount = useMemo(() => products.filter((item) => item.active).length, [products]);
  const filteredProducts = useMemo(() => {
    const query = productSearch.trim().toLocaleLowerCase("en-IN");
    if (!query) return products;
    return products.filter((item) => [item.name, item.supplierSku, item.mainCategory, item.subCategory, item.productCode, String(item.catalogueNumber ?? "")]
      .some((value) => (value ?? "").toLocaleLowerCase("en-IN").includes(query)));
  }, [products, productSearch]);

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <a className="admin-wordmark" href="/">STILL FORM <span>STUDIO</span></a>
        <span>STORE ADMINISTRATION</span>
      </header>

      {!authenticated ? (
        <section className="admin-login">
          <p className="admin-eyebrow">PRIVATE WORKSPACE</p>
          <h1>Welcome <em>back.</em></h1>
          <p>Enter the server admin token configured in your <code>.env</code> file.</p>
          <form onSubmit={(event) => { event.preventDefault(); void refresh(); }}>
            <label htmlFor="admin-token">Admin API token</label>
            <input id="admin-token" type="password" autoComplete="current-password" value={token} onChange={(event) => setToken(event.target.value)} placeholder="Enter admin token" required />
            <button type="submit" disabled={loading || !token}>{loading ? "Connecting…" : "Open dashboard"}</button>
          </form>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <p className="admin-footnote">Keep this token private. This lightweight token login is intended as a development admin gate; replace it with individual authenticated admin accounts before a public production launch.</p>
        </section>
      ) : (
        <section className="admin-content">
          <div className="admin-heading-row">
            <div><p className="admin-eyebrow">OVERVIEW</p><h1>Store <em>dashboard.</em></h1></div>
            <div className="admin-actions"><button className="admin-secondary" onClick={() => void refresh()} disabled={loading}>Refresh</button><button className="admin-secondary" onClick={logout}>Log out</button></div>
          </div>
          {error && <p className="admin-error" role="alert">{error}</p>}
          {notice && <p className="admin-notice" role="status">{notice}</p>}
          <div className="admin-stats">
            <div><span>PRODUCTS</span><strong>{products.length}</strong></div>
            <div><span>VISIBLE PRODUCTS</span><strong>{visibleProductCount}</strong></div>
            <div><span>TOTAL ORDERS</span><strong>{orderStats.totalOrders}</strong></div>
            <div><span>OPEN ORDERS</span><strong>{orderStats.openOrders}</strong></div>
            <div><span>AWAITING PAYMENT</span><strong>{orderStats.unpaidOrders}</strong></div>
            <div><span>PAID REVENUE</span><strong>{money(orderStats.paidRevenue)}</strong></div>
          </div>

          <section className="admin-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">CATALOGUE</p><h2>Products</h2></div><span>{products.length} ITEMS</span></div>
            <p className="admin-footnote">Imported master catalogue. Listings stay hidden until you add a retail price, product images and confirmed variants. Supplier codes are preserved separately from your internal product codes.</p>
            <label className="admin-order-search admin-product-search"><span>SEARCH PRODUCTS</span><input value={productSearch} onChange={(event) => setProductSearch(event.target.value)} placeholder="Product name, Qikink SKU, category or catalogue number…" /></label>
            <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Supplier SKU</th><th>Price</th><th>Variants</th><th>Visibility</th><th /></tr></thead><tbody>
              {filteredProducts.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.mainCategory ?? "Uncategorised"} · {product.subCategory ?? "No subcategory"}</small><small>Catalogue #{product.catalogueNumber ?? "—"}</small></td><td>{product.supplierSku ?? "Not supplied"}</td><td>{product.price > 0 ? money(product.price) : "Not set"}</td><td>{product.variants.length || "Not configured"}</td><td><span className={product.active ? "admin-status is-active" : "admin-status"}>{product.active ? "Visible" : product.price > 0 && product.variants.some((variant) => variant.availability === "AVAILABLE") && !product.image.includes("product-placeholder") ? "Ready to publish" : "Draft"}</span></td><td><button className="admin-link-button" onClick={() => void toggleProduct(product)}>{product.active ? "Hide" : "Review"}</button></td></tr>)}
            </tbody></table></div>
            {filteredProducts.length === 0 && <p className="admin-empty">No products match this search.</p>}
            <p className="admin-footnote">Showing {filteredProducts.length} of {products.length} catalogue products.</p>
          </section>

          <section className="admin-panel admin-orders-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">FULFILMENT & CUSTOMER CARE</p><h2>Order management</h2></div><span>{orderTotal} MATCHING ORDERS</span></div>
            <form className="admin-order-filters" onSubmit={(event) => { event.preventDefault(); setOrderSearch(orderSearchInput); handleLoadOrders(1, { q: orderSearchInput }); }}>
              <label className="admin-order-search"><span>SEARCH ORDERS</span><input value={orderSearchInput} onChange={(event) => setOrderSearchInput(event.target.value)} placeholder="Order no., customer, email, phone, product, SKU…" /></label>
              <label><span>ORDER STATUS</span><select value={orderStatusFilter} onChange={(event) => { setOrderStatusFilter(event.target.value); handleLoadOrders(1, { status: event.target.value }); }}><option value="ALL">All statuses</option><option value="PENDING">Pending</option><option value="PROCESSING">Processing</option><option value="SHIPPED">Shipped</option><option value="DELIVERED">Delivered</option><option value="CANCELLED">Cancelled</option></select></label>
              <label><span>PAYMENT</span><select value={paymentStatusFilter} onChange={(event) => { setPaymentStatusFilter(event.target.value); handleLoadOrders(1, { paymentStatus: event.target.value }); }}><option value="ALL">All payments</option><option value="PENDING">Pending</option><option value="PAID">Paid</option><option value="FAILED">Failed</option><option value="REFUNDED">Refunded</option></select></label>
              <button type="submit" className="admin-filter-button">Search</button>
            </form>
            {orders.length === 0 ? <p className="admin-empty">No orders match these filters.</p> : <div className="admin-orders">
              {orders.map((order) => <article className={`admin-order ${selectedOrder?.id === order.id ? "is-selected" : ""}`} key={order.id}>
                <div className="admin-order-main">
                  <div><strong>{order.orderNumber}</strong><span>{order.customerName} · {order.customerEmail}</span><small>{dateTime(order.createdAt)}</small></div>
                  <div className="admin-order-total"><strong>{money(order.total)}</strong><span>{order.paymentMethod} · {statusLabel(order.paymentStatus)}</span><small>{order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)</small></div>
                </div>
                <div className="admin-order-bottom">
                  <span>{order.items.map((item) => `${item.productName} (${[item.size, item.color].filter(Boolean).join(" / ") || item.sku}) × ${item.quantity}`).join(" · ")}</span>
                  <button className="admin-manage-order-button" onClick={() => void openOrder(order.id)}>{detailLoading && selectedOrder?.id === order.id ? "Loading…" : "Manage order ↗"}</button>
                </div>
              </article>)}
            </div>}
            <div className="admin-pagination"><span>Page {orderPage} of {orderTotalPages} · {orderTotal} orders</span><div><button className="admin-secondary" disabled={orderPage <= 1} onClick={() => handleLoadOrders(orderPage - 1)}>Previous</button><button className="admin-secondary" disabled={orderPage >= orderTotalPages} onClick={() => handleLoadOrders(orderPage + 1)}>Next</button></div></div>
          </section>

          {selectedOrder && orderDraft && (
            <section className="admin-panel admin-order-detail" aria-labelledby="order-detail-heading">
              <div className="admin-panel-heading"><div><p className="admin-eyebrow">ORDER WORKSPACE</p><h2 id="order-detail-heading">{selectedOrder.orderNumber}</h2><span className="admin-detail-subtitle">Placed {dateTime(selectedOrder.createdAt)} · Last updated {dateTime(selectedOrder.updatedAt)}</span></div><button className="admin-secondary" onClick={() => { setSelectedOrder(null); setOrderDraft(null); }}>Close details</button></div>
              <div className="admin-order-detail-grid">
                <div className="admin-detail-main">
                  <form className="admin-detail-form" onSubmit={saveOrder}>
                    <div className="admin-detail-section-heading"><h3>Order & fulfilment</h3><span>Changes are recorded in the activity log</span></div>
                    <label><span>ORDER STATUS</span><select value={orderDraft.status} onChange={(event) => setOrderDraft({ ...orderDraft, status: event.target.value as OrderStatus })}><option value="PENDING">Pending</option><option value="PROCESSING">Processing</option><option value="SHIPPED">Shipped</option><option value="DELIVERED">Delivered</option><option value="CANCELLED" disabled={selectedOrder.paymentStatus === "PAID"}>Cancelled (refund required first for paid orders)</option></select></label>
                    <div className="admin-form-grid">
                      <label><span>COURIER / CARRIER</span><input value={orderDraft.fulfillmentCarrier} onChange={(event) => setOrderDraft({ ...orderDraft, fulfillmentCarrier: event.target.value })} placeholder="e.g. Delhivery" /></label>
                      <label><span>TRACKING NUMBER</span><input value={orderDraft.trackingNumber} onChange={(event) => setOrderDraft({ ...orderDraft, trackingNumber: event.target.value })} placeholder="Shipment AWB / tracking ID" /></label>
                    </div>
                    <label><span>TRACKING URL (HTTPS)</span><input type="url" value={orderDraft.trackingUrl} onChange={(event) => setOrderDraft({ ...orderDraft, trackingUrl: event.target.value })} placeholder="https://carrier.example/track/…" /></label>
                    <label><span>QIKINK ORDER ID</span><input value={orderDraft.qikinkOrderId} onChange={(event) => setOrderDraft({ ...orderDraft, qikinkOrderId: event.target.value })} placeholder="Add Qikink reference when submitted" /></label>
                    <label><span>INTERNAL NOTE (NOT VISIBLE TO CUSTOMER)</span><textarea rows={4} value={orderDraft.adminNote} onChange={(event) => setOrderDraft({ ...orderDraft, adminNote: event.target.value })} placeholder="Add an internal note for this order…" /></label>
                    <div className="admin-detail-actions"><button className="admin-filter-button" type="submit" disabled={savingOrder}>{savingOrder ? "Saving changes…" : "Save order changes"}</button><span>Payment status is updated only by verified gateway events.</span></div>
                  </form>

                  <div className="admin-detail-section">
                    <div className="admin-detail-section-heading"><h3>Items ordered</h3><span>{selectedOrder.items.length} line item(s)</span></div>
                    <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product / variant</th><th>SKU</th><th>Qty</th><th>Unit price</th><th>Total</th></tr></thead><tbody>
                      {selectedOrder.items.map((item) => <tr key={item.id}><td><strong>{item.productName}</strong><small>{[item.size, item.color].filter(Boolean).join(" / ") || "Standard"}</small></td><td>{item.sku}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td>{money(item.lineTotal)}</td></tr>)}
                    </tbody></table></div>
                    <div className="admin-order-totals"><span>Subtotal <strong>{money(selectedOrder.subtotal)}</strong></span><span>Shipping <strong>{money(selectedOrder.shippingFee)}</strong></span>{selectedOrder.discountAmount > 0 && <span>Discount <strong>−{money(selectedOrder.discountAmount)}</strong></span>}<span className="admin-grand-total">Order total <strong>{money(selectedOrder.total)}</strong></span></div>
                  </div>
                  <div className="admin-detail-section">
                    <div className="admin-detail-section-heading"><h3>Order activity</h3><span>Latest first</span></div>
                    {!selectedOrder.activities?.length ? <p className="admin-empty">No order activity recorded yet.</p> : <div className="admin-activity-list">{selectedOrder.activities.map((activity) => <div className="admin-activity-item" key={activity.id}><span className="admin-activity-dot" /><div><strong>{statusLabel(activity.type)}</strong><p>{activity.message}</p><small>{dateTime(activity.createdAt)} · {activity.actor}</small></div></div>)}</div>}
                  </div>
                </div>

                <aside className="admin-detail-sidebar">
                  <div className="admin-detail-card"><p className="admin-eyebrow">CUSTOMER</p><strong>{selectedOrder.customerName}</strong><a href={`mailto:${selectedOrder.customerEmail}`}>{selectedOrder.customerEmail}</a><a href={`tel:${selectedOrder.customerPhone}`}>{selectedOrder.customerPhone}</a>{selectedOrder.customerNote && <p className="admin-customer-note">Customer note: {selectedOrder.customerNote}</p>}</div>
                  <div className="admin-detail-card"><p className="admin-eyebrow">SHIP TO</p><strong>{selectedOrder.shippingName}</strong><span>{selectedOrder.shippingPhone}</span><p>{selectedOrder.addressLine1}{selectedOrder.addressLine2 ? `, ${selectedOrder.addressLine2}` : ""}<br />{selectedOrder.city}, {selectedOrder.state} {selectedOrder.postalCode}<br />{selectedOrder.country}</p></div>
                  <div className="admin-detail-card"><p className="admin-eyebrow">PAYMENT</p><strong>{money(selectedOrder.total)}</strong><span>{selectedOrder.paymentMethod} · {statusLabel(selectedOrder.paymentStatus)}</span>{selectedOrder.paymentReference && <small>Payment ref: {selectedOrder.paymentReference}</small>}{selectedOrder.razorpayOrderId && <small>Gateway order: {selectedOrder.razorpayOrderId}</small>}{selectedOrder.razorpayPaymentId && <small>Gateway payment: {selectedOrder.razorpayPaymentId}</small>}{selectedOrder.paymentMethod === "COD" && selectedOrder.paymentStatus === "PENDING" && <button className="admin-cod-button" type="button" onClick={() => void markCodCollected()} disabled={savingOrder}>{savingOrder ? "Saving…" : "Mark COD received"}</button>}</div>
                  <div className="admin-detail-card"><p className="admin-eyebrow">SHIPMENT</p><strong>{selectedOrder.fulfillmentCarrier || "Carrier not assigned"}</strong><span>{selectedOrder.trackingNumber || "Tracking number not added"}</span>{selectedOrder.trackingUrl && <a href={selectedOrder.trackingUrl} target="_blank" rel="noreferrer">Open tracking page ↗</a>}{selectedOrder.qikinkOrderId && <small>Qikink: {selectedOrder.qikinkOrderId}</small>}{selectedOrder.shippedAt && <small>Shipped {dateTime(selectedOrder.shippedAt)}</small>}{selectedOrder.deliveredAt && <small>Delivered {dateTime(selectedOrder.deliveredAt)}</small>}{selectedOrder.cancelledAt && <small>Cancelled {dateTime(selectedOrder.cancelledAt)}</small>}</div>
                </aside>
              </div>
            </section>
          )}

          <p className="admin-footnote">Paid orders cannot be cancelled until the refund is processed separately. Payment status is read-only and changes only after verified payment events. Shipment references and internal notes are stored in the order record; Qikink automation and customer notifications are separate integrations.</p>
        </section>
      )}
    </main>
  );
}
