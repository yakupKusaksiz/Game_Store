// src/pages/CheckoutSuccess.jsx
import { useEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { getMyLibrary } from "../api/client.js";

export default function CheckoutSuccess() {
  const navigate = useNavigate();
  const location = useLocation();
  const [libraryItems, setLibraryItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const orderData = location.state;
  const { orderNumber, total, hasFreeGames } = orderData || {};

  useEffect(() => {
    if (!orderData) {
      navigate("/", { replace: true });
      return;
    }

    // Kütüphaneyi yükle
    loadLibrary();
  }, [orderData, navigate]);

  async function loadLibrary() {
    try {
      setLoading(true);
      const items = await getMyLibrary();
      setLibraryItems(items);
    } catch (error) {
      console.error("Kütüphane yüklenemedi:", error);
    } finally {
      setLoading(false);
    }
  }

  if (!orderData) return null;

  return (
    <div className="min-h-[60vh] max-w-4xl mx-auto py-8 px-4">
      <div className="text-center mb-8">
        <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        
        <h1 className="text-3xl font-bold mb-2">
          {hasFreeGames ? "🎮 Oyunlar Kütüphaneye Eklendi!" : "💳 Ödeme Tamamlandı!"}
        </h1>
        
        <p className="text-gray-400">
          {hasFreeGames 
            ? "Ücretsiz oyunlar başarıyla kütüphanenize eklendi"
            : `Sipariş #${orderNumber} başarıyla tamamlandı`
          }
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Sipariş Detayları */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
          <h2 className="text-xl font-semibold mb-4">
            {hasFreeGames ? "İşlem Detayları" : "Sipariş Detayları"}
          </h2>
          
          <div className="space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-400">Sipariş No:</span>
              <span className="font-mono">{orderNumber}</span>
            </div>
            
            <div className="flex justify-between">
              <span className="text-gray-400">Tarih:</span>
              <span>{new Date().toLocaleDateString('tr-TR')}</span>
            </div>
            
            <div className="flex justify-between">
              <span className="text-gray-400">Toplam:</span>
              <span className={`font-semibold ${total === 0 ? 'text-emerald-400' : ''}`}>
                {total === 0 ? 'ÜCRETSİZ' : `$${total.toFixed(2)}`}
              </span>
            </div>
            
            {hasFreeGames && (
              <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg">
                <p className="text-emerald-300 text-sm text-center">
                  🎉 Ücretsiz oyunlar anında kütüphanenize eklendi!
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Kütüphane Önizleme */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
          <h2 className="text-xl font-semibold mb-4">Kütüphaneniz</h2>
          
          {loading ? (
            <div className="text-center py-8 opacity-80">Yükleniyor...</div>
          ) : libraryItems.length > 0 ? (
            <div className="space-y-3">
              {libraryItems.slice(0, 5).map((item) => (
                <div key={item.id} className="flex items-center gap-3 p-2 rounded-lg bg-white/5">
                  <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold text-sm">
                    {item.title?.charAt(0) || 'G'}
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-sm truncate">{item.title}</p>
                    <p className="text-xs text-gray-400">{item.genre}</p>
                  </div>
                  <Link 
                    to={`/game/${item.id}`}
                    className="text-xs text-cyan-400 hover:text-cyan-300"
                  >
                    Oyna
                  </Link>
                </div>
              ))}
              
              {libraryItems.length > 5 && (
                <p className="text-center text-sm text-gray-400">
                  +{libraryItems.length - 5} oyun daha...
                </p>
              )}
            </div>
          ) : (
            <div className="text-center py-8 opacity-80">
              <p className="text-gray-400">Henüz oyun yok</p>
            </div>
          )}
          
          <div className="mt-4">
            <Link 
              to="/library"
              className="block w-full text-center bg-white/10 hover:bg-white/20 text-white font-semibold py-2 px-4 rounded-xl transition-colors"
            >
              Tüm Kütüphaneyi Gör
            </Link>
          </div>
        </div>
      </div>

      {/* Aksiyon Butonları */}
      <div className="mt-8 flex flex-col sm:flex-row gap-4 justify-center">
        <Link
          to="/games"
          className="bg-emerald-500 hover:bg-emerald-600 text-white font-semibold py-3 px-6 rounded-xl transition-colors text-center"
        >
          🎮 Daha Fazla Oyun Keşfet
        </Link>
        
        <Link
          to="/library"
          className="bg-white/10 hover:bg-white/20 text-white font-semibold py-3 px-6 rounded-xl transition-colors text-center"
        >
          📚 Kütüphaneye Git
        </Link>
        
        <Link
          to="/profile"
          className="bg-white/10 hover:bg-white/20 text-white font-semibold py-3 px-6 rounded-xl transition-colors text-center"
        >
          👤 Profilime Git
        </Link>
      </div>

      {/* Bilgi Kutusu */}
      <div className="mt-8 bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
        <h3 className="text-blue-300 font-semibold mb-2">💡 Bilgi</h3>
        <ul className="text-blue-300/80 text-sm space-y-1">
          <li>• Oyunlar kütüphanenizde kalıcı olarak saklanır</li>
          <li>• İstediğiniz zaman oynayabilirsiniz</li>
          <li>• Güncellemeler otomatik olarak gelir</li>
          <li>• Sorun yaşarsanız destek ekibimizle iletişime geçin</li>
        </ul>
      </div>
    </div>
  );
}
