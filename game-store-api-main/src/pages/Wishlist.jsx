// src/pages/Wishlist.jsx
import { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  getWishlistItems,
  removeFromWishlist,
  addToCartApi,
  mapGameDtoToViewModel,
  // İsteğe bağlı toplu silme endpoint'in varsa aç:
  // clearWishlist,
} from "../api/client.js";

function makeFallbackCover(title = "Game") {
  const safe = String(title).replace(/[&<>]/g, "");
  return (
    "data:image/svg+xml," +
    encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 360'>
        <defs>
          <linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>
            <stop offset='0' stop-color='#3b0764'/>
            <stop offset='1' stop-color='#0e7490'/>
          </linearGradient>
        </defs>
        <rect width='640' height='360' fill='url(#g)'/>
        <text x='50%' y='50%' font-family='Arial, sans-serif' font-size='28' fill='white' text-anchor='middle' dominant-baseline='middle'>${safe}</text>
      </svg>`
    )
  );
}



export default function Wishlist() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const total = useMemo(
    () => items.reduce((s, x) => s + (Number(x.price) || 0), 0),
    [items]
  );

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      console.log("💝 İstek listesi yükleniyor..."); // Debug için
      const list = await getWishlistItems(); // [{ id, title, price, coverUrl, genre, rating, ... }]
      console.log("💝 İstek listesi API yanıtı:", list); // Debug için
      
      // DTO -> ViewModel eşlemesi (kapak, başlık vb.) - Library'deki gibi
      const mapped = (Array.isArray(list) ? list : []).map((dto, i) => {
        const vm = mapGameDtoToViewModel(dto, i);
        return vm;
      });
      
      console.log("💝 İstek listesi mapped verisi:", mapped); // Debug için
      setItems(mapped);
    } catch (e) {
      console.error("❌ İstek listesi yükleme hatası:", e);
      toast.error("İstek listesi yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    window.addEventListener("wishlist-changed", onChange);
    window.addEventListener("auth-changed", onChange);
    return () => {
      window.removeEventListener("wishlist-changed", onChange);
      window.removeEventListener("auth-changed", onChange);
    };
  }, [refresh]);

  // --- İşlemler ---
  const removeItem = async (id, title) => {
    try {
      await removeFromWishlist(id);
      toast.success(`"${title || "Oyun"}" kaldırıldı`);
      await refresh();
      window.dispatchEvent(new Event("wishlist-changed"));
    } catch (e) {
      console.error(e);
      toast.error("Kaldırılamadı.");
    }
  };

  const clearAll = async () => {
    if (!items.length) return;
    const ok = window.confirm("Tüm istek listesini temizlemek istiyor musun?");
    if (!ok) return;

    try {
      // Eğer toplu silme endpoint'in varsa:
      // await clearWishlist();
      // Yoksa tek tek sil:
      await Promise.all(items.map((g) => removeFromWishlist(g.id)));
      toast.success("İstek listesi temizlendi");
      await refresh();
      window.dispatchEvent(new Event("wishlist-changed"));
    } catch (e) {
      console.error(e);
      toast.error("Temizlenemedi.");
    }
  };

  const moveToCart = async (game) => {
    try {
      await addToCartApi(game.id, 1);
      await removeFromWishlist(game.id);
      toast.success(`${game.title} sepete taşındı`);
      window.dispatchEvent(new Event("cart-changed"));
      window.dispatchEvent(new Event("wishlist-changed"));
      await refresh();
    } catch (e) {
      console.error(e);
      toast.error("Sepete taşınamadı.");
    }
  };

  const playGame = (g) => {
    // Burada gerçek “launch” endpoint’in varsa çağır:
    // await api.post(`/library/${g.id}/launch`)
    toast(`"${g.title}" başlatılıyor…`);
    navigate(`/game/${g.id}`);
  };

  // ================== UI ==================
  return (
    <div className="min-h-[60vh] m-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">İstek Listesi</h1>
          <p className="opacity-70 text-sm">
            {items.length} oyun · Toplam: ${total.toFixed(2)}
          </p>

        </div>

        {items.length > 0 && (
          <div className="flex gap-2">
            <button
              onClick={clearAll}
              className="px-3 py-2 rounded-xl bg-red-500 text-white hover:opacity-90"
              disabled={loading}
            >
              Tümünü Temizle
            </button>
            <Link
              to="/game"
              className="px-3 py-2 rounded-xl bg-white text-slate-900 hover:opacity-90"
            >
              Mağazaya Dön
            </Link>
          </div>
        )}
      </div>

      {loading && (
        <div className="mt-8 rounded-2xl border border-white/10 p-8 text-center opacity-80">
          Yükleniyor…
        </div>
      )}

      {/* Boş durum */}
      {!loading && items.length === 0 && (
        <div className="mt-8 rounded-2xl border border-white/10 p-8 text-center">
          <p className="text-lg">İstek listende oyun yok.</p>
          <p className="opacity-70 mt-1">
            Mağazadan bir oyunu <b>İstek Listesi</b>’ne ekle, burada görünsün.
          </p>
          <Link
            to="/game"
            className="inline-block mt-4 px-4 py-2 rounded-xl bg-white text-slate-900"
          >
            Mağazaya Git
          </Link>
        </div>
      )}

      {/* Liste */}
      {!loading && items.length > 0 && (
        <>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((g) => {
            const coverSrc = (g.coverUrl && String(g.coverUrl).trim()) || 
                             (g.coverImage && String(g.coverImage).trim()) ||
                             (g.image && String(g.image).trim()) ||
                             (g.thumbnail && String(g.thumbnail).trim()) ||
                             (g.poster && String(g.poster).trim()) ||
                             makeFallbackCover(g.title);
            console.log(`🖼️ İstek listesi - Oyun ${g.title} için görsel URL:`, coverSrc); // Debug için
            console.log(`🖼️ İstek listesi - Oyun verisi:`, g); // Debug için
            
            return (
              <article
                key={g.id}
                className="rounded-2xl overflow-hidden bg-white/5 border border-white/10"
              >
                {/* Görsel: 16:9 */}
                <div className="relative w-full aspect-[16/9] max-h-40 md:max-h-48 overflow-hidden">
                  <img
                    src={coverSrc}
                    alt={g.title}
                    className="absolute inset-0 h-full w-full object-cover"
                    loading="lazy"
                    onError={(e) => {
                      console.log("🖼️ İstek listesi - Görsel yüklenemedi:", g.title, "URL:", e.currentTarget.src);
                      console.log("🖼️ İstek listesi - Oyun verisi:", g);
                      
                      // Hata durumunda fallback SVG göster
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = makeFallbackCover(g.title);
                    }}
                    onLoad={() => {
                      console.log("🖼️ İstek listesi - Görsel başarıyla yüklendi:", g.title, "URL:", coverSrc);
                    }}
                  />
                  {g.badge && (
                    <span className="absolute left-3 top-3 rounded-lg bg-black/60 px-2 py-1 text-xs">
                      {g.badge}
                    </span>
                  )}
                  {g.rating && (
                    <span className="absolute right-3 top-3 rounded-lg bg-black/60 px-2 py-1 text-xs">
                      ★ {Number(g.rating).toFixed(1)}
                    </span>
                  )}
                </div>

                <div className="p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-semibold truncate">{g.title}</h3>
                    <div className="shrink-0 rounded-lg bg-white text-slate-900 px-2 py-1 text-sm">
                      {Number(g.price) === 0 ? "Free" : `$${Number(g.price).toFixed(2)}`}
                    </div>
                  </div>
                  <p className="text-sm opacity-70 line-clamp-2">
                    {(g.genre || "Kategori")}{g.tagline ? ` · ${g.tagline}` : ""}
                  </p>

                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <Link
                      to={`/game/${g.id}`}
                      className="rounded-xl border border-white/20 px-3 py-2 text-center hover:bg-white/10"
                    >
                      Details
                    </Link>
                    <button
                      className="rounded-xl bg-emerald-500 px-3 py-2 text-white hover:opacity-90"
                      onClick={() => playGame(g)}
                    >
                      Play
                    </button>
                    <button
                      onClick={() => moveToCart(g)}
                      className="col-span-2 rounded-xl bg-indigo-500 px-3 py-2 text-white hover:opacity-90"
                    >
                      Move to Cart
                    </button>
                    <button
                      onClick={() => removeItem(g.id, g.title)}
                      className="col-span-2 rounded-xl border border-white/20 px-3 py-2 hover:bg-white/10"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </>
    )}
  </div>
);
}
