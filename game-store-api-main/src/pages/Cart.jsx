// src/pages/Cart.jsx
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getCartSummary, updateMyCartItem, removeFromMyCart, clearMyCart } from "../api/client.js";
import toast from "react-hot-toast";

export default function Cart() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      setLoading(true);
      const { items: list } = await getCartSummary(); // { items, total? }
      console.log("🛒 Sepet verisi (ham):", list); // Debug için
      
      if (Array.isArray(list)) {
        list.forEach((item, index) => {
          console.log(`🛒 Sepet ürün ${index}:`, {
            id: item.id,
            gameId: item.gameId,
            title: item.title,
            name: item.name,
            coverUrl: item.coverUrl,
            coverImage: item.coverImage,
            image: item.image,
            thumbnail: item.thumbnail,
            poster: item.poster,
            price: item.price,
            genre: item.genre
          });
        });
      }
      
      setItems(Array.isArray(list) ? list : []);
    } catch (e) {
      console.error(e);
      toast.error("Sepet yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (s, x) =>
          s +
          (Number(x.price) || 0) * (Number(x.qty ?? x.quantity ?? 1) || 1),
        0
      ),
    [items]
  );
  const tax = useMemo(() => +(subtotal * 0.18).toFixed(2), [subtotal]); // %18 KDV
  const total = useMemo(() => +(subtotal + tax).toFixed(2), [subtotal, tax]);

  async function updateQty(idLike, delta) {
    try {
      const it = items.find((i) => (i.gameId ?? i.id) === idLike);
      const curr = Number(it?.qty ?? it?.quantity ?? 1) || 1;
      const nextQty = Math.max(1, curr + delta);
      await updateMyCartItem(idLike, nextQty);
      await load();
    } catch (e) {
      console.error(e);
      toast.error("Adet güncellenemedi.");
    }
  }

  async function removeItem(idLike) {
    try {
      await removeFromMyCart(idLike);
      await load();
      toast.success("Sepetten çıkarıldı.");
    } catch (e) {
      console.error(e);
      toast.error("Kaldırılamadı.");
    }
  }

  async function clearAll() {
    try {
      // Toplu temizleme endpoint'in varsa onu kullan:
      // await cartApi.clear();
      await clearMyCart();
      setItems([]);
      toast.success("Sepet temizlendi.");
    } catch (e) {
      console.error(e);
      toast.error("Sepet temizlenemedi.");
    }
  }

  function checkout() {
    navigate("/checkout");
  }

  return (
    <div className="min-h-[60vh] m-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sepet</h1>
          <p className="opacity-70 text-sm">
            {items.length} ürün • Ara toplam ${subtotal.toFixed(2)}
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex gap-2">
            <button
              onClick={clearAll}
              className="px-3 py-2 rounded-xl bg-red-500 text-white hover:opacity-90"
            >
              Tümünü Temizle
            </button>
            <Link
              to="/game"
              className="px-3 py-2 rounded-xl bg-white text-slate-900 hover:opacity-90"
            >
              Alışverişe Devam Et
            </Link>
          </div>
        )}
      </div>

      {/* Yükleniyor / Boş durum */}
      {loading ? (
        <div className="mt-8 rounded-2xl border border-white/10 p-8 text-center opacity-80">
          Yükleniyor…
        </div>
      ) : items.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 p-8 text-center">
          <p className="text-lg">Sepetiniz boş.</p>
          <Link
            to="/game"
            className="inline-block mt-4 px-4 py-2 rounded-xl bg-white text-slate-900"
          >
            Mağazaya Git
          </Link>
        </div>
      ) : (
        <>
          {/* Ürün listesi */}
          <div className="mt-6 grid gap-4">
            {items.map((g) => {
              const idLike = g.gameId ?? g.id;
              const qty = Number(g.qty ?? g.quantity ?? 1) || 1;
              
              return (
                <div
                  key={idLike}
                  className="flex items-center gap-4 rounded-2xl bg-white/5 border border-white/10 p-4"
                >
                  {/* 9:16 küçük kapak */}
                  <div className="w-16 sm:w-20 aspect-[9/16] overflow-hidden rounded-lg">
                    <img
                      src={
                        (g.coverUrl && String(g.coverUrl).trim()) || 
                        `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 284'%3E%3Crect width='160' height='284' fill='%23374151'/%3E%3Ctext x='80' y='142' font-family='Arial' font-size='14' fill='white' text-anchor='middle' dominant-baseline='middle'%3E${encodeURIComponent(g.title || g.name || 'Game')}%3C/text%3E%3C/svg%3E`
                      }
                      alt={g.title || g.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        console.log("🖼️ Görsel yüklenemedi:", g.title || g.name, "URL:", e.currentTarget.src);
                        e.currentTarget.src = `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 284'%3E%3Crect width='160' height='284' fill='%23374151'/%3E%3Ctext x='80' y='142' font-family='Arial' font-size='14' fill='white' text-anchor='middle' dominant-baseline='middle'%3E${encodeURIComponent(g.title || g.name || 'Game')}%3C/text%3E%3C/svg%3E`;
                      }}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold truncate">{g.title || g.name}</h3>
                    <p className="opacity-70 text-sm">{g.genre || "Game"}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateQty(idLike, -1)}
                      className="h-8 w-8 rounded-lg border border-white/20 hover:bg-white/10"
                    >
                      −
                    </button>
                    <span className="px-2 tabular-nums">{qty}</span>
                    <button
                      onClick={() => updateQty(idLike, +1)}
                      className="h-8 w-8 rounded-lg border border-white/20 hover:bg-white/10"
                    >
                      +
                    </button>
                  </div>

                  <div className="w-20 text-right tabular-nums">
                    ${Number(g.price || 0).toFixed(2)}
                  </div>

                  <button
                    onClick={() => removeItem(idLike)}
                    className="ml-2 rounded-lg border border-white/20 px-3 py-1.5 hover:bg-white/10"
                  >
                    Kaldır
                  </button>
                </div>
              );
            })}
          </div>

          {/* Özet */}
          <div className="mt-6 rounded-2xl border border-white/10 p-4 sm:p-6 max-w-md ml-auto">
            <div className="flex justify-between py-1">
              <span className="opacity-80">Ara toplam</span>
              <span className="tabular-nums">${subtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="opacity-80">KDV (18%)</span>
              <span className="tabular-nums">${tax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between py-2 text-lg font-semibold">
              <span>Toplam</span>
              <span className="tabular-nums">${total.toFixed(2)}</span>
            </div>
            <button
              onClick={checkout}
              className="mt-3 w-full rounded-xl bg-emerald-500 px-4 py-2 text-white hover:opacity-90"
            >
              Ödeme Yap
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Başka sayfalardan sepete eklemek için:
 * await addToCart({ id, title, price, coverUrl, genre? }, qty?)
 */
export async function addToCart(game, qty = 1) {
  // API'ye yaz (client-only yok)
  // await cartApi.add(game.id, qty); // This line was removed as per the new_code
  // İsteyen componentler dinlerse haber ver (opsiyonel)
  window.dispatchEvent(new Event("cart:sync"));
}
