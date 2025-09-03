// src/pages/Game.jsx
import React, { useMemo, useState, useEffect, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import swal from "sweetalert";

import {
  getGames,
  mapGameDtoToViewModel,
  getWishlistItems,
  addToWishlist,
  removeFromWishlist,
  getCartSummary,
  addToCart,
  addToLibrary,
  testCartEndpoints,
  testAddToCart,
  clearAuthToken,
  api,
} from "../api/client.js";

const PAGE_SIZE = 12;

const CATEGORIES = [
  "All","Action","Adventure","RPG","Shooter","Strategy",
  "Racing","Casual","Indie","Puzzle","Sports","Horror"
];

// Sade bir SVG fallback (dosya gerektirmez)
function makeFallbackCover(title = "Game") {
  const safe = String(title).replace(/[&<>]/g, "");
  return `data:image/svg+xml,`+encodeURIComponent(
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
  );
}

function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="mb-4 flex items-end justify-between">
      <div>
        <h2 className="text-2xl font-extrabold tracking-wide">{title}</h2>
        {subtitle && <p className="opacity-80 text-sm mt-1">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

function GameCard({ game, wished, onToggleWishlist, onAddToCart, onPlayFreeGame }) {
  const coverSrc =
    (game.coverUrl && String(game.coverUrl).trim()) || makeFallbackCover(game.title);

  return (
    <article className="group rounded-2xl overflow-hidden bg-white/5 border border-white/10 hover:border-white/20 transition-colors">
      <div className="aspect-[16/9] relative overflow-hidden">
        <img
          src={coverSrc}
          alt={game.title}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = makeFallbackCover(game.title);
          }}
        />
        <span className="absolute left-3 top-3 text-[11px] font-bold uppercase tracking-wide bg-black/40 px-2 py-1 rounded-lg border border-white/10">
          {game.tag}
        </span>
        <span className="absolute right-3 bottom-3 text-sm font-semibold bg-black/50 px-2 py-1 rounded-md">
          ★ {game.rating.toFixed(1)}
        </span>
      </div>

      <div className="p-3">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="font-bold truncate">{game.title}</h3>
            <p className="text-xs opacity-80">{game.genre}</p>
          </div>
          <span className="text-sm font-semibold">
            {game.price === 0 ? "Free" : `$${game.price}`}
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="flex gap-2">
            <Link to={`/game/${game.id}`} className="btn ghost !px-3 !py-1 text-xs">
              Details
            </Link>

            <button
              onClick={() => onToggleWishlist(game)}
              className={`btn ghost !px-3 !py-1 text-xs ${wished ? "!bg-white/20" : ""}`}
            >
              {wished ? "Wished" : "Wishlist"}
            </button>

            {game.price > 0 && (
              <button
                onClick={() => onAddToCart(game)}
                className="btn cta !px-3 !py-1 text-xs"
              >
                Sepete Ekle
              </button>
            )}
            {game.price === 0 && (
              <button 
                onClick={() => onPlayFreeGame(game)}
                className="btn cta !px-3 !py-1 text-xs"
              >
                Sepete Ekle
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

const I18N = {
  tr: {
    discoverTitle: "Oyunları Keşfet",
    discoverSub: "Yeni çıkanlar, trend olanlar ve editör seçimleri",
    search: "Ara",
    searchPh: "Ara: Neon, RPG, Pixel...",
    trending: "Bu Hafta Trend",
  },
  en: {
    discoverTitle: "Discover Games",
    discoverSub: "New releases, trending, and editor's picks",
    search: "Search",
    searchPh: "Search: Neon, RPG, Pixel...",
    trending: "Trending This Week",
  },
};

export default function Games() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const initialPage = Number(params.get("page") || "1");
  const [page, setPage] = useState(
    Number.isFinite(initialPage) && initialPage > 0 ? initialPage : 1
  );

  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(false);

  // Cihaz tercihi: bunlar sessionStorage'da tutulabilir (UI teması/dil)
  const [lang, setLang] = useState(() => sessionStorage.getItem("lang") || "tr");
  const [theme, setTheme] = useState(() => sessionStorage.getItem("theme") || "dark");

  // DB kaynaklı state’ler
  const [wishlistIds, setWishlistIds] = useState(() => new Set());
  const [wishCount, setWishCount] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  const [openSettings, setOpenSettings] = useState(false);

  // Tema & dil
  useEffect(() => {
    const b = document.body;
    b.classList.remove("theme-dark", "theme-light");
    b.classList.add(theme === "light" ? "theme-light" : "theme-dark");
    sessionStorage.setItem("theme", theme);
  }, [theme]);
  useEffect(() => { sessionStorage.setItem("lang", lang); }, [lang]);

  // Oyunları backend’den çek
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const data = await getGames();
        const mapped = Array.isArray(data)
          ? data.map((dto, i) => mapGameDtoToViewModel(dto, i))
          : [];
        if (!cancelled) setGames(mapped);
      } catch (e) {
        console.error(e);
        toast.error("Oyunlar alınırken bir hata oluştu.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Wishlist & Cart özetini backend’den çek
  const refreshWishlist = useCallback(async () => {
    const items = await getWishlistItems(); // [{id | gameId, ...}]
    const ids = new Set(
      (items || []).map(x => x.gameId ?? x.id).filter(v => v != null)
    );
    setWishlistIds(ids);
    setWishCount(ids.size);
  }, []);

  const refreshCartCount = useCallback(async () => {
    const summary = await getCartSummary(); // { items: [{productId, quantity}], ... }
    const count = Array.isArray(summary?.items)
      ? summary.items.reduce((s, it) => s + (Number(it.quantity) || 1), 0)
      : 0;
    setCartCount(count);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await Promise.all([refreshWishlist(), refreshCartCount()]);
      } catch (e) {
        if (!cancelled) {
          console.warn("Özetler alınamadı:", e);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [refreshWishlist, refreshCartCount]);

  // Filtrelenmiş liste
  const filtered = useMemo(() => {
    return games.filter(
      (g) =>
        (cat === "All" || g.genre === cat) &&
        (q.trim() === "" || g.title.toLowerCase().includes(q.toLowerCase()))
    );
  }, [q, cat, games]);

  // Sayfalama
  const pageCount = useMemo(
    () => Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)),
    [filtered.length]
  );
  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  useEffect(() => {
    setParams((p) => {
      const n = new URLSearchParams(p);
      n.set("page", String(page));
      return n;
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [page, setParams]);

  useEffect(() => {
    setPage(1);
  }, [q, cat]);

  const onToggleWishlist = async (game) => {
    try {
      if (wishlistIds.has(game.id)) {
        await removeFromWishlist(game.id);
        const next = new Set(wishlistIds);
        next.delete(game.id);
        setWishlistIds(next);
        setWishCount(next.size);
        toast.success(`${game.title} istek listesinden çıkarıldı.`);
      } else {
        await addToWishlist(game.id);
        const next = new Set(wishlistIds);
        next.add(game.id);
        setWishlistIds(next);
        setWishCount(next.size);
        toast.success(`${game.title} istek listesine eklendi!`);
      }
      // Diğer bileşenler dinliyorsa haber ver (LS yok, sadece event)
      window.dispatchEvent(new Event("wishlist-changed"));
    } catch (e) {
      console.error(e);
      toast.error("İstek listesi güncellenemedi.");
    }
  };

  const onAddToCart = async (game) => {
    try {
      await addToCart(game.id, 1);
      setCartCount((c) => c + 1); // kesin miktarı istersen refreshCartCount() çağır
      toast.success(`${game.title} sepete eklendi!`);
      window.dispatchEvent(new Event("cart-changed"));
    } catch (e) {
      console.error(e);
      toast.error("Sepete eklenemedi.");
    }
  };

  const onPlayFreeGame = async (game) => {
    try {
      // Ücretsiz oyunu sepete ekle
      await addToCart(game.id, 1);
      setCartCount((c) => c + 1);
      toast.success(`${game.title} sepete eklendi! Ödeme yapmak için sepeti kontrol edin.`);
      window.dispatchEvent(new Event("cart-changed"));
    } catch (e) {
      console.error(e);
      toast.error("Sepete eklenemedi.");
    }
  };

  const T = I18N[lang] || I18N.tr;

  return (
    <div className="wrap py-10 space-y-12">
      <section className="rounded-3xl p-6 md:p-8 bg-gradient-to-r from-[#2b0b45] to-[#0b1e5a] border border-white/10 relative overflow-hidden">
        <div className="absolute  right-6 top-6 md:right-8 md:top-8 flex gap-2 items-center">
       <div className="flex flex-col md:flex-row gap-2 items-center">   <Link to="/library" className="btn solid">Library</Link>
          <Link to="/friends" className="btn solid">Friends</Link>
          <Link to="/profile" className="btn solid">Profile</Link></div>

          <Link to="/wishlist" className="btn ghost relative" aria-label="Wishlist">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M12 21s-6.716-4.35-9.193-8.26C1.19 10.22 2.055 7 5.21 7c1.746 0 3.027 1.158 3.79 2.29C9.763 8.158 11.044 7 12.79 7c3.155 0 4.02 3.22 2.403 5.74C18.716 16.65 12 21 12 21z"/>
            </svg>
            {wishCount > 0 && (
              <span className="absolute -top-2 -right-2 bg-pink-500 text-white text-xs leading-none px-1.5 py-0.5 rounded-full">
                {wishCount}
              </span>
            )}
          </Link>

          <Link to="/cart" className="btn ghost relative" aria-label="Cart">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M3 3h2l.4 2M7 13h10l3-8H6.4M7 13L5.4 5M7 13l-2 6h14M10 21a1 1 0 110-2 1 1 0 010 2z" />
            </svg>
            {cartCount > 0 && (
              <span className="absolute -top-2 -right-2 bg-emerald-500 text-white text-xs leading-none px-1.5 py-0.5 rounded-full">
                {cartCount}
              </span>
            )}
          </Link>

          {/* Settings */}
          <div className="relative">
            <button
              type="button"
              className="btn ghost"
              aria-haspopup="menu"
              aria-expanded={openSettings}
              onClick={() => setOpenSettings((s) => !s)}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <path d="M11.983 8.25a3.75 3.75 0 100 7.5 3.75 3.75 0 000-7.5z"/>
                <path fillRule="evenodd" d="M3 12c0-.657.08-1.295.231-1.905l2.164-.35a6.96 6.96 0 01.91-1.56l-1.27-1.79A8.972 8.972 0 0112 3c1.802 0 3.47.532 4.873 1.444l-1.27 1.79c.35.47.647.987.89 1.54l2.276.37c.15.6.231 1.237.231 1.896 0 .66-.08 1.296-.231 1.905l-2.164.35a6.96 6.96 0 01-.91 1.56l1.27 1.79A8.972 8.972 0 0112 21a8.972 8.972 0 01-4.873-1.444l1.27-1.79a6.96 6.96 0 01-.89-1.54l-2.276-.37A8.985 8.985 0 013 12z" clipRule="evenodd"/>
              </svg>
            </button>
            {openSettings && (
              <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl border border-white/10 bg-white/5 backdrop-blur p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm opacity-90">Theme</span>
                  <div className="flex gap-2">
                    <button className={`btn ${theme==='dark'?'solid':'ghost'} !py-1 !px-3`} onClick={()=>setTheme('dark')}>Dark</button>
                    <button className={`btn ${theme==='light'?'solid':'ghost'} !py-1 !px-3`} onClick={()=>setTheme('light')}>Light</button>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm opacity-90">Language</span>
                  <div className="flex gap-2">
                    <button className={`btn ${lang==='tr'?'solid':'ghost'} !py-1 !px-3`} onClick={()=>setLang('tr')}>Türkçe</button>
                    <button className={`btn ${lang==='en'?'solid':'ghost'} !py-1 !px-3`} onClick={()=>setLang('en')}>English</button>
                  </div>
                </div>
                
                {/* API Test Butonları */}
                <div className="border-t border-white/10 pt-2 mt-2">
                  <div className="text-xs opacity-70 mb-2">API Test</div>
                  <div className="flex gap-1">
                    <button 
                      className="btn ghost !py-1 !px-2 text-xs"
                      onClick={() => testCartEndpoints()}
                    >
                      Test Cart
                    </button>
                    <button 
                      className="btn ghost !py-1 !px-2 text-xs"
                      onClick={() => testAddToCart(1)}
                    >
                      Test Add
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Logout Button */}
          <button
            type="button"
            className="btn ghost text-red-400 hover:text-red-300"
            onClick={async () => {
              const willOut = await swal({
                title: "Çıkış yapmak istediğinize emin misiniz?",
                text: "Oturumunuz sonlandırılacak.",
                icon: "warning",
                buttons: ["İptal", "Çıkış Yap"],
                dangerMode: true,
              });
              
              if (!willOut) return;

              try {
                // API ile logout yap
                await api.post("/auth/logout");
                // Token'ı temizle
                clearAuthToken();
                // Ana sayfaya yönlendir
                window.location.href = "/";
                toast.success("Başarıyla çıkış yapıldı");
              } catch (error) {
                console.error("Logout hatası:", error);
                // Hata olsa bile token'ı temizle
                clearAuthToken();
                window.location.href = "/";
              }
            }}
            title="Çıkış Yap"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
              <path d="M16 13v-2H7V8l-5 4 5 4v-3h9z"/>
              <path d="M3 3h10v2H3V3zm0 16h10v2H3v-2z"/>
            </svg>
          </button>

          
        </div>

        <h1 className=" max-md:mt-20 text-3xl md:text-4xl text-gray-100 font-extrabold tracking-wide">
          {T.discoverTitle}
        </h1>
        <p className="opacity-90 mt-1 text-gray-100">{T.discoverSub}</p>

        <div className="mt-6 grid gap-3 md:grid-cols-[1fr,160px]">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={T.searchPh}
            className="rounded-xl bg-white/10 border border-white/20 px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-300"
          />
          <button className="btn cta !py-3">{T.search}</button>
        </div>

        <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`shrink-0 px-3 py-1.5 rounded-full border text-sm ${
                cat === c
                  ? "bg-white/20 border-white/40"
                  : "bg-white/5 border-white/10 hover:border-white/20"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>

      <section>
        <SectionHeader
          title={T.trending}
          subtitle={lang === "tr" ? "Oyuncular bunları konuşuyor" : "Players are talking about these"}
        />
        {loading ? (
          <div className="py-8 text-center opacity-80">Yükleniyor...</div>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {paged.map((g) => (
                <GameCard
                  key={g.id}
                  game={g}
                  wished={wishlistIds.has(g.id)}
                  onToggleWishlist={onToggleWishlist}
                  onAddToCart={onAddToCart}
                  onPlayFreeGame={onPlayFreeGame}
                />
              ))}
            </div>

            <Pagination page={page} pageCount={pageCount} onChange={setPage} />
          </>
        )}
      </section>
    </div>
  );
}

/* Basit sayfalama: « Prev 1 … 3 4 5 … N Next » */
function Pagination({ page, pageCount, onChange }) {
  if (!pageCount || pageCount <= 1) return null;

  const go = (p) => {
    if (p < 1 || p > pageCount || p === page) return;
    onChange(p);
  };

  const around = [page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount);
  const nums = Array.from(new Set([1, ...around, pageCount])).sort((a, b) => a - b);

  return (
    <div className="mt-8 flex items-center justify-center gap-2 select-none">
      <button className="btn ghost px-3 py-1.5" onClick={() => go(page - 1)} disabled={page <= 1}>
        ‹ Prev
      </button>

      {nums.map((n, i) => {
        const prev = nums[i - 1];
        const needDots = i > 0 && n !== prev + 1;
        return (
          <span key={n} className="inline-flex">
            {needDots && <span className="px-2 opacity-70">…</span>}
            <button
              onClick={() => go(n)}
              className={`px-3 py-1.5 rounded-xl border ${
                n === page
                  ? "bg-cyan-400 text-black border-cyan-300"
                  : "bg-white/5 border-white/15 hover:bg-white/10"
              }`}
            >
              {n}
            </button>
          </span>
        );
      })}

      <button className="btn ghost px-3 py-1.5" onClick={() => go(page + 1)} disabled={page >= pageCount}>
        Next ›
      </button>
    </div>
  );
}
