// src/pages/Checkout.jsx
import { useEffect, useState, useMemo } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { api, cartApi, addToLibrary, getCartSummary } from "../api/client.js";
import toast from "react-hot-toast";

export default function Checkout() {
  const navigate = useNavigate();
  const location = useLocation();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);

  const [formData, setFormData] = useState({
    address: "",
    city: "",
    postalCode: "",
    cardNumber: "",
    cardExpiry: "",
    cardCvv: "",
    cardName: "",
  });

  async function loadCart() {
    try {
      setLoading(true);
      // cartApi.get() yerine getCartSummary kullan
      const cartData = await getCartSummary();
      const arr = Array.isArray(cartData?.items) ? cartData.items : [];
      setItems(arr);
      if (arr.length === 0) {
        toast("Sepetiniz boş.", { icon: "🧺" });
        navigate("/cart", { replace: true });
      }
    } catch (e) {
      console.error(e);
      toast.error("Sepet yüklenemedi.");
      navigate("/cart", { replace: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const subtotal = useMemo(
    () =>
      items.reduce(
        (s, it) =>
          s +
          (Number(it.price) || 0) *
            (Number(it.qty ?? it.quantity ?? 1) || 1),
        0
      ),
    [items]
  );
  const tax = useMemo(() => +(subtotal * 0.18).toFixed(2), [subtotal]);
  const total = useMemo(() => +(subtotal + tax).toFixed(2), [subtotal, tax]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((p) => ({ ...p, [name]: value }));
  };

  async function serverCheckout(payload) {
    // Backend'ine göre olası uçlar:
    const attempts = [
      () => api.post("/orders/checkout", payload),
      () => api.post("/checkout", payload),
      () => api.post("/payments/checkout", payload),
      () => api.post("/orders", payload),
    ];

    let lastErr = null;
    for (const call of attempts) {
      try {
        const { data } = await call();
        return data || {};
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr;
  }

  async function clearServerCart() {
    // Toplu temizleme endpoint'in yoksa tek tek sil
    try {
      await Promise.all(
        items.map((i) => cartApi.remove(i.gameId ?? i.id))
      );
    } catch (e) {
      // Sessiz geç: başarısız olursa kullanıcı tekrar deneyebilir
      console.warn("Cart clear failed:", e?.message || e);
    }
  }



  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!items.length || isProcessing) return;

    setIsProcessing(true);
    try {
      // Tüm oyunları direkt kütüphaneye ekle (ödeme bilgisi gerekmez)
      await processAllGames();

      // Sunucu sepeti temizlemiyorsa, client'tan da temizlemeyi dene
      await clearServerCart();

      toast.success("Oyunlar kütüphaneye eklendi! 🎉");
      navigate("/checkout-success", {
        replace: true,
        state: { 
          orderNumber: `ORDER-${Date.now()}`, 
          total,
          hasFreeGames: true 
        },
      });
    } catch (err) {
      console.error(err);
      const msg =
        err?.response?.data?.message ||
        err?.response?.data?.title ||
        err?.message ||
        "İşlem tamamlanamadı.";
      toast.error(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  // Tüm oyunları kütüphaneye ekle
  async function processAllGames() {
    for (const item of items) {
      try {
        await addToLibrary(item.gameId ?? item.id);
        console.log(`${item.title} kütüphaneye eklendi`);
      } catch (error) {
        console.error(`${item.title} kütüphaneye eklenemedi:`, error);
      }
    }
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] grid place-items-center opacity-80">
        Yükleniyor…
      </div>
    );
  }

  if (!items.length) return null;



  return (
    <div className="min-h-[60vh] max-w-6xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Ödeme</h1>
        <p className="text-gray-400 mt-2">
          Teslimat adresi ve ödeme bilgilerinizi girin
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Ödeme Formu */}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="text-xl font-semibold mb-4">Teslimat Adresi</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">Adres</label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    placeholder="Adres bilgisi"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Şehir
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city}
                      onChange={handleInputChange}
                      placeholder="Şehir"
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Posta Kodu
                    </label>
                    <input
                      type="text"
                      name="postalCode"
                      value={formData.postalCode}
                      onChange={handleInputChange}
                      placeholder="Posta kodu"
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="text-xl font-semibold mb-4">Kart Bilgileri</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Kart Üzerindeki İsim
                  </label>
                  <input
                    type="text"
                    name="cardName"
                    value={formData.cardName}
                    onChange={handleInputChange}
                                          placeholder="Kart üzerindeki isim"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Kart Numarası
                  </label>
                  <input
                    type="text"
                    name="cardNumber"
                    value={formData.cardNumber}
                    onChange={handleInputChange}
                                          placeholder="1234 5678 9012 3456"
                    className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Son Kullanma
                    </label>
                    <input
                      type="text"
                      name="cardExpiry"
                      value={formData.cardExpiry}
                      onChange={handleInputChange}
                      placeholder="MM/YY"
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      CVV
                    </label>
                    <input
                      type="text"
                      name="cardCvv"
                      value={formData.cardCvv}
                      onChange={handleInputChange}
                      placeholder="123"
                      className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 focus:ring-2 focus:ring-cyan-300 focus:border-transparent"
                    />
                  </div>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isProcessing}
              className="w-full bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white font-semibold py-4 px-6 rounded-2xl transition-colors"
            >
              {isProcessing
                ? "İşleniyor..."
                : `$${total.toFixed(2)} - Ödemeyi Tamamla`}
            </button>

            <Link
              to="/cart"
              className="block text-center w-full bg-white/10 hover:bg-white/20 text-white font-semibold py-3 px-6 rounded-2xl transition-colors"
            >
              Sepete Geri Dön
            </Link>
          </form>



        {/* Sipariş Özeti */}
        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-xl font-semibold mb-4">Sipariş Özeti</h2>
            <div className="space-y-3">
              {items.map((item) => {
                const qty = Number(item.qty ?? item.quantity ?? 1) || 1;
                const price = Number(item.price || 0);
                const isFree = price === 0;
                
                return (
                  <div
                    key={item.gameId ?? item.id}
                    className="flex items-center justify-between py-2"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold text-sm">
                        {(item.title ?? item.name)?.charAt(0)}
                      </div>
                      <div>
                        <p className="font-medium">{item.title ?? item.name}</p>
                        <p className="text-sm text-gray-400">Adet: {qty}</p>
                        {isFree && (
                          <span className="text-xs text-emerald-400 font-medium">ÜCRETSİZ</span>
                        )}
                      </div>
                    </div>
                    <span className={`font-semibold ${isFree ? 'text-emerald-400' : ''}`}>
                      {isFree ? 'ÜCRETSİZ' : `$${(price * qty).toFixed(2)}`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-white/10 mt-4 pt-4 space-y-2">
              <div className="flex justify-between">
                <span>Ara Toplam</span>
                <span>${subtotal.toFixed(2)}</span>
              </div>
              {total > 0 && (
                <>
                  <div className="flex justify-between">
                    <span>KDV (18%)</span>
                    <span>${tax.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-lg font-semibold pt-2 border-t border-white/10">
                    <span>Toplam</span>
                    <span>${total.toFixed(2)}</span>
                  </div>
                </>
              )}
              {total === 0 && (
                <div className="text-center py-4">
                  <span className="text-2xl font-bold text-emerald-400">TAMAMEN ÜCRETSİZ!</span>
                </div>
              )}
            </div>
          </div>

          <Link
            to="/games"
            className="block text-center w-full bg-white text-slate-900 font-semibold py-3 px-6 rounded-2xl hover:opacity-90"
          >
            Alışverişe Devam Et
          </Link>
        </div>
      </div>
    </div>
  );
}
