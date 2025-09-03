// src/pages/GameDetails.jsx
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  api,
  cartApi,
  getGameById,
  getGameReviews,
  createGameReview,
  mapGameDtoToViewModel,
} from "../api/client.js";
import toast from "react-hot-toast";

/* ---------------- Wishlist helpers (server-only) ---------------- */
async function wishlistContains(gameId) {
  // 1) /wishlist/contains/{id} -> bool
  const attempts = [
    async () => {
      const { data } = await api.get(`/wishlist/contains/${encodeURIComponent(gameId)}`);
      if (typeof data === "boolean") return data;
      if (data && typeof data.exists === "boolean") return data.exists;
      return null;
    },
    // 2) /wishlist -> dizi
    async () => {
      const { data } = await api.get("/wishlist");
      const items = Array.isArray(data) ? data : data?.items || [];
      return items.some((x) => (x.gameId ?? x.id) === gameId);
    },
    // 3) /users/me/wishlist
    async () => {
      const { data } = await api.get("/users/me/wishlist");
      const items = Array.isArray(data) ? data : data?.items || [];
      return items.some((x) => (x.gameId ?? x.id) === gameId);
    },
  ];
  for (const call of attempts) {
    try {
      const v = await call();
      if (typeof v === "boolean") return v;
    } catch {}
  }
  return false;
}

