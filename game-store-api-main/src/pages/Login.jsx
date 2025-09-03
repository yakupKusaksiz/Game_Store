// src/pages/Login.jsx
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { API_BASE, setAuthToken } from "../api/client.js"; // .env → VITE_API_BASE

export default function Login() {
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const navigate = useNavigate();

  // Sadece selamlama için JWT payload (saklama yok)
  function decodeJwt(token) {
    try {
      if (!token || !token.includes(".")) return null;
      const payload = JSON.parse(atob(token.split(".")[1]));
      return payload || null;
    } catch {
      return null;
    }
  }

  function pickDisplayName(result, me) {
    const apiUser = result?.user || me;
    if (apiUser) {
      return (
        apiUser.displayName ||
        apiUser.fullName ||
        apiUser.username ||
        apiUser.userName ||
        apiUser.email ||
        "kullanıcı"
      );
    }
    const p = decodeJwt(result?.accessToken || result?.token);
    if (p) {
      return p.given_name || p.name || p.unique_name || p.email || "kullanıcı";
    }
    return "kullanıcı";
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;

    const f = new FormData(e.currentTarget);
    const data = {
      username: f.get("username")?.trim(),
      password: f.get("password"),
      rememberMe: f.get("remember") === "on",
    };

    const err = {};
    if (!data.username) err.username = "Kullanıcı adı gerekli";
    if (!data.password) err.password = "Şifre gerekli";
    setErrors(err);
    if (Object.keys(err).length) return;

    const tId = "login-toast";

    try {
      setLoading(true);
      toast.loading("Giriş yapılıyor…", { id: tId });

      // Doğru endpoint (.env tabanlı)
      const loginUrl = `${API_BASE}/auth/login`;
      const response = await fetch(loginUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include", // cookie tabanlı oturum için şart
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        let msg = "Giriş başarısız.";
        try {
          const problem = await response.json();
          msg =
            problem?.message ||
            problem?.title ||
            problem?.error ||
            `${msg} (HTTP ${response.status})`;
        } catch {
          msg = `${msg} (HTTP ${response.status})`;
        }
        throw new Error(msg);
      }

      // Body gelebilir (token/user). Yoksa da sorun değil; cookie Set-Cookie ile gelir.
      let result = null;
      try {
        result = await response.json();
      } catch {
        result = null;
      }

      // JWT döndüyse axios global header'a yazalım:
      const token = result?.accessToken || result?.token || null;
      if (token) {
        setAuthToken(token); // <<< ÖNEMLİ: axios tüm isteklerde Authorization kullanır
        console.log("🔐 Token saklandı:", token); // Debug için
      }

      // Oturum gerçekten kuruldu mu? (cookie/JWT fark etmez)
      const meUrl = `${API_BASE}/users/me`;
      const meHeaders = { "Content-Type": "application/json" };
      if (token) meHeaders.Authorization = `Bearer ${token}`;

      const meRes = await fetch(meUrl, {
        method: "GET",
        headers: meHeaders,
        credentials: "include",
      });

      if (!meRes.ok) {
        // Cookie yazılmadıysa (CORS/SameSite/Domain) veya JWT reddedildiyse buraya düşer
        throw new Error("Giriş başarısız: Oturum doğrulanamadı. (CORS/SameSite/Yetki)");
      }

      let me = null;
      try { me = await meRes.json(); } catch { me = null; }

      // Oturum doğrulandı → event
      // localStorage kullanımı kaldırıldı, sadece API tabanlı

      const name = pickDisplayName(result, me);

      // Uygulamaya haber ver
      if (me) {
        window.dispatchEvent(new CustomEvent("auth-changed", { detail: me }));
      } else if (result?.user) {
        window.dispatchEvent(new CustomEvent("auth-changed", { detail: result.user }));
      } else {
        window.dispatchEvent(new CustomEvent("auth-changed"));
      }

      toast.success(`Giriş başarılı! Hoş geldin, ${name} 👋`, { id: tId });
      navigate("/game", { replace: true });
    } catch (error) {
      const msg = error?.message || "Kullanıcı adı veya şifre hatalı.";
      setErrors({ form: msg });
      toast.error(msg, { id: tId });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="wrap min-h-screen grid place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-wide">Login</h1>
          <Link to="/" className="opacity-80 hover:opacity-100 underline">← Home</Link>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur"
        >
          {errors.form && <p className="text-pink-300 text-sm">{errors.form}</p>}

          <div>
            <label htmlFor="username" className="block text-sm font-semibold mb-1">Kullanıcı Adı</label>
            <input
              id="username"
              name="username"
              type="text"
              required
              autoComplete="username"
              className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none focus:ring-2 focus:ring-cyan-300"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-semibold mb-1">Şifre</label>
            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="current-password"
                className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 pr-12 outline-none focus:ring-2 focus:ring-cyan-300"
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? "login-pwd-err" : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPwd((s) => !s)}
                aria-pressed={showPwd}
                className="absolute inset-y-0 right-2 px-2 text-sm opacity-80 hover:opacity-100"
              >
                {showPwd ? "Gizle" : "Göster"}
              </button>
            </div>
            {errors.password && <p id="login-pwd-err" className="text-pink-300 text-xs mt-1">{errors.password}</p>}
          </div>

          <div className="flex items-center justify-between text-sm">
            <label className="inline-flex items-center gap-2">
              <input name="remember" type="checkbox" className="rounded" />
              Beni hatırla
            </label>
            <button type="button" className="underline opacity-80 hover:opacity-100">
              Şifremi unuttum
            </button>
          </div>

          <button disabled={loading} className="btn cta !px-6 !py-3 w-full disabled:opacity-60">
            {loading ? "Giriş yapılıyor..." : "Giriş Yap"}
          </button>

          <p className="text-sm opacity-90 text-center">
            Hesabın yok mu?{" "}
            <Link to="/create-account" className="underline hover:no-underline">
              Hesap oluştur
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
