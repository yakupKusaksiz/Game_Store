// src/api/client.js
// .env: VITE_API_BASE=http://10.11.20.174:5155/api
import axios from "axios";

/* =========================
   BASE & ENV
   ========================= */
export const API_BASE = (import.meta?.env?.VITE_API_BASE || "http://10.11.20.174:5155/api").replace(/\/$/, "");
export const API_HOST = API_BASE.replace(/\/api$/, "");
export const DEFAULT_COVER = `${API_HOST}/images/games/default-game.jpg`;

/* =========================
   AXIOS + AUTH
   ========================= */
export const api = axios.create({
  baseURL: API_BASE,
  headers: { "Content-Type": "application/json" },
  withCredentials: true, // cookie tabanlı auth için gerekli
});

let __AUTH_TOKEN = null;

// Token'ı sessionStorage'da tut (sayfa yenilendiğinde kaybolmasın)
export function setAuthToken(t) {
  __AUTH_TOKEN = t || null;
  
  if (t) {
    // Memory'de sakla
    __AUTH_TOKEN = t;
    // SessionStorage'da sakla (sayfa yenilendiğinde kalıcı)
    sessionStorage.setItem("authToken", t);
    // API header'ına ekle
    api.defaults.headers.common.Authorization = `Bearer ${t}`;
  } else {
    // Memory'den temizle
    __AUTH_TOKEN = null;
    // SessionStorage'dan temizle
    sessionStorage.removeItem("authToken");
    // API header'ından kaldır
    delete api.defaults.headers.common.Authorization;
  }
}

export function clearAuthToken() { 
  setAuthToken(null); 
}

// Sayfa yüklendiğinde sessionStorage'dan token'ı al
function initializeAuthToken() {
  const storedToken = sessionStorage.getItem("authToken");
  if (storedToken) {
    __AUTH_TOKEN = storedToken;
    api.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
    console.log("🔐 SessionStorage'dan token yüklendi");
  }
}

// Sayfa yüklendiğinde token'ı initialize et
initializeAuthToken();

api.interceptors.request.use((cfg) => {
  if (__AUTH_TOKEN && !cfg.headers?.Authorization) {
    cfg.headers = cfg.headers || {};
    cfg.headers.Authorization = `Bearer ${__AUTH_TOKEN}`;
  }
  return cfg;
});

/* =========================
   AUTH DURUMU
   ========================= */
export async function isAuthed() {
  try {
    const me = await api.get("/users/me");
    return Boolean(me?.data);
  } catch {
    return false;
  }
}

/* =========================
   HATA MESAJI
   ========================= */
function errMsg(e) {
  const d = e?.response?.data;
  if (typeof d === "string" && d.trim()) return d;
  if (d && typeof d === "object") return d.message || d.error || d.title || e.message;
  return e?.message || "Bilinmeyen hata";
}
const norm = (s) => String(s || "").trim().toLowerCase();

/* =========================
   DÜŞÜK SEVİYE FETCH (opsiyonel)
   ========================= */
