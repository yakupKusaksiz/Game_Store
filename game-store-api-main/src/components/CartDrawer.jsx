// src/components/CartDrawer.jsx
import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getCartSummary, updateMyCartItem, removeFromMyCart, clearMyCart, mapGameDtoToViewModel } from "../api/client.js";
import toast from "react-hot-toast";

// Sade bir SVG fallback (dosya gerektirmez)
function makeFallbackCover(title = "Game") {
  const safe = String(title).replace(/[&<>]/g, "");
  return `data:image/svg+xml,`+encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 96 171'>
      <defs>
        <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0' stop-color='#3b0764'/>
          <stop offset='1' stop-color='#0e7490'/>
        </linearGradient>
      </defs>
      <rect width='96' height='171' fill='url(#g)'/>
      <text x='50%' y='50%' font-family='Arial, sans-serif' font-size='12' fill='white' text-anchor='middle' dominant-baseline='middle'>${safe}</text>
    </svg>`
  );
}

export default function CartDrawer({ open, onClose }) {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sunucudan sepeti çek
  async function load() {
    try {
      setLoading(true);
      console.log("🛒 Sepet yükleniyor..."); // Debug için
      const cartData = await getCartSummary();
      console.log("🛒 Sepet API yanıtı:", cartData); // Debug için
      
      const list = cartData?.items || cartData || [];
      console.log("🛒 Sepet listesi:", list); // Debug için
      
      // DTO -> ViewModel eşlemesi (kapak, başlık vb.) - Library'deki gibi
      const mapped = (Array.isArray(list) ? list : []).map((dto, i) => {
        const vm = mapGameDtoToViewModel(dto, i);
        return vm;
      });
      
      console.log("🛒 Sepet mapped verisi:", mapped); // Debug için
      setItems(mapped);
    } catch (e) {
      console.error("❌ Sepet yükleme hatası:", e);
      toast.error("Sepet yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }

  // Drawer açıldığında veya ilk render'da yükle
  useEffect(() => {
    if (open) {
      console.log("🔧 Sepet açılıyor, yükleniyor..."); // Debug için
      load();
    }
  }, [open]);



  const subtotal = useMemo(
    () =>
      items.reduce(
        (s, x) =>
          s + (Number(x.price) || 0) * (Number(x.qty ?? x.quantity ?? 1) || 1),
        0
      ),
    [items]
  );
  const tax = useMemo(() => +(subtotal * 0.18).toFixed(2), [subtotal]);
  const total = useMemo(() => +(subtotal + tax).toFixed(2), [subtotal, tax]);

  async function updateQty(idLike, delta) {
    try {
      const it = items.find(
        (i) => (i.gameId ?? i.id) === (idLike)
      );
      const curr = Number(it?.qty ?? it?.quantity ?? 1) || 1;
      const nextQty = Math.max(1, curr + delta);
      await updateMyCartItem(idLike, nextQty);
      // İstersen optimistik güncelle:
      // setItems(items.map(i => ( (i.gameId ?? i.id)===idLike ? {...i, qty: nextQty} : i )));
      await load();
    } catch (e) {
      console.error(e);
      toast.error("Adet güncellenemedi.");
    }
  }

  async function removeItem(idLike) {
    try {
      await removeFromMyCart(idLike);
      // setItems(items.filter(i => (i.gameId ?? i.id)!==idLike));
      await load();
      toast.success("Sepetten çıkarıldı.");
    } catch (e) {
      console.error(e);
      toast.error("Kaldırılamadı.");
    }
  }

  async function clearAll() {
    try {
      // Backend'te toplu temizleme endpoint'in varsa onu kullan:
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
    onClose?.();
    navigate("/checkout");
  }

  return (
    <>
      {/* Arkaplan */}
      <div
        className={`fixed inset-0 bg-black/40 backdrop-blur-[1px] transition-opacity duration-300 ${
          open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
        style={{ zIndex: 60 }}
      />

      {/* Drawer */}
      <aside
        className={`fixed right-0 top-0 h-full w-[360px] max-w-[90vw] bg-gray-900 text-white border-l border-white/10
                    transform transition-transform duration-300 ease-in-out
                    ${open ? "translate-x-0" : "translate-x-full"}`}
        style={{ zIndex: 61 }}
        aria-hidden={!open}
        role="dialog"
        aria-label="Sepet"
      >
        {/* Üst bar */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <div className="min-w-0">
            <h2 className="text-lg font-bold">Sepet</h2>
            <p className="text-xs opacity-70">
              {items.length} ürün • Ara toplam ${subtotal.toFixed(2)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="h-9 px-3 rounded-lg border border-white/15 hover:bg-white/10"
            aria-label="Kapat"
          >
            ✕
          </button>
        </div>

        {/* Liste */}
        <div className="h-[calc(100vh-320px)] overflow-y-auto p-4 space-y-3">
          {loading ? (
            <div className="rounded-xl border border-white/10 p-6 text-center opacity-80">
              Yükleniyor…
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-white/10 p-6 text-center">
              <p className="opacity-90">Sepetiniz boş.</p>

            </div>
          ) : (
            <>

              {items.map((g) => {
                const idLike = g.gameId ?? g.id;
                const qty = Number(g.qty ?? g.quantity ?? 1) || 1;
                const coverSrc = (g.coverUrl && String(g.coverUrl).trim()) || 
                                 (g.coverImage && String(g.coverImage).trim()) ||
                                 (g.image && String(g.image).trim()) ||
                                 (g.thumbnail && String(g.thumbnail).trim()) ||
                                 (g.poster && String(g.poster).trim()) ||
                                 makeFallbackCover(g.title || g.name);
                
                console.log(`🖼️ Oyun ${g.title || g.name} için görsel URL:`, coverSrc); // Debug için
                console.log(`🖼️ Oyun verisi:`, g); // Debug için
                console.log(`🖼️ Oyun ID:`, idLike); // Debug için
                console.log(`🖼️ Oyun adı:`, g.title || g.name); // Debug için
                console.log(`🖼️ Oyun fiyatı:`, g.price); // Debug için
                
                return (
                  <div
                    key={idLike}
                    className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 p-3"
                  >
                    <div className="w-12 aspect-[9/16] overflow-hidden rounded-lg bg-gray-700 flex items-center justify-center relative">
                      <img
                        src={coverSrc}
                        alt={g.title || g.name}
                        className="h-full w-full object-cover"
                        loading="lazy"
                        onError={(e) => {
                          console.log("🖼️ Görsel yüklenemedi:", g.title || g.name, "URL:", e.currentTarget.src);
                          console.log("🖼️ Oyun verisi:", g);
                          
                          // Hata durumunda fallback SVG göster
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = makeFallbackCover(g.title || g.name);
                        }}
                        onLoad={() => {
                          console.log("🖼️ Görsel başarıyla yüklendi:", g.title || g.name, "URL:", coverSrc);
                        }}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold truncate">{g.title || g.name}</h3>
                      <p className="text-xs opacity-70">{g.genre || "Game"}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          onClick={() => updateQty(idLike, -1)}
                          className="h-7 w-7 rounded-md border border-white/20 hover:bg-white/10"
                          aria-label="Azalt"
                        >
                          −
                        </button>
                        <span className="px-2 tabular-nums">{qty}</span>
                        <button
                          onClick={() => updateQty(idLike, +1)}
                          className="h-7 w-7 rounded-md border border-white/20 hover:bg-white/10"
                          aria-label="Arttır"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="tabular-nums">${Number(g.price || 0).toFixed(2)}</div>
                      <button
                        onClick={() => removeItem(idLike)}
                        className="mt-2 text-xs rounded-md border border-white/20 px-2 py-1 hover:bg-white/10"
                      >
                        Kaldır
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Özet */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex justify-between text-sm">
            <span className="opacity-80">Ara toplam</span>
            <span className="tabular-nums">${subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="opacity-80">KDV (18%)</span>
            <span className="tabular-nums">${tax.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <span>Toplam</span>
            <span className="tabular-nums">${total.toFixed(2)}</span>
          </div>

          <div className="flex gap-2">
            <button
              onClick={clearAll}
              className="w-1/3 rounded-xl border border-red-400/40 text-red-300 px-3 py-2 hover:bg-red-500/10 text-sm"
            >
              Temizle
            </button>
            <button
              onClick={checkout}
              className="flex-1 rounded-xl bg-emerald-500 px-4 py-2 text-white hover:opacity-90"
            >
              Ödeme Yap
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
