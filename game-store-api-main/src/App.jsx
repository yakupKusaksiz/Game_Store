// src/App.jsx
import React, { useEffect, useState, useCallback } from "react";
import { Routes, Route, Navigate, useNavigate, Link } from "react-router-dom";

import Login from "./pages/Login.jsx";
import CreateAccount from "./pages/CreateAccount.jsx";
import Games from "./pages/Games.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.jsx";
import CheckoutSuccess from "./pages/CheckoutSuccess.jsx";
import Library from "./pages/Library.jsx";
import GameDetails from "./pages/GameDetails.jsx";
import Wishlist from "./pages/Wishlist.jsx";
import Friends from "./pages/Friends.jsx";
import Profile from "./pages/Profile.jsx";
import SignalRTest from "./pages/SignalRTest.jsx";

import CartDrawer from "./components/CartDrawer.jsx";
import MessageDrawer from "./components/MessageDrawer.jsx";
import "./index.css";

import { api, getSessionUser, getCartSummary } from "./api/client.js";

/* -------------------- Auth Guard -------------------- */
function RequireAuth({ children }) {
  const [status, setStatus] = useState("loading"); // 'loading' | 'authed' | 'anon'

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        console.log("🔐 Authentication kontrol ediliyor...");
        const me = await getSessionUser();
        console.log("🔐 getSessionUser sonucu:", me);
        if (!alive) return;
        setStatus(me ? "authed" : "anon");
      } catch (error) {
        console.error("🔐 Authentication hatası:", error);
        if (!alive) return;
        setStatus("anon");
      }
    })();
    return () => { alive = false; };
  }, []);

  if (status === "loading") {
    return <div className="wrap py-10 opacity-80">Yükleniyor…</div>;
  }
  return status === "authed" ? children : <Navigate to="/login" replace />;
}

/* -------------------- Profile redirect (/profile) -------------------- */
function ProfileMeRoute() {
  const navigate = useNavigate();
  const [done, setDone] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await getSessionUser();
        if (!alive) return;
        const uname = me?.username || "me";
        navigate(`/profile/${encodeURIComponent(uname)}`, { replace: true });
      } catch {
        if (!alive) return;
        navigate("/login", { replace: true });
      } finally {
        if (alive) setDone(true);
      }
    })();
    return () => { alive = false; };
  }, [navigate]);

  if (!done) return <div className="wrap py-10 opacity-80">Yükleniyor…</div>;
  return null;
}

/* -------------------- Landing -------------------- */
function HomePage() {
  const navigate = useNavigate();
  const [authed, setAuthed] = useState(false);

  // Oturum varsa mağazaya yönlendir
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await getSessionUser();
        if (!alive) return;
        if (me) {
          setAuthed(true);
          navigate("/game", { replace: true });
        } else {
          setAuthed(false);
        }
      } catch {
        if (!alive) return;
        setAuthed(false);
      }
    })();
    return () => { alive = false; };
  }, [navigate]);

  async function handleLogoutClick(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    e?.nativeEvent?.stopImmediatePropagation?.();

    const ok = window.confirm("Çıkış yapmak istiyor musun?");
    if (!ok) return;

    try {
      await api.post("/auth/logout", {}, { withCredentials: true }).catch(() => {});
    } finally {
      window.dispatchEvent(new CustomEvent("auth-changed"));
      setAuthed(false);
      navigate("/", { replace: true });
    }
  }

  return (
    <>
      <header className="nav">
        <div className="logo neon flicker">GAME OVER</div>
        <nav className="links">
          <Link to="/game">Game</Link>
          {authed && (
            <>
              <button
                type="button"
                className="linklike"
                onClick={() => window.dispatchEvent(new Event("cart:open"))}
              >
                Cart
              </button>
              <Link to="/signalr-test">SignalR Test</Link>
              <Link to="/debug">Debug</Link>
            </>
          )}
        </nav>
        <div className="actions">
          <button className="btn ghost" onClick={() => navigate("/create-account")}>
            Create Account
          </button>
          {authed ? (
            <button type="button" className="btn solid" onClick={handleLogoutClick}>
              Logout
            </button>
          ) : (
            <button className="btn solid" onClick={() => navigate("/login")}>
              Login
            </button>
          )}
        </div>
      </header>

      <main className="hero wrap">
        <section className="visual">
          <div className="glow"></div>
          <div className="monster">
            <div className="body"></div>
            <div className="eye">
              <div className="eyeball"><div className="pupil"></div></div>
            </div>
            <div className="mouth"></div>
            <div className="tooth t1"></div>
            <div className="tooth t2"></div>
            <div className="arm left"></div>
            <div className="arm right"></div>
            <div className="foot f1"></div>
            <div className="foot f2"></div>
            <div className="foot f3"></div>
          </div>

          <div className="controller">
            <div className="stick stick-left"></div>
            <div className="stick stick-right"></div>
            <div className="dpad"><span></span><span></span><span></span><span></span></div>
            <div className="buttons">
              <i className="b b1"></i><i className="b b2"></i><i className="b b3"></i><i className="b b4"></i>
            </div>
            <div className="trigger t-left"></div>
            <div className="trigger t-right"></div>
          </div>

          <div className="ornament dots dots-right"></div>
          <div className="ornament x xr1"></div>
          <div className="ornament x xr2"></div>
          <div className="ornament x xr3"></div>
          <div className="ornament path"></div>
        </section>
      </main>

      <footer className="made">
        <small>© 2025 Öykü Yıldırım - Yakup KUSAKSIZ </small>
      </footer>
    </>
  );
}

