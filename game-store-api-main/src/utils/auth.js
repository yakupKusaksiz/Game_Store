// src/utils/auth.js
import { getSessionUser } from "../api/client.js";

// Basit bir modül içi önbellek (isteğe bağlı)
let _cachedMe = null;

/** Oturum açmış kullanıcıyı getirir (cookie/HttpOnly). Yoksa null döner. */
export async function getCurrentUser() {
  try {
    _cachedMe = await getSessionUser();
    return _cachedMe || null;
  } catch {
    _cachedMe = null;
    return null;
  }
}

/** Kullanıcıyı zorunlu kılar; yoksa hata atar. */
export async function requireCurrentUser() {
  const me = await getCurrentUser();
  if (!me) throw new Error("Not authenticated");
  return me;
}

/** Önbelleği temizle (logout vs. sonrası). */
export function clearAuthCache() {
  _cachedMe = null;
}
