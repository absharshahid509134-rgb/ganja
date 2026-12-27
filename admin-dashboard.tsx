"use client";

import { useCallback, useEffect, useState } from "react";

type AdminProduct = {
  id: string;
  name: string;
  price: number;
  active: boolean;
  variants: Array<{ id: string; sku: string; size: string | null; color: string | null; stockQuantity: number | null; availability: "AVAILABLE" | "SOLD_OUT" }>;
};
type AdminOrder = {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  total: number;
  status: "PENDING" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED";
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  paymentMethod: "PREPAID" | "COD";
  createdAt: string;
  items: Array<{ productName: string; sku: string; quantity: number; unitPrice: number }>;
};

const money = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

export default function AdminDashboard() {
  const [token, setToken] = useState("");
  const [authenticated, setAuthenticated] = useState(false);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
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

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [productData, orderData] = await Promise.all([
        api("/api/admin/products"),
        api("/api/admin/orders"),
      ]);
      setProducts(productData.products);
      setOrders(orderData.orders);
      setAuthenticated(true);
      sessionStorage.setItem("sfs-admin-token", token);
    } catch (problem) {
      setAuthenticated(false);
      setError(problem instanceof Error ? problem.message : "Could not connect to the admin API.");
    } finally {
      setLoading(false);
    }
  }, [api, token]);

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

  async function updateOrder(order: AdminOrder, status: AdminOrder["status"]) {
    setError("");
    setNotice("");
    try {
      await api(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status } : item));
      setNotice(`${order.orderNumber} updated.`);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not update order.");
    }
  }

  function logout() {
    sessionStorage.removeItem("sfs-admin-token");
    setToken("");
    setAuthenticated(false);
    setProducts([]);
    setOrders([]);
  }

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
            <div><span>VISIBLE PRODUCTS</span><strong>{products.filter((item) => item.active).length}</strong></div>
            <div><span>ORDERS</span><strong>{orders.length}</strong></div>
            <div><span>OPEN ORDERS</span><strong>{orders.filter((item) => !["DELIVERED", "CANCELLED"].includes(item.status)).length}</strong></div>
          </div>

          <section className="admin-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">CATALOGUE</p><h2>Products</h2></div><span>{products.length} ITEMS</span></div>
            <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Product</th><th>Price</th><th>Variants</th><th>Visibility</th><th /></tr></thead><tbody>
              {products.map((product) => <tr key={product.id}><td><strong>{product.name}</strong><small>{product.id}</small></td><td>{money(product.price)}</td><td>{product.variants.length}</td><td><span className={product.active ? "admin-status is-active" : "admin-status"}>{product.active ? "Visible" : "Hidden"}</span></td><td><button className="admin-link-button" onClick={() => void toggleProduct(product)}>{product.active ? "Hide" : "Publish"}</button></td></tr>)}
            </tbody></table></div>
          </section>

          <section className="admin-panel">
            <div className="admin-panel-heading"><div><p className="admin-eyebrow">FULFILMENT</p><h2>Recent orders</h2></div><span>LAST 100</span></div>
            {orders.length === 0 ? <p className="admin-empty">No orders have been recorded yet.</p> : <div className="admin-orders">
              {orders.map((order) => <article className="admin-order" key={order.id}>
                <div className="admin-order-main"><div><strong>{order.orderNumber}</strong><span>{order.customerName} · {order.customerEmail}</span><small>{new Date(order.createdAt).toLocaleString("en-IN")}</small></div><div className="admin-order-total"><strong>{money(order.total)}</strong><span>{order.paymentMethod} · {order.paymentStatus}</span></div></div>
                <div className="admin-order-bottom"><span>{order.items.map((item) => `${item.productName} × ${item.quantity}`).join(" · ")}</span><label>Order status <select value={order.status} onChange={(event) => void updateOrder(order, event.target.value as AdminOrder["status"])}><option value="PENDING">Pending</option><option value="PROCESSING">Processing</option><option value="SHIPPED">Shipped</option><option value="DELIVERED">Delivered</option><option value="CANCELLED">Cancelled</option></select></label></div>
              </article>)}
            </div>}
          </section>
          <p className="admin-footnote">Order status changes to Cancelled restore finite stock reservations. Payment gateway notifications and Qikink fulfilment sync are not connected in this milestone.</p>
        </section>
      )}
    </main>
  );
}