/* -------------------- App root -------------------- */
export default function App() {
  const [openCart, setOpenCart] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [authed, setAuthed] = useState(false);

  // Authentication durumunu kontrol et
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const me = await getSessionUser();
        if (!alive) return;
        setAuthed(Boolean(me));
      } catch {
        if (!alive) return;
        setAuthed(false);
      }
    })();
    return () => { alive = false; };
  }, []);

  const refreshCartCount = useCallback(async () => {
    try {
      const summary = await getCartSummary(); // { items: [{productId, quantity}], ... }
      const count = Array.isArray(summary?.items)
        ? summary.items.reduce((s, it) => s + (Number(it.quantity) || 1), 0)
        : 0;
      setCartCount(count);
    } catch {
      setCartCount(0);
    }
  }, []);

  useEffect(() => {
    const open = () => setOpenCart(true);
    refreshCartCount(); // ilk yükleme
    window.addEventListener("cart:open", open);
    window.addEventListener("cart-changed", refreshCartCount);
    window.addEventListener("auth-changed", refreshCartCount); // oturum değişince de yenile
    return () => {
      window.removeEventListener("cart:open", open);
      window.removeEventListener("cart-changed", refreshCartCount);
      window.removeEventListener("auth-changed", refreshCartCount);
    };
  }, [refreshCartCount]);

  return (
    <>
      <Routes>
        {/* landing */}
        <Route path="/" element={<HomePage />} />

        {/* auth */}
        <Route path="/login" element={<Login />} />
        <Route path="/create-account" element={<CreateAccount />} />

        {/* korunan rotalar */}
        <Route
          path="/game"
          element={
            <RequireAuth>
              <Games />
            </RequireAuth>
          }
        />
        <Route
          path="/game/:id"
          element={
            <RequireAuth>
              <GameDetails />
            </RequireAuth>
          }
        />
        <Route
          path="/cart"
          element={
            <RequireAuth>
              <Cart />
            </RequireAuth>
          }
        />
        <Route
          path="/library"
          element={
            <RequireAuth>
              <Library />
            </RequireAuth>
          }
        />
        <Route
          path="/wishlist"
          element={
            <RequireAuth>
              <Wishlist />
            </RequireAuth>
          }
        />
        <Route
          path="/friends"
          element={
            <RequireAuth>
              <Friends />
            </RequireAuth>
          }
        />
        <Route
          path="/signalr-test"
          element={
            <RequireAuth>
              <SignalRTest />
            </RequireAuth>
          }
        />
        <Route
          path="/debug"
          element={
            <RequireAuth>
              <div className="wrap py-10">
                <h1 className="text-3xl font-bold mb-6">Debug Info</h1>
                <div className="space-y-4">
                  <div className="p-4 bg-white/5 rounded-lg">
                    <h3 className="font-semibold mb-2">Environment Variables</h3>
                    <p>VITE_API_BASE: {import.meta.env.VITE_API_BASE || 'Not set'}</p>
                    <p>VITE_HUB_URL: {import.meta.env.VITE_HUB_URL || 'Not set'}</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-lg">
                    <h3 className="font-semibold mb-2">Storage</h3>
                    <p>SessionStorage authToken: {sessionStorage.getItem('authToken') ? 'Present' : 'Not found'}</p>
                    <p>LocalStorage authToken: {localStorage.getItem('authToken') ? 'Present' : 'Not found'}</p>
                  </div>
                  <div className="p-4 bg-white/5 rounded-lg">
                    <h3 className="font-semibold mb-2">Current Location</h3>
                    <p>Origin: {window.location.origin}</p>
                    <p>Port: {window.location.port}</p>
                  </div>
                </div>
              </div>
            </RequireAuth>
          }
        />

        {/* profil rotaları */}
        <Route path="/profile/:username" element={<Profile />} />
        <Route path="/profile" element={<ProfileMeRoute />} />

        {/* ödeme */}
        <Route
          path="/checkout"
          element={
            <RequireAuth>
              <Checkout />
            </RequireAuth>
          }
        />
        <Route
          path="/checkout-success"
          element={
            <RequireAuth>
              <CheckoutSuccess />
            </RequireAuth>
          }
        />

        {/* fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {/* Floating Sepet Butonu - Sadece giriş yapmış kullanıcılar için */}
      {authed && (
        <button
          onClick={() => setOpenCart(true)}
          className="fixed bottom-5 right-5 z-[62] px-4 py-2 rounded-xl border border-white/15 bg-black/50 text-white backdrop-blur hover:bg-black/70"
          aria-label="Sepeti aç"
          aria-expanded={openCart}
        >
          <span className="mr-2">🛒</span> Sepet
          {cartCount > 0 && !openCart && (
            <span className="ml-2 inline-flex items-center justify-center min-w-[24px] h-6 px-2 text-xs rounded-full bg-emerald-500 text-white">
              {cartCount}
            </span>
          )}
        </button>
      )}

      {/* Çekmeceler */}
      <CartDrawer open={openCart} onClose={() => setOpenCart(false)} />
      <MessageDrawer />
    </>
  );
}
