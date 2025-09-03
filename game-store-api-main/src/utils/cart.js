// src/utils/cart.js
import {
  addToCartApi,      // POST /cart/items { productId, quantity }
  getCartSummary,    // GET  /cart       -> { items: [{ productId, quantity }], ... }
  // İsteğe göre ekleyin/uyarlayın:
  // getCartItems,   // GET  /cart/items -> [{ productId, quantity, ... }]
  // updateCartItem, // PATCH /cart/items/:productId { quantity }
  // removeCartItem, // DELETE /cart/items/:productId
  // clearCartApi,   // DELETE /cart  (veya POST /cart/clear)
} from "../api/client.js";

/** Sepete ekle (qty varsayılan 1). Başarılıysa 'cart-changed' event'i yollar. */
export async function addToCart(productId, qty = 1) {
  const res = await addToCartApi(productId, qty);
  try { window.dispatchEvent(new Event("cart-changed")); } catch {}
  return res;
}

/** Sepet özetini getirir. { items: [{productId, quantity}], ... } */
export async function fetchCartSummary() {
  return await getCartSummary();
}

/** Sepetteki toplam adet (özet üzerinden). */
export async function getCartCount() {
  const summary = await fetchCartSummary();
  return Array.isArray(summary?.items)
    ? summary.items.reduce((s, it) => s + (Number(it.quantity) || 1), 0)
    : 0;
}

/* --- Opsiyonel ek uçlarınız varsa açın ve client.js'e ekleyin ---
export async function fetchCartItems() {
  return await getCartItems();
}

export async function updateCartQty(productId, quantity) {
  const res = await updateCartItem(productId, { quantity });
  try { window.dispatchEvent(new Event("cart-changed")); } catch {}
  return res;
}

export async function removeFromCart(productId) {
  const res = await removeCartItem(productId);
  try { window.dispatchEvent(new Event("cart-changed")); } catch {}
  return res;
}

export async function clearCart() {
  const res = await clearCartApi();
  try { window.dispatchEvent(new Event("cart-changed")); } catch {}
  return res;
}
------------------------------------------------------------------- */
