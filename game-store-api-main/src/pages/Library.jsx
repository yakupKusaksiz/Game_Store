// src/pages/Library.jsx
import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import { getLibraryItems, mapGameDtoToViewModel } from "../api/client.js";

// Basit SVG kapak (fallback)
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

export default function Library() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  // Library'i backend'den çek
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const data = await getLibraryItems();
        // DTO -> ViewModel eşlemesi (kapak, başlık vb.)
        const mapped = (Array.isArray(data) ? data : []).map((dto, i) => {
          const vm = mapGameDtoToViewModel(dto, i);
          // Sunucudan gelebilecek muhtemel alanlar: addedAt | purchaseDate | createdAt
          vm.addedAt = dto?.addedAt || dto?.purchaseDate || dto?.createdAt || null;
          return vm;
        });
        if (!cancelled) setItems(mapped);
      } catch (e) {
        console.error(e);
        toast.error("Kütüphane yüklenemedi.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const isEmpty = useMemo(() => !loading && items.length === 0, [loading, items.length]);

  return (
    <div className="wrap py-10">
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-wide">Library</h1>
          <p className="opacity-80">Satın aldığın veya sahip olduğun oyunlar</p>
        </div>
        <Link to="/game" className="btn ghost">Mağazaya Dön</Link>
      </div>

      {loading && (
        <div className="rounded-2xl border border-white/10 p-8 text-center opacity-80">
          Yükleniyor…
        </div>
      )}

      {isEmpty && (
        <div className="rounded-2xl border border-white/10 p-8 text-center">
          <p>Henüz kütüphanende oyun yok.</p>
          <Link to="/game" className="inline-block mt-4 btn cta">Oyunlara Göz At</Link>
        </div>
      )}

      {!loading && items.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {items.map((g) => {
            const coverSrc = (g.coverUrl && String(g.coverUrl).trim()) || 
                             (g.coverImage && String(g.coverImage).trim()) ||
                             (g.image && String(g.image).trim()) ||
                             (g.thumbnail && String(g.thumbnail).trim()) ||
                             (g.poster && String(g.poster).trim()) ||
                             makeFallbackCover(g.title);
            const addedTs = g.addedAt ? new Date(g.addedAt) : null;
            const addedStr = addedTs
              ? addedTs.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" })
              : "-";
            return (
              <article
                key={g.id}
                className="group rounded-2xl overflow-hidden bg-white/5 border border-white/10 hover:border-white/20 transition-colors"
              >
                <div className="aspect-[16/9] relative overflow-hidden">
                  <img
                    src={coverSrc}
                    alt={g.title}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = makeFallbackCover(g.title); }}
                  />
                </div>
                <div className="p-3">
                  <h3 className="font-bold truncate">{g.title}</h3>
                  <p className="text-xs opacity-80">{g.genre || "Game"}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm opacity-80">Eklendi: {addedStr}</span>
                    {/* "Oyna": şimdilik detay sayfasına yönlendirelim */}
                    <Link to={`/game/${g.id}`} className="btn cta !px-3 !py-1 text-xs">Oyna</Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
