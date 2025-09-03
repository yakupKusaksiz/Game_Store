import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client.js";
import toast from "react-hot-toast";

export default function CreateAccount() {
  const navigate = useNavigate();
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  async function handleSubmit(e) {
  e.preventDefault();
  if (loading) return;

  const formEl = e.currentTarget; // ← form referansını hemen yakala

  const f = new FormData(formEl);
  const username = f.get("username")?.trim();
  const email = f.get("email")?.trim();
  const password = f.get("password");
  const confirm = f.get("confirm");

  const data = {
    username,
    email,
    password,
    confirmPassword: confirm, // backend bu ismi bekliyor
  };

  // Basit ön doğrulama
  const err = {};
  if (!username) err.username = "Kullanıcı adı gerekli";
  if (!email || !/^\S+@\S+\.\S+$/.test(email)) err.email = "Geçerli bir e-posta gir";
  if (!password || password.length < 8) err.password = "Şifre en az 8 karakter olmalı";
  if (password !== confirm) err.confirm = "Şifreler eşleşmiyor";
  setErrors(err);
  if (Object.keys(err).length) return;

  const tId = "register";

  try {
    setLoading(true);
    toast.loading("Hesap oluşturuluyor…", { id: tId });



    await api.post("/auth/register", data, {
      timeout: 15000,
      headers: { "Content-Type": "application/json" },
    });

    window.dispatchEvent(new Event("account-created"));
    toast.success(`Hesap oluşturuldu! Hoş geldin, ${username} 🎉`, { id: tId });

    if (formEl) formEl.reset();     // ← e.currentTarget yerine yakaladığımız form
    setErrors({});
    navigate("/login");             // istersen burada yönlendir
  } catch (errAny) {
    console.error("REGISTER_ERR", {
      message: errAny?.message,
      status: errAny?.response?.status,
      data: errAny?.response?.data,
    });

    const r = errAny?.response;
    const data = r?.data;
    let msg = "Kayıt başarısız.";

    if (typeof data === "string") {
      if (/username.*already/i.test(data)) {
        setErrors((p) => ({ ...p, username: "Bu kullanıcı adı zaten alınmış." }));
        msg = "Bu kullanıcı adı zaten alınmış.";
      } else if (/email.*already/i.test(data)) {
        setErrors((p) => ({ ...p, email: "Bu e-posta zaten kayıtlı." }));
        msg = "Bu e-posta zaten kayıtlı.";
      } else {
        msg = data.slice(0, 200);
      }
    } else if (data?.errors && typeof data.errors === "object") {
      const firstKey = Object.keys(data.errors)[0];
      const firstMsg = data.errors[firstKey]?.[0] || msg;
      setErrors((p) => ({ ...p, [firstKey]: firstMsg }));
      msg = firstMsg;
    } else if (data?.title || data?.message) {
      msg = data.title || data.message;
    } else if (r?.status === 500) {
      msg = "Sunucu hatası (500). Lütfen sonra tekrar deneyin.";
    }

    setErrors((p) => ({ ...p, form: msg }));
    toast.error(msg, { id: tId });
  } finally {
    setLoading(false);
  }
}


  return (
    <div className="wrap min-h-screen grid place-items-center px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-3xl font-extrabold tracking-wide">Create Account</h1>
          <Link to="/" className="opacity-80 hover:opacity-100 underline">← Home</Link>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-4 bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur"
        >
          {errors.form && <p className="text-pink-300 text-sm">{errors.form}</p>}

          <div className="grid md:grid-cols-2 gap-4">
            {/* Username */}
            <div className="col-span-2">
              <label htmlFor="username" className="block text-sm font-semibold mb-1">Username</label>
              <input
                id="username"
                name="username"
                type="text"
                required
                autoComplete="username"
                className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none focus:ring-2 focus:ring-cyan-300"
                aria-invalid={!!errors.username}
                aria-describedby={errors.username ? "username-err" : undefined}
                placeholder="kullanici_adi"
              />
              {errors.username && <p id="username-err" className="text-pink-300 text-xs mt-1">{errors.username}</p>}
            </div>

            {/* Email */}
            <div className="col-span-2">
              <label htmlFor="email" className="block text-sm font-semibold mb-1">E-posta</label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none focus:ring-2 focus:ring-cyan-300"
                aria-invalid={!!errors.email}
                aria-describedby={errors.email ? "email-err" : undefined}
                placeholder="example@mail.com"
              />
              {errors.email && <p id="email-err" className="text-pink-300 text-xs mt-1">{errors.email}</p>}
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-semibold mb-1">Şifre</label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPwd ? "text" : "password"}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 pr-12 outline-none focus:ring-2 focus:ring-cyan-300"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "pwd-err" : undefined}
                  placeholder="En az 8 karakter"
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
              {errors.password && <p id="pwd-err" className="text-pink-300 text-xs mt-1">{errors.password}</p>}
            </div>

            {/* Confirm Password */}
            <div>
              <label htmlFor="confirm" className="block text-sm font-semibold mb-1">Şifre (Tekrar)</label>
              <input
                id="confirm"
                name="confirm"
                type={showPwd ? "text" : "password"}
                required
                minLength={8}
                autoComplete="new-password"
                className="w-full rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none focus:ring-2 focus:ring-cyan-300"
                aria-invalid={!!errors.confirm}
                aria-describedby={errors.confirm ? "confirm-err" : undefined}
                placeholder="Şifreyi tekrar gir"
              />
              {errors.confirm && <p id="confirm-err" className="text-pink-300 text-xs mt-1">{errors.confirm}</p>}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <button disabled={loading} className="btn cta !px-6 !py-3 disabled:opacity-60">
              {loading ? "Oluşturuluyor..." : "Hesap Oluştur"}
            </button>
            <span className="text-sm opacity-90">
              Zaten hesabın var mı?{" "}
              <Link to="/login" className="underline hover:no-underline">
                Giriş yap
              </Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