async function wishlistAdd(gameId) {
  const body = { gameId };
  const attempts = [
    () => api.post("/wishlist", body),
    () => api.post(`/wishlist/${encodeURIComponent(gameId)}`),
    () => api.post("/users/me/wishlist", body),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { await call(); return true; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

async function wishlistRemove(gameId) {
  const body = { gameId };
  const attempts = [
    () => api.delete(`/wishlist/${encodeURIComponent(gameId)}`),
    () => api.post("/wishlist/remove", body),
    () => api.delete(`/users/me/wishlist/${encodeURIComponent(gameId)}`),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { await call(); return true; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

/* ---------------- Component ---------------- */
export default function GameDetails() {
  const { id } = useParams();
  const gameId = Number(id);

  const [game, setGame] = useState(null);
  const [inWishlist, setInWishlist] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState({ name: "", rating: 5, comment: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Veri yükleme
  useEffect(() => {
    if (!Number.isFinite(gameId)) {
      setError("Geçersiz oyun kimliği");
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        // Oyun detayları
        const dto = await getGameById(gameId);
        const vm = mapGameDtoToViewModel(dto || {}, gameId);
        if (!cancelled) setGame(vm);

        // İncelemeler
        try {
          const apiReviews = await getGameReviews(gameId);
          const normalized = (apiReviews || []).map((r) => ({
            name: r.name ?? r.userName ?? r.author ?? "Anonim",
            rating: Number(r.rating ?? r.score ?? r.stars ?? 0),
            comment: r.comment ?? r.text ?? "",
            createdAt: r.createdAt ?? r.date ?? new Date().toISOString(),
          }));
          if (!cancelled) setReviews(normalized);
        } catch {
          // API başarısızsa sessiz geç (artık LS fallback yok)
        }

        // Wishlist durumu
        try {
          const exists = await wishlistContains(gameId);
          if (!cancelled) setInWishlist(exists);
        } catch {}
      } catch {
        if (!cancelled) setError("Oyun bilgisi yüklenemedi");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [gameId]);

  // Sepete ekle (server)
  const handleAddToCart = async () => {
    if (!game) return;
    try {
      await cartApi.add(game.id, 1);
      window.dispatchEvent(new Event("cart:sync")); // opsiyonel
      toast.success(`${game.title} sepete eklendi!`);
    } catch (e) {
      toast.error("Sepete eklenemedi.");
    }
  };

  // İstek listesi toggle (server)
  const handleToggleWishlist = async () => {
    if (!game) return;
    try {
      if (inWishlist) {
        await wishlistRemove(game.id);
        setInWishlist(false);
        window.dispatchEvent(new Event("wishlist:sync")); // opsiyonel
        toast(`"${game.title}" istek listesinden çıkarıldı.`);
      } else {
        await wishlistAdd(game.id);
        setInWishlist(true);
        window.dispatchEvent(new Event("wishlist:sync")); // opsiyonel
        toast.success(`"${game.title}" istek listene eklendi`);
      }
    } catch (e) {
      toast.error("İstek listesi güncellenemedi.");
    }
  };

  // İnceleme gönder (server, optimistic)
  const submitReview = async (e) => {
    e.preventDefault();
    const newReview = {
      name: form.name?.trim() || "Anonim",
      rating: Number(form.rating),
      comment: form.comment?.trim() || "",
    };
    if (newReview.comment.length < 3) return;

    const optimistic = [
      ...reviews,
      { ...newReview, createdAt: new Date().toISOString() },
    ];
    setReviews(optimistic);

    try {
      await createGameReview(gameId, newReview);
      toast.success("İnceleme gönderildi.");
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          err?.message ||
          "İnceleme gönderilemedi."
      );
      // istersen geri al:
      // setReviews(reviews);
    } finally {
      setForm({ name: "", rating: 5, comment: "" });
    }
  };

  const avgRating = (() => {
    if (reviews.length) {
      const s = reviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
      return (s / reviews.length).toFixed(1);
    }
    return Number(game?.rating || 0).toFixed(1);
  })();

  // UI durumları
  if (loading) {
    return (
      <div className="wrap py-10">
        <p>Yükleniyor...</p>
        <Link to="/game" className="btn cta mt-4 inline-block">
          Mağazaya Dön
        </Link>
      </div>
    );
  }

  if (!game || error) {
    return (
      <div className="wrap py-10">
        <p>{error || "Oyun bulunamadı."}</p>
        <Link to="/game" className="btn cta mt-4 inline-block">
          Mağazaya Dön
        </Link>
      </div>
    );
  }

  return (
    <div className="wrap py-10 space-y-8">
      <div className="flex flex-col md:flex-row gap-6">
        <div className="flex-1 rounded-2xl overflow-hidden border border-white/10 bg-white/5">
          <div className="aspect-[16/9] relative overflow-hidden">
            {game.coverUrl ? (
              <img
                src={game.coverUrl}
                alt={game.title}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <div className={`h-full w-full bg-gradient-to-br ${game.gradient}`} />
            )}
          </div>

          <div className="p-4 flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold">{game.title}</h1>
              <p className="opacity-80 text-sm">
                {game.genre || "Unknown"} • ★ {avgRating}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold">
                {game.price === 0 ? "Free" : `$${Number(game.price).toFixed(2)}`}
              </span>

              {game.price > 0 ? (
                <button onClick={handleAddToCart} className="btn cta">
                  Sepete Ekle
                </button>
              ) : (
                <button className="btn cta">Play</button>
              )}

              <button
                onClick={handleToggleWishlist}
                className={`btn ${inWishlist ? "ghost" : "solid"}`}
                title={inWishlist ? "İstekten çıkar" : "İstek listesine ekle"}
              >
                {inWishlist ? "İstekten Çıkar" : "İstek Listesi"}
              </button>
            </div>
          </div>
        </div>

        <aside className="w-full md:w-[340px] space-y-3">
          <Link to="/game" className="btn ghost w-full">
            ← Mağazaya Dön
          </Link>
          <Link to="/library" className="btn solid w-full">
            Kütüphane
          </Link>
        </aside>
      </div>

      {/* İncelemeler */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <h2 className="text-xl font-semibold mb-4">İncelemeler</h2>

        {reviews.length === 0 && (
          <p className="opacity-80">Bu oyun için henüz inceleme yok. İlk sen yaz!</p>
        )}

        <div className="space-y-3">
          {reviews.map((r, i) => (
            <div key={i} className="rounded-xl border border-white/10 p-4">
              <div className="flex items-center justify-between">
                <strong>{r.name || "Anonim"}</strong>
                <span>★ {r.rating}</span>
              </div>
              <p className="opacity-90 mt-2 whitespace-pre-wrap">{r.comment}</p>
              <p className="text-xs opacity-60 mt-1">
                {new Date(r.createdAt).toLocaleString("tr-TR")}
              </p>
            </div>
          ))}
        </div>

        <form onSubmit={submitReview} className="mt-6 grid gap-3">
          <div className="grid md:grid-cols-2 gap-3">
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Adın (opsiyonel)"
              className="rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none"
            />
            <select
              value={form.rating}
              onChange={(e) =>
                setForm((f) => ({ ...f, rating: Number(e.target.value) }))
              }
              className="rounded-lg bg-white text-black border border-white/20 px-3 py-2 outline-none"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  ★ {n}
                </option>
              ))}
            </select>
          </div>

          <textarea
            value={form.comment}
            onChange={(e) =>
              setForm((f) => ({ ...f, comment: e.target.value }))
            }
            required
            minLength={3}
            rows={4}
            placeholder="Yorumunu yaz"
            className="rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none"
          />

          <button className="btn cta self-start">İncelemeyi Gönder</button>
        </form>
      </section>
    </div>
  );
}