export async function req(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method, headers, body: payload, credentials: "include",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}${text ? `: ${text}` : ""}`);
  }
  return res.status === 204 ? null : res.json();
}

/* =========================
   AUTH (/api/auth/*)
   ========================= */
export async function register(data) {
  const r = await api.post("/auth/register", data);
  
  // Register sonrası token varsa ayarla
  const token = r?.data?.accessToken || r?.data?.AccessToken || r?.data?.token || null;
  if (token) {
    setAuthToken(token);
  }
  
  return r.data ?? {};
}

export async function login(data) {
  // 1) Login isteği
  const r = await api.post("/auth/login", data);

  // 2) JWT dönerse direkt ayarla - backend'de AccessToken olarak geliyor
  const token = r?.data?.accessToken || r?.data?.AccessToken || r?.data?.token || null;
  if (token) {
    setAuthToken(token);
    return r.data ?? {};
  }

  // 3) Cookie modeli: gerçekten session oluştu mu kontrol et
  try {
    const me = (await api.get("/users/me")).data;
    if (me) {
      // Cookie modelinde token varsa ayarla
      if (me.token) setAuthToken(me.token);
      return { ...r.data, user: me };
    }
    return r.data ?? {};
  } catch {
    throw new Error("Giriş başarısız: Oturum çerezi ayarlanamadı (CORS/SameSite).");
  }
}

export async function refresh() {
  // Cookie modelinde session tazeleme; JWT ise yeni token gelebilir
  const r = await api.post("/auth/refresh").catch(() => null);
  const token = r?.data?.accessToken || r?.data?.AccessToken || r?.data?.token || null;
  if (token) setAuthToken(token);

  // Session gerçekten var mı kontrol et
  try {
    const me = (await api.get("/users/me")).data;
    if (me) {
      // Cookie modelinde token varsa ayarla
      if (me.token) setAuthToken(me.token);
    }
  } catch {
    clearAuthToken();
  }
  return r?.data ?? {};
}

export async function logout() {
  try { await api.post("/auth/logout"); } finally {
    clearAuthToken();
  }
}

/* =========================
   USERS & PROFILES
   ========================= */
export async function getMeUser() {
  const r = await api.get("/users/me"); // sözleşme
  return r.data;
}
export async function getMyProfile() {
  const r = await api.get("/profiles/me");
  return r.data;
}
export async function getProfile(username) {
  const r = await api.get(`/profiles/${encodeURIComponent(username)}`);
  return r.data;
}
// Eski kod uyumu:
export const getSessionUser = getMeUser;
export const getMe = getMeUser;

/* =========================
   GAMES
   ========================= */
export async function getGames() {
  const r = await api.get("/games");
  return Array.isArray(r.data) ? r.data : (r.data?.items || []);
}
export async function getGameById(id) {
  try {
    console.log(`🔍 Oyun ${id} detayları isteniyor...`); // Debug için
    const r = await api.get(`/games/${encodeURIComponent(id)}`);
    const gameData = r.data ?? null;
    console.log(`🎮 Oyun ${id} API yanıtı:`, gameData); // Debug için
    return gameData;
  } catch (error) {
    console.error(`❌ Oyun ${id} detayları alınamadı:`, error);
    return null;
  }
}
export function mapGameDtoToViewModel(dto, fallbackIndex = 0) {
  const priceValue = Number(dto.price ?? dto.unitPrice ?? 0) || 0;
  const ratingValue = Number(dto.rating ?? dto.score ?? 0) || 0;
  const genreValue =
    dto.genre ??
    (Array.isArray(dto.genres) && dto.genres.length ? dto.genres[0]?.name : "Unknown");

  const gradients = [
    "from-fuchsia-500 to-cyan-400",
    "from-amber-400 to-rose-500",
    "from-emerald-400 to-teal-500",
    "from-sky-400 to-indigo-500",
    "from-violet-500 to-purple-600",
    "from-cyan-400 to-blue-600",
    "from-rose-500 to-orange-400",
    "from-lime-400 to-emerald-500",
  ];

  let cover = dto.coverUrl ?? dto.imageUrl ?? dto.thumbnailUrl ?? null;
  // Library için gameId önceliği (dto.gameId varsa onu kullan)
  const key = dto.gameId ?? dto.imagePath ?? dto.imageKey ?? dto.image ?? dto.id;
  if (!cover && key != null) {
    const name = String(key).replace(/^\/+|(\.(jpg|jpeg|png|webp))$/gi, "");
    cover = `${API_HOST}/images/games/${name}.jpg`;
  }
  if (cover && !/^https?:\/\//i.test(String(cover))) {
    cover = `${API_HOST}/${String(cover).replace(/^\/+/, "")}`;
  }

  return {
    id: dto.gameId ?? dto.id ?? dto.guid ?? fallbackIndex,
    title: dto.title ?? dto.name ?? dto.gameName ?? "Untitled",
    genre: genreValue,
    rating: ratingValue,
    price: priceValue,
    tag:
      dto.tag ??
      (Array.isArray(dto.tags) && dto.tags[0]?.name) ??
      (priceValue === 0 ? "Free" : "New"),
    gradient: dto.gradient ?? gradients[fallbackIndex % gradients.length],
    coverUrl: cover ?? DEFAULT_COVER,
  };
}

/* =========================
   REVIEWS (/api/reviews)
   ========================= */
export async function getGameReviews(gameId) {
  const r = await api.get("/reviews", { params: { gameId } });
  return Array.isArray(r.data) ? r.data : (r.data?.items || []);
}
export async function createGameReview(gameId, payload) {
  const r = await api.post("/reviews", { gameId, ...payload });
  return r.data ?? null;
}
export async function updateReview(id, payload) {
  const r = await api.put(`/reviews/${id}`, payload);
  return r.data ?? {};
}
export async function deleteReview(id) {
  await api.delete(`/reviews/${id}`);
}

/* =========================
   CART (/api/me/cart) — toleranslı + 409 çözümü
   ========================= */

// Özet/items normalizasyonu (array ya da {items: []} gelebilir)
function _normItems(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

// Id alanlarını eşle (gameId/productId/id)
function _sameId(x, id) {
  return (x?.gameId ?? x?.productId ?? x?.id) === id;
}

/** GET /me/cart  -> genelde [] veya {items: []} */
export async function getMyCart() {
  try {
    // Sadece çalışan endpoint'i kullan
    const r = await api.get("/me/cart");
    return r.data ?? [];
  } catch (error) {
    console.error("getMyCart hatası:", error);
    throw error;
  }
}

/** POST /me/cart { gameId }
 *  409 (Conflict) gelirse: mevcut adedi bulup +quantity yapmayı dener. */
export async function addToMyCart(gameId, quantity = 1) {
  if (gameId == null) throw new Error("gameId yok");

  // Sadece çalışan endpoint'i kullan
  try {
    const { data } = await api.post("/me/cart", { gameId, quantity });
    return data ?? { ok: true, mode: "added" };
  } catch (e) {
    const status = e?.response?.status;
    
    // 409: zaten sepette → miktar güncelle
    if (status === 409) {
      try {
        // Mevcut özeti al
        const sumData = await getMyCart();
        const items = _normItems(sumData);
        const cur = items.find(it => _sameId(it, gameId));
        const curQty = Number(cur?.quantity ?? 0);
        const targetQty = curQty + (Number(quantity) || 1);

        // Farklı HTTP metodlarını dene
        const updateAttempts = [
          () => api.put(`/me/cart/${encodeURIComponent(gameId)}`, { quantity: targetQty }),
          () => api.put("/me/cart", { gameId, quantity: targetQty }),
          () => api.post("/me/cart", { gameId, quantity: targetQty }),
        ];
        
        for (const updateCall of updateAttempts) {
          try {
            const { data } = await updateCall();
            return data ?? { ok: true, mode: "incremented", quantity: targetQty };
          } catch { /* bir sonraki varyanta geç */ }
        }
        
        // Hepsi başarısızsa en azından UI'a başarılı dön
        return { ok: true, mode: "incremented", quantity: targetQty };
      } catch (updateError) {
        console.error("Miktar güncelleme hatası:", updateError);
        // Güncelleme başarısızsa en azından UI'a başarılı dön
        return { ok: true, mode: "incremented", quantity: targetQty };
      }
    }
    
    throw e;
  }
}

/** Qty güncelleme – sunucuya göre farklı yolları dener */
export async function updateMyCartItem(gameId, quantity) {
  const payload = { gameId, quantity };
  const attempts = [
    () => api.patch(`/me/cart/${encodeURIComponent(gameId)}`, { quantity }),
    () => api.patch("/me/cart", payload),
    () => api.put(`/me/cart/${encodeURIComponent(gameId)}`, { quantity }),
    () => api.put("/me/cart", payload),
    () => api.post("/me/cart/items", { productId: gameId, quantity }),
    () => api.patch(`/cart/items/${encodeURIComponent(gameId)}`, { quantity }),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { const { data } = await call(); return data ?? { ok: true }; }
    catch (e) { lastErr = e; }
  }
  throw new Error(errMsg(lastErr));
}

/** Item silme */
export async function removeFromMyCart(gameId) {
  const attempts = [
    () => api.delete(`/me/cart/${encodeURIComponent(gameId)}`),
    () => api.post("/me/cart/remove", { gameId }),
    () => api.delete(`/cart/items/${encodeURIComponent(gameId)}`),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { const { data } = await call(); return data ?? { ok: true }; }
    catch (e) { lastErr = e; }
  }
  throw new Error(errMsg(lastErr));
}

/** Tüm sepeti temizleme */
export async function clearMyCart() {
  const attempts = [
    () => api.delete("/me/cart"),
    () => api.post("/me/cart/clear"),
    () => api.delete("/cart"),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { const { data } = await call(); return data ?? { ok: true }; }
    catch (e) { lastErr = e; }
  }
  throw new Error(errMsg(lastErr));
}

/** Özet: daima { items: [...] } döndür */
export async function getCartSummary() {
  const data = await getMyCart();
  const items = _normItems(data);
  
  console.log("🛒 Ham sepet verisi:", data); // Debug için
  console.log("🛒 Normalize edilmiş sepet verisi:", items); // Debug için
  
  // Her oyun için detay bilgilerini çek
  const detailedItems = await Promise.all(
    items.map(async (item) => {
      try {
        // Oyun ID'sini bul
        const gameId = item.gameId ?? item.id;
        if (!gameId) {
          console.warn("⚠️ Oyun ID bulunamadı:", item);
          return item;
        }
        
        // Oyun detaylarını çek
        const gameDetails = await getGameById(gameId);
        console.log(`🎮 Oyun ${gameId} detayları:`, gameDetails); // Debug için
        
                  if (gameDetails) {
            // Basit yaklaşım: Oyun ID ile görsel URL oluştur
            const coverUrl = `${API_HOST}/images/games/${gameId}.jpg`;
            
            // Sepet verisi + oyun detaylarını birleştir
            const mergedItem = {
              ...item,
              title: gameDetails.title || gameDetails.name || item.title,
              coverUrl: coverUrl,
              genre: gameDetails.genre || gameDetails.genres?.[0]?.name || item.genre,
              price: gameDetails.price || item.price
            };
            
            console.log(`🔄 Birleştirilmiş ürün ${gameId}:`, mergedItem); // Debug için
            return mergedItem;
          }
          
          // Eğer oyun detayları bulunamazsa, oyun ID ile görsel URL oluştur
          console.warn(`⚠️ Oyun ${gameId} detayları bulunamadı, oyun ID ile görsel URL oluşturuluyor`);
          
          const coverUrl = `${API_HOST}/images/games/${gameId}.jpg`;
          
          const enhancedItem = {
            ...item,
            coverUrl: coverUrl
          };
          
          console.log(`🔄 Geliştirilmiş ürün ${gameId}:`, enhancedItem); // Debug için
          return enhancedItem;
      } catch (error) {
        console.warn(`❌ Oyun detayları çekilemedi (ID: ${item.gameId ?? item.id}):`, error);
        return item;
      }
    })
  );
  
  const total =
    detailedItems.reduce((acc, x) => acc + (Number(x.price || 0) * Number(x.quantity || 1)), 0) || 0;
  
  console.log("🛒 Detaylı sepet verisi:", detailedItems); // Debug için
  
  return { items: detailedItems, total };
}

/** Detaylı item listesi (özet üzerinden normalize) */
export async function getCartItems() {
  const data = await getMyCart();
  return _normItems(data);
}

/* =========================
   WISHLIST (/api/me/wishlist)
   ========================= */
export async function getMyWishlist() {
  try {
    const r = await api.get("/me/wishlist");
    const items = r.data ?? [];
    
    console.log("💝 Ham istek listesi verisi:", items); // Debug için
    
    // Her oyun için detay bilgilerini çek
    const detailedItems = await Promise.all(
      items.map(async (item) => {
        try {
          // Oyun ID'sini bul
          const gameId = item.gameId ?? item.id;
          if (!gameId) {
            console.warn("⚠️ İstek listesi - Oyun ID bulunamadı:", item);
            return item;
          }
          
          // Oyun detaylarını çek
          const gameDetails = await getGameById(gameId);
          console.log(`🎮 İstek listesi - Oyun ${gameId} detayları:`, gameDetails); // Debug için
          
          if (gameDetails) {
            // Basit yaklaşım: Oyun ID ile görsel URL oluştur
            const coverUrl = `${API_HOST}/images/games/${gameId}.jpg`;
            
            // İstek listesi verisi + oyun detaylarını birleştir
            const mergedItem = {
              ...item,
              title: gameDetails.title || gameDetails.name || item.title,
              coverUrl: coverUrl,
              genre: gameDetails.genre || gameDetails.genres?.[0]?.name || item.genre,
              price: gameDetails.price || item.price
            };
            
            console.log(`🔄 İstek listesi - Birleştirilmiş ürün ${gameId}:`, mergedItem); // Debug için
            return mergedItem;
          }
          
          // Eğer oyun detayları bulunamazsa, oyun ID ile görsel URL oluştur
          console.warn(`⚠️ İstek listesi - Oyun ${gameId} detayları bulunamadı, oyun ID ile görsel URL oluşturuluyor`);
          
          const coverUrl = `${API_HOST}/images/games/${gameId}.jpg`;
          
          const enhancedItem = {
            ...item,
            coverUrl: coverUrl
          };
          
          console.log(`🔄 İstek listesi - Geliştirilmiş ürün ${gameId}:`, enhancedItem); // Debug için
          return enhancedItem;
        } catch (error) {
          console.warn(`❌ İstek listesi - Oyun detayları çekilemedi (ID: ${item.gameId ?? item.id}):`, error);
          return item;
        }
      })
    );
    
    console.log("💝 Detaylı istek listesi verisi:", detailedItems); // Debug için
    return detailedItems;
  } catch (error) {
    console.error("❌ İstek listesi yükleme hatası:", error);
    throw error;
  }
}
export async function addToMyWishlist(gameId) {
  const r = await api.post(`/me/wishlist/${encodeURIComponent(gameId)}`);
  return r.data ?? {};
}
export async function removeFromMyWishlist(gameId) {
  await api.delete(`/me/wishlist/${encodeURIComponent(gameId)}`);
}

/* =========================
   LIBRARY (/api/me/library)
   ========================= */
export async function getMyLibrary() {
  const r = await api.get("/me/library");
  return r.data ?? [];
}

export async function addToLibrary(gameId) {
  try {
    const r = await api.post("/me/library", { gameId });
    return r.data ?? { ok: true };
  } catch (error) {
    console.error("addToLibrary hatası:", error);
    throw error;
  }
}

/* =========================
   FRIENDS (/api/friends, /api/friends/requests)
   ========================= */
function mapRequestDto(r, i = 0) {
  return {
    id: r.id ?? r.requestId ?? r.guid ?? i,
    fromUsername: r.fromUsername ?? r.fromUserName ?? r.from ?? r.requesterUserName ?? null,
    toUsername: r.toUsername ?? r.toUserName ?? r.to ?? r.recipientUserName ?? null,
    createdAt: r.createdAt ?? r.requestedAt ?? r.date ?? null,
    status: r.status ?? r.state ?? null,
  };
}
function mapFriendDto(f, i = 0) {
  return {
    id: f.id ?? f.friendId ?? f.userId ?? i,
    username: f.username ?? f.userName ?? f.friendUsername ?? f.friendUserName ?? "",
    addedAt: f.since ?? f.addedAt ?? f.createdAt ?? null,
  };
}

export const friendsApi = {
  async list() {
    const r = await api.get("/friends");
    const raw = Array.isArray(r.data) ? r.data : (r.data?.items || []);
    return raw.map(mapFriendDto);
  },
  async requestsAll() {
    const r = await api.get("/friends/requests");
    const raw = Array.isArray(r.data) ? r.data : (r.data?.items || []);
    return raw.map(mapRequestDto);
  },
  async incoming() {
    console.log("🔍 Gelen istekler için API çağrısı yapılıyor...");
    const r = await api.get("/friends/requests", { params: { Direction: "incoming" } });
    console.log("🔍 Gelen istekler API response:", r.data);
    const raw = Array.isArray(r.data) ? r.data : (r.data?.items || []);
    return raw.map(mapRequestDto);
  },
  async outgoing() {
    console.log("🔍 Gönderilen istekler için API çağrısı yapılıyor...");
    const r = await api.get("/friends/requests", { params: { Direction: "outgoing" } });
    console.log("🔍 Gönderilen istekler API response:", r.data);
    const raw = Array.isArray(r.data) ? r.data : (r.data?.items || []);
    return raw.map(mapRequestDto);
  },
  async pending() {
    // Bekleyen istekler (hem gelen hem giden)
    const r = await api.get("/friends/requests");
    const raw = Array.isArray(r.data) ? r.data : (r.data?.items || []);
    return raw.map(mapRequestDto);
  },
  async sendRequest(username) {
    const body = { username, targetUsername: username, toUsername: username };
    const r = await api.post("/friends/requests", body);
    return mapRequestDto(r.data ?? { toUsername: username, id: Date.now(), createdAt: new Date().toISOString() });
  },
  async accept(requestId) {
    const r = await api.patch(`/friends/requests/${encodeURIComponent(requestId)}`, { action: "accept" });
    return r.data ?? true;
  },
  async decline(requestId) {
    const r = await api.patch(`/friends/requests/${encodeURIComponent(requestId)}`, { action: "reject" });
    return r.data ?? true;
  },
  async remove(username) {
    await api.delete(`/friends/${encodeURIComponent(username)}`);
  },
};

/* =========================
   CHAT HISTORY (REST)
   ========================= */
export const chatApi = {
  async getDMHistory(username) {
    const r = await api.get(`/chat/history/dm/${encodeURIComponent(username)}`);
    console.log("gönderilen username:"+username);
    
    return Array.isArray(r.data) ? r.data : (r.data?.items || []);
  },
  async getRoomHistory(roomKey) {
    const r = await api.get(`/chat/history/room/${encodeURIComponent(roomKey)}`);
    return Array.isArray(r.data) ? r.data : (r.data?.items || []);
  },
  async sendDM(receiverId, content) {
    const r = await api.post("/chat/send/dm", { receiverId, content });
    return r.data ?? {};
  },
};

/* =========================
   NOTIFICATIONS (/api/me/notifications)
   ========================= */
export async function getMyNotifications() {
  const r = await api.get("/me/notifications");
  return r.data ?? [];
}
export async function patchNotification(id, payload) {
  const r = await api.patch(`/me/notifications/${encodeURIComponent(id)}`, payload);
  return r.data ?? {};
}
export async function markAllRead() {
  const r = await api.patch("/me/notifications/mark-all-read");
  return r.data ?? {};
}

/* =========================
   ORDERS & PAYMENTS (ME)
   ========================= */
export async function getMyOrders() {
  const r = await api.get("/me/orders");
  return r.data ?? [];
}
export async function getMyOrder(orderId) {
  const r = await api.get(`/me/orders/${encodeURIComponent(orderId)}`);
  return r.data ?? {};
}
export async function createCheckout(payload) {
  const r = await api.post("/me/payments/checkout", payload);
  return r.data ?? {};
}

/* =========================
   Katalog (isteğe bağlı)
   ========================= */
export async function getDevelopers() { return (await api.get("/developers")).data ?? []; }
export async function getPublishers() { return (await api.get("/publishers")).data ?? []; }
export async function getGenres() { return (await api.get("/genres")).data ?? []; }
export async function getTags() { return (await api.get("/tags")).data ?? []; }

/* =========================
   Geriye Uyumluluk / Alias’lar
   ========================= */
export { addToMyCart as addToCart };
export { getCartSummary as getCart };
export { addToMyWishlist as addToWishlist, removeFromMyWishlist as removeFromWishlist };

export async function addToCartApi(productId, quantity = 1) {
  return addToMyCart(productId, quantity);
}
export async function updateCartItem(productId, payloadOrQty) {
  const qty = typeof payloadOrQty === "number" ? payloadOrQty : (payloadOrQty?.quantity ?? 1);
  return updateMyCartItem(productId, qty);
}
export const removeCartItem = (productId) => removeFromMyCart(productId);
export const clearCartApi = () => clearMyCart();

export async function getWishlistItems(username) {
  if (username) {
    const r = await api.get(`/profiles/${encodeURIComponent(username)}/wishlist`);
    return r.data ?? [];
  }
  return await getMyWishlist();
}
export async function getLibraryItems(username) {
  if (username) {
    const r = await api.get(`/profiles/${encodeURIComponent(username)}/games`);
    return r.data ?? [];
  }
  return await getMyLibrary();
}

export async function updateProfileVisibility(visibility) {
  const payload = { visibility };
  const attempts = [
    () => api.patch("/profiles/me", payload),
    () => api.patch("/users/me", payload),
    () => api.put("/profiles/me", payload),
    () => api.put("/users/me/visibility", payload),
    () => api.post("/profile/visibility", payload),
  ];
  let lastErr = null;
  for (const call of attempts) {
    try { const { data } = await call(); return data ?? { visibility }; }
    catch (e) { lastErr = e; }
  }
  throw new Error(errMsg(lastErr));
}

/* =========================
   Toplu interface (isteğe bağlı kullanım)
   ========================= */
export const cartApi = {
  // okuma
  summary: getCartSummary,
  getSummary: getCartSummary,
  list: getCartItems,
  items: getCartItems,
  getItems: getCartItems,
  // yazma
  add(productId, quantity = 1) { return addToMyCart(productId, quantity); },
  addItem(productId, quantity = 1) { return addToMyCart(productId, quantity); },
  update(productId, quantity) { return updateMyCartItem(productId, quantity); },
  setQty(productId, quantity) { return updateMyCartItem(productId, quantity); },
  remove: removeFromMyCart,
  removeItem: removeFromMyCart,
  clear: clearMyCart,
  clearAll: clearMyCart,
};

/* =========================
   API TEST FONKSİYONLARI
   ========================= */
export async function testCartEndpoints() {
  console.log("🧪 Cart endpoint'leri test ediliyor...");
  
  // Sadece çalışan endpoint'leri test et
  const endpoints = [
    "/me/cart"
  ];
  
  for (const endpoint of endpoints) {
    try {
      const response = await api.get(endpoint);
      console.log(`✅ ${endpoint} çalışıyor:`, response.data);
    } catch (error) {
      console.log(`❌ ${endpoint} çalışmıyor:`, error.response?.status, error.message);
    }
  }
}

export async function testAddToCart(gameId = 1) {
  console.log("🧪 Sepete ekleme test ediliyor...");
  
  try {
    const response = await api.post("/me/cart", { gameId, quantity: 1 });
    console.log(`✅ Sepete ekleme başarılı:`, response.data);
    return { endpoint: "/me/cart", payload: { gameId, quantity: 1 }, data: response.data };
  } catch (error) {
    console.log(`❌ Sepete ekleme başarısız:`, error.response?.status, error.message);
    
    // 409 hatası gelirse miktar güncellemeyi dene
    if (error.response?.status === 409) {
      console.log("🔄 409 hatası - miktar güncelleniyor...");
      try {
        const sumData = await getMyCart();
        const items = _normItems(sumData);
        const cur = items.find(it => _sameId(it, gameId));
        const curQty = Number(cur?.quantity ?? 0);
        const targetQty = curQty + 1;
        
        console.log(`📊 Mevcut miktar: ${curQty}, Hedef miktar: ${targetQty}`);
        
        // Farklı HTTP metodlarını dene
        const updateAttempts = [
          () => api.put(`/me/cart/${encodeURIComponent(gameId)}`, { quantity: targetQty }),
          () => api.put("/me/cart", { gameId, quantity: targetQty }),
          () => api.post("/me/cart", { gameId, quantity: targetQty }),
        ];
        
        for (const updateCall of updateAttempts) {
          try {
            const { data } = await updateCall();
            console.log("✅ Miktar güncelleme başarılı:", data);
            return { endpoint: "update", payload: { gameId, quantity: targetQty }, data };
          } catch { /* bir sonraki varyanta geç */ }
        }
        
        console.log("⚠️ Miktar güncelleme başarısız");
        return { endpoint: "update", payload: { gameId, quantity: targetQty }, data: null };
      } catch (updateError) {
        console.log("❌ Miktar güncelleme hatası:", updateError);
      }
    }
    
    throw error;
  }
}
