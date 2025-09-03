// src/utils/userStorage.js
import { api } from "../api/client.js";

/**
 * Bu modül, kullanıcıya ÖZGÜ kalıcı anahtar/değer saklama için
 * backend'e istek atar. (Cookie/HttpOnly oturum varsayımı)
 *
 * Endpoint varsayımı:
 *   GET    /users/me/storage/:key           -> { value: any } | any
 *   PUT    /users/me/storage/:key  { value }
 *   DELETE /users/me/storage/:key
 *
 * Backend yolun farklıysa, sadece path() fonksiyonunu değiştirmen yeterli.
 */

const NS = "game-store"; // projeye özel isim alanı (opsiyonel)

function path(base) {
  // İsim çakışmalarını önlemek için küçük bir prefix
  const key = `${NS}:${base}`;
  return `/users/me/storage/${encodeURIComponent(key)}`;
}

/** Sunucudan okur. Değer yoksa fallback döner. */
export async function readUserLS(base, fallback) {
  try {
    const res = await api.get(path(base), { withCredentials: true });
    const data = res?.data;
    // Sunucu { value } döndürebilir ya da direkt value döndürebilir:
    if (data && typeof data === "object" && "value" in data) return data.value;
    return data ?? fallback;
  } catch {
    return fallback;
  }
}

/** Sunucuya yazar. */
export async function writeUserLS(base, value) {
  await api.put(
    path(base),
    { value },
    { withCredentials: true }
  );
}

/** Sunucudan siler. */
export async function removeUserLS(base) {
  await api.delete(path(base), { withCredentials: true });
}

/**
 * (Opsiyonel) Eski localStorage anahtarlarını tek seferlik
 * sunucuya taşıyıp LS'ten temizler.
 * 
 * NOT: localStorage kullanımı kaldırıldı, bu fonksiyon artık kullanılmıyor.
 */
export async function migrateLegacyKey(base, _defaultVal) {
  // localStorage kullanımı kaldırıldı
  console.warn("migrateLegacyKey fonksiyonu artık kullanılmıyor");
  return;
}
