// src/pages/Profile.jsx
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import {
  api,
  getSessionUser,
  getProfile,
  updateProfileVisibility,
  getLibraryItems,
  getWishlistItems,
  friendsApi,
  mapGameDtoToViewModel,
} from "../api/client.js";

function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso || "-";
  }
}

export default function Profile() {
  const navigate = useNavigate();
  const { username: routeUsername } = useParams();

  const [currentUser, setCurrentUser] = useState(null); // { id, username, ... }
  const [user, setUser] = useState(null);               // profil sahibi
  const [loading, setLoading] = useState(true);

  // Özet verileri
  const [library, setLibrary] = useState([]);           // [{ id, title, coverUrl, genre, addedAt, lastPlayedAt, playtimeHours }]
  const [wishlist, setWishlist] = useState([]);         // [{ id, ... }]
  const [friends, setFriends] = useState([]);           // [{ id, username, ... }]

  // UI state
  const [updatingVis, setUpdatingVis] = useState(false);

  const effectiveUsername = user?.username || routeUsername || currentUser?.username;

  // Me (cookie tabanlı oturum)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getSessionUser();
        if (!cancelled) setCurrentUser(me || null);
      } catch {
        if (!cancelled) setCurrentUser(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const isOwnProfile = useMemo(() => {
    if (!currentUser) return false;
    if (routeUsername == null) return true; // /profile -> kendi profilim
    return String(routeUsername).toLowerCase() === String(currentUser.username || "").toLowerCase();
  }, [currentUser, routeUsername]);

  // Profil sahibini ve özetlerini yükle
  const loadAll = useCallback(async (targetUsername) => {
    if (!targetUsername) return;

    setLoading(true);
    try {
      // 1) Kullanıcı profili
      const u = await getProfile(targetUsername);
      setUser(u || { username: targetUsername });

      // 2) Kütüphane
      const lib = await getLibraryItems(); // kendi kütüphanesi — eğer başkasının profiline bakıyorsan, backend’de kullanıcıya göre filtreli endpoint gerekebilir
      console.log("👤 Profile - Ham library verisi:", lib); // Debug için
      const mappedLib = (Array.isArray(lib) ? lib : []).map((dto, i) => {
        const vm = mapGameDtoToViewModel(dto, i);
        // Library için ek alanları koru
        vm.addedAt = dto?.addedAt || dto?.createdAt || null;
        vm.lastPlayedAt = dto?.lastPlayedAt || dto?.lastPlayed || dto?.updatedAt || null;
        vm.playtimeHours = dto?.playtimeHours || 0;
        return vm;
      });
      console.log("👤 Profile - Mapped library verisi:", mappedLib); // Debug için
      setLibrary(mappedLib);

      // 3) Wishlist
      const wl = await getWishlistItems();
      console.log("👤 Profile - Ham wishlist verisi:", wl); // Debug için
      const mappedWl = (Array.isArray(wl) ? wl : []).map((dto, i) => {
        const vm = mapGameDtoToViewModel(dto, i);
        return vm;
      });
      console.log("👤 Profile - Mapped wishlist verisi:", mappedWl); // Debug için
      setWishlist(mappedWl);

      // 4) Arkadaşlar
      const fr = await friendsApi.list();
      setFriends(Array.isArray(fr) ? fr : []);
    } catch (e) {
      console.error("Profil yüklenemedi:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const target = routeUsername || currentUser?.username;
    if (target) loadAll(target);
  }, [routeUsername, currentUser?.username, loadAll]);

  const visibility = user?.visibility || "public";
  const createdAt = user?.createdAt || user?.accountCreatedAt || null;

  // Online bilgisi: backend "isOnline" getiriyorsa onu kullan;
  // yoksa lastActiveAt ≤ 5 dk ise online say.
  const isOnline = useMemo(() => {
    if (typeof user?.isOnline === "boolean") return user.isOnline;
    const last = user?.lastActiveAt;
    if (!last) return false;
    const diffMin = (Date.now() - new Date(last).getTime()) / 60000;
    return diffMin <= 5;
  }, [user]);

  const totalGames = library.length;
  const totalWishlist = wishlist.length;
  const totalFriends = friends.length;

  // Toplam saat: backend `playtimeHours` veya `totalHours` döndürebilir.
  const totalHours = useMemo(() => {
    // lib item => playtimeHours (number) varsa topla
    return library.reduce((s, g) => s + (Number(g.playtimeHours) || 0), 0);
  }, [library]);

  const recentPlayed = useMemo(() => {
    const arr = library
      .map((g) => ({
        game: g,
        lastPlayed: g.lastPlayedAt || g.lastPlayed || g.updatedAt || null,
      }))
      .filter((x) => x.game)
      .sort((a, b) => {
        const ta = a.lastPlayed ? Date.parse(a.lastPlayed) : 0;
        const tb = b.lastPlayed ? Date.parse(b.lastPlayed) : 0;
        return tb - ta; // desc
      })
      .slice(0, 5);
    return arr;
  }, [library]);

  const recentlyPurchased = useMemo(() => {
    const arr = library
      .map((g) => ({
        game: g,
        addedAt: g.addedAt || g.createdAt || null,
      }))
      .filter((x) => x.game)
      .sort((a, b) => {
        const ta = a.addedAt ? Date.parse(a.addedAt) : 0;
        const tb = b.addedAt ? Date.parse(b.addedAt) : 0;
        return tb - ta; // desc
      })
      .slice(0, 5);
    return arr;
  }, [library]);

  async function onToggleVisibility() {
    if (!isOwnProfile) return;
    try {
      setUpdatingVis(true);
      const next = visibility === "public" ? "private" : "public";
      const updated = await updateProfileVisibility(next); // PATCH /users/me
      // Sunucu tam kullanıcıyı döndürüyorsa:
      if (updated && typeof updated === "object") {
        setUser((prev) => ({ ...(prev || {}), ...updated }));
      } else {
        // sadece visibility döndüyse:
        setUser((prev) => ({ ...(prev || {}), visibility: next }));
      }
    } catch (e) {
      console.error("Görünürlük güncellenemedi:", e);
    } finally {
      setUpdatingVis(false);
    }
  }

  async function handleLogout(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    e?.nativeEvent?.stopImmediatePropagation?.();

    const ok = window.confirm("Çıkış yapmak istiyor musun?");
    if (!ok) return;

    try {
      await api.post("/auth/logout", {}, { withCredentials: true }).catch(() => {});
    } finally {
      window.dispatchEvent(new CustomEvent("auth-changed"));
      navigate("/login");
    }
  }

  const hiddenByOwner = visibility === "private" && !isOwnProfile;

  return (
    <div className="wrap py-10">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-wide">Profile</h1>
          <p className="opacity-80">Hesap bilgilerin ve oyun istatistiklerin</p>
        </div>
        <Link className="btn ghost" to="/">← Home</Link>
      </div>

      {loading && (
        <div className="rounded-xl border border-white/10 bg-white/5 p-4 opacity-80">
          Yükleniyor…
        </div>
      )}

      {!loading && hiddenByOwner && (
        <div className="mb-6 rounded-xl border border-yellow-500/40 bg-yellow-500/10 p-4 text-yellow-200">
          Bu profil sahibi tarafından gizlenmiş.
        </div>
      )}

      {!loading && (
        <>
          {/* Üst Kartlar */}
          <div className={`grid gap-6 md:grid-cols-2 ${hiddenByOwner ? "opacity-50 pointer-events-none" : ""}`}>
            <div className="card p-5">
              <h2 className="text-xl font-bold mb-4">Kullanıcı</h2>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="opacity-80">Username</span>
                  <span className="font-semibold">{user?.username || "-"}</span>
                </div>

                {user?.displayName && (
                  <div className="flex items-center justify-between">
                    <span className="opacity-80">Ad</span>
                    <span className="font-semibold">{user.displayName}</span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span className="opacity-80">Hesap açma tarihi</span>
                  <span className="font-semibold">{formatDate(createdAt)}</span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="opacity-80">Görünürlük</span>
                  <button
                    className="btn ghost"
                    onClick={onToggleVisibility}
                    disabled={!isOwnProfile || updatingVis}
                  >
                    {visibility === "public" ? "Public (gizle)" : "Private (göster)"}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="opacity-80">Durum</span>
                  <span className={`font-semibold ${isOnline ? "text-green-400" : "text-gray-400"}`}>
                    {isOnline ? "Online" : "Offline"}
                  </span>
                </div>
              </div>
            </div>

            {/* Sayaçlar */}
            <div className="card p-5">
              <h2 className="text-xl font-bold mb-4">Özet</h2>
              <div className="grid grid-cols-2 gap-4">
                <Stat label="Oyun sayısı" value={totalGames} />
                <Stat label="Wishlist" value={totalWishlist} />
                <Stat label="Arkadaş" value={totalFriends} />
                <Stat label="Toplam oynama" value={`${totalHours} saat`} />
              </div>
            </div>
          </div>

          {/* Son oynananlar */}
          {!hiddenByOwner && (
            <>
              <section className="mt-8">
                <h2 className="text-xl font-bold mb-3">Son zamanlarda oynadıkların</h2>
                {recentPlayed.length === 0 ? (
                  <p className="opacity-70">Henüz oyun yok.</p>
                ) : (
                  <ul className="grid gap-3 md:grid-cols-2">
                    {recentPlayed.map(({ game, lastPlayed }) => (
                      <li key={game.id || game.title} className="card p-4 flex items-center gap-4">
                        {game.coverUrl ? (
                          <img src={game.coverUrl} alt={game.title} className="w-16 h-16 object-cover rounded" />
                        ) : (
                          <div className="w-16 h-16 rounded bg-gray-700 grid place-items-center">🎮</div>
                        )}
                        <div className="flex-1">
                          <div className="font-semibold">{game.title || "Untitled"}</div>
                          <div className="text-sm opacity-75">Son oynanma: {formatDate(lastPlayed)}</div>
                        </div>
                        <div className="text-sm opacity-75">
                          {(Number(game.playtimeHours) || 0)} saat
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* En son alınanlar */}
              <section className="mt-8">
                <h2 className="text-xl font-bold mb-3">En son aldıkların</h2>
                {recentlyPurchased.length === 0 ? (
                  <p className="opacity-70">Henüz oyun yok.</p>
                ) : (
                  <ul className="grid gap-3 md:grid-cols-2">
                    {recentlyPurchased.map(({ game, addedAt }) => (
                      <li key={game.id || game.title} className="card p-4 flex items-center gap-4">
                        {game.coverUrl ? (
                          <img src={game.coverUrl} alt={game.title} className="w-16 h-16 object-cover rounded" />
                        ) : (
                          <div className="w-16 h-16 rounded bg-gray-700 grid place-items-center">🛒</div>
                        )}
                        <div className="flex-1">
                          <div className="font-semibold">{game.title || "Untitled"}</div>
                          <div className="text-sm opacity-75">Satın alma: {formatDate(addedAt)}</div>
                        </div>
                        <div className="text-sm opacity-75">
                          {(Number(game.playtimeHours) || 0)} saat oynandı
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </>
          )}
        </>
      )}

      {/* Sayfa içi header (opsiyonel) */}
      <div className="header flex items-center justify-between mt-10">
        <h1 className="text-2xl font-bold">Oyunları Keşfet</h1>
        <div className="flex items-center gap-4">
          <Link className="btn ghost" to="/library">Library</Link>
          <Link className="btn ghost" to="/friends">Friends</Link>
          <Link className="btn ghost" to={`/profile/${(user?.username || currentUser?.username || "me")}`}>Profile</Link>
          <button type="button" className="btn solid" onClick={handleLogout}>Logout</button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 p-4 bg-white/5">
      <div className="text-sm opacity-80">{label}</div>
      <div className="text-2xl font-extrabold mt-1">{value}</div>
    </div>
  );
}
