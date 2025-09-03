// src/lib/signalr.js
import * as signalR from "@microsoft/signalr";
import { API_HOST } from "../api/client.js";

/* =========================
   HUB URL ÇÖZÜMLEME
   ========================= */
const RESOLVED_HUB_URL =
  (import.meta?.env?.VITE_HUB_URL) ||
  (API_HOST ? `${API_HOST}/hubs/chat` : "") ||
  "http://10.11.20.174:5155/hubs/chat"; // Fallback olarak backend IP'si

console.log("🔌 SignalR Hub URL:", RESOLVED_HUB_URL);
console.log("🔌 API_HOST:", API_HOST);
console.log("🔌 VITE_HUB_URL:", import.meta?.env?.VITE_HUB_URL);
console.log("🔌 Backend IP: 10.11.20.174:5155");

/* =========================
   STATE
   ========================= */
let connection = null;
let __SR_TOKEN = null;         // (opsiyonel) Bearer token
let __startPromise = null;     // start sırasında yarışları engelle
const State = signalR.HubConnectionState || {};

/* =========================
   TOKEN API
   ========================= */
export function setSignalRToken(token) {
  __SR_TOKEN = token || null;
  console.log("🔐 SignalR token set:", token ? token.substring(0, 20) + "..." : "null");
}

/* =========================
   BACKEND TEST
   ========================= */
// Backend'de SignalR hub'ının var olup olmadığını test et
async function testBackendSignalR() {
  try {
    const negotiateUrl = RESOLVED_HUB_URL.replace('/hubs/chat', '/hubs/chat/negotiate');
    console.log("🧪 Negotiation endpoint test ediliyor:", negotiateUrl);
    
    const response = await fetch(negotiateUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(__SR_TOKEN && { 'Authorization': `Bearer ${__SR_TOKEN}` })
      },
      body: JSON.stringify({ protocol: 'json', version: 1 })
    });
    
    if (response.ok) {
      const data = await response.json();
      console.log("✅ Negotiation başarılı:", data);
      return true;
    } else {
      console.error("❌ Negotiation başarısız:", response.status, response.statusText);
      return false;
    }
  } catch (error) {
    console.error("❌ Negotiation test hatası:", error);
    return false;
  }
}

/* =========================
   YARDIMCILAR
   ========================= */
function isConnectingLike(conn) {
  const s = conn?.state;
  return (
    s === "Connecting" || s === State.Connecting ||
    s === "Reconnecting" || s === State.Reconnecting
  );
}
function isConnected(conn) {
  const s = conn?.state;
  return (s === "Connected" || s === State.Connected);
}

// LongPolling ile tekrar deneme
async function retryWithLongPolling() {
  console.log("🔄 LongPolling ile tekrar deneniyor...");
  
  try {
    const longPollingOptions = {
      withCredentials: true,
      transport: signalR.HttpTransportType.LongPolling,
      skipNegotiation: false,
      serverTimeoutInMilliseconds: 30000,
      keepAliveIntervalInMilliseconds: 15000,
    };
    
    if (__SR_TOKEN) {
      const cleanToken = __SR_TOKEN.startsWith('Bearer ') ? __SR_TOKEN.substring(7) : __SR_TOKEN;
      longPollingOptions.accessTokenFactory = () => cleanToken;
      
      const url = new URL(RESOLVED_HUB_URL);
      url.searchParams.set('access_token', cleanToken);
      const finalUrl = url.toString();
      
      connection = new signalR.HubConnectionBuilder()
        .withUrl(finalUrl, longPollingOptions)
        .withAutomaticReconnect([0, 2000, 10000, 30000])
        .configureLogging(signalR.LogLevel.Debug)
        .build();
    } else {
      connection = new signalR.HubConnectionBuilder()
        .withUrl(RESOLVED_HUB_URL, longPollingOptions)
        .withAutomaticReconnect([0, 2000, 10000, 30000])
        .configureLogging(signalR.LogLevel.Debug)
        .build();
    }
    
    await connection.start();
    console.log("✅ LongPolling ile bağlantı başarılı!");
    return connection;
  } catch (error) {
    console.error("❌ LongPolling ile de bağlantı başarısız:", error);
    return null;
  }
}

export function getConnection() {
  return connection;
}

/* =========================
   BAŞLAT / DURDUR
   ========================= */
export async function startSignalR() {
  if (connection && (isConnected(connection) || isConnectingLike(connection))) {
    console.log("🔌 SignalR zaten bağlı veya bağlanıyor:", connection.state);
    return connection;
  }
  if (__startPromise) {
    console.log("🔌 SignalR başlatma zaten devam ediyor...");
    return __startPromise;
  }

  if (!RESOLVED_HUB_URL) {
    console.warn("❌ SignalR: HUB URL bulunamadı (VITE_HUB_URL/host fallback yok). Sohbet devre dışı.");
    return null;
  }

  console.log("🚀 SignalR bağlantısı başlatılıyor...");
  console.log("🔌 Hub URL:", RESOLVED_HUB_URL);
  console.log("🔐 Token mevcut mu:", !!__SR_TOKEN);

  // Önce backend'i test et
  const backendOk = await testBackendSignalR();
  if (!backendOk) {
    console.error("❌ Backend SignalR hub'ı bulunamadı veya erişilemiyor");
    return null;
  }

  const urlOptions = {
    withCredentials: true,
    transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
    skipNegotiation: false,
    serverTimeoutInMilliseconds: 30000,
    keepAliveIntervalInMilliseconds: 15000,
  };
  
  // Token varsa hem accessTokenFactory hem de query parameter olarak ekle
  if (__SR_TOKEN) {
    // Bearer prefix'i varsa kaldır
    const cleanToken = __SR_TOKEN.startsWith('Bearer ') ? __SR_TOKEN.substring(7) : __SR_TOKEN;
    
    // accessTokenFactory olarak ekle
    urlOptions.accessTokenFactory = () => cleanToken;
    console.log("🔐 Token eklendi (accessTokenFactory):", cleanToken.substring(0, 20) + "...");
    
    // Query parameter olarak da ekle (backend'de OnMessageReceived'da yakalanıyor)
    const url = new URL(RESOLVED_HUB_URL);
    url.searchParams.set('access_token', cleanToken);
    const finalUrl = url.toString();
    
    console.log("🔐 Token query parameter olarak eklendi:", finalUrl);
    
    connection = new signalR.HubConnectionBuilder()
      .withUrl(finalUrl, urlOptions)
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Debug)
      .build();
  } else {
    console.warn("⚠️ SignalR: Token yok, anonim bağlantı deneniyor");
    connection = new signalR.HubConnectionBuilder()
      .withUrl(RESOLVED_HUB_URL, urlOptions)
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Debug)
      .build();
  }

  // Debug: Tüm gelen event'leri yakala
  connection.on("ReceiveMessage", (...args) => {
    console.log("🔍 Hub'da ReceiveMessage event yakalandı:", args);
  });
  
  connection.on("ReceiveDm", (...args) => {
    console.log("🔍 Hub'da ReceiveDm event yakalandı:", args);
  });
  
  connection.on("MessageReceived", (...args) => {
    console.log("🔍 Hub'da MessageReceived event yakalandı:", args);
  });
  
  connection.on("DmReceived", (...args) => {
    console.log("🔍 Hub'da DmReceived event yakalandı:", args);
  });
  
  connection.on("chat.message", (...args) => {
    console.log("🔍 Hub'da chat.message event yakalandı:", args);
  });
  
  connection.on("dm.message", (...args) => {
    console.log("🔍 Hub'da dm.message event yakalandı:", args);
  });
  
  connection.on("message", (...args) => {
    console.log("🔍 Hub'da message event yakalandı:", args);
  });
  
  // Backend'de gelen tüm event'leri yakala
  connection.on("*", (...args) => {
    console.log("🔍 Hub'da WILDCARD event yakalandı:", args);
  });
  
  // Hub'da tanımlı tüm method'ları listele
  try {
    const hubMethods = Object.getOwnPropertyNames(connection);
    console.log("🔍 Hub'da tanımlı method'lar:", hubMethods);
  } catch (error) {
    console.log("⚠️ Hub method'ları listelenemedi:", error);
  }

  // Connection event'lerini dinle
  connection.onclose((error) => {
    console.log("🔌 SignalR bağlantısı kapandı:", error);
  });

  connection.onreconnecting((error) => {
    console.log("🔌 SignalR yeniden bağlanıyor:", error);
  });

  connection.onreconnected((connectionId) => {
    console.log("🔌 SignalR yeniden bağlandı, ConnectionId:", connectionId);
  });

  try {
    console.log("🔌 HubConnection oluşturuldu, bağlantı deneniyor...");

    __startPromise = connection.start()
      .then(() => {
        console.log("✅ SignalR bağlantısı başarılı:", RESOLVED_HUB_URL);
        console.log("🔌 Bağlantı durumu:", connection.state);
        console.log("🔌 ConnectionId:", connection.connectionId);
        console.log("🔌 Transport:", connection.connection?.transport?.constructor?.name || "Unknown");
        return connection;
      })
      .catch((err) => {
        console.error("❌ SignalR bağlanamadı:", RESOLVED_HUB_URL, err);
        console.error("❌ Hata detayları:", {
          message: err.message,
          name: err.name,
          stack: err.stack
        });
        
        // Transport hatası detayları
        if (err.message?.includes('transport')) {
          console.error("🚨 Transport hatası - WebSocket başarısız, LongPolling deneniyor...");
          // LongPolling ile tekrar dene
          return retryWithLongPolling();
        }
        
        connection = null;
        return null;
      })
      .finally(() => {
        __startPromise = null;
      });

    return __startPromise;
  } catch (error) {
    console.error("💥 SignalR HubConnection oluşturma hatası:", error);
    __startPromise = null;
    return null;
  }
}

export async function stopSignalR() {
  if (connection) {
    try {
      await connection.stop();
    } catch (e) {
      console.warn("[SignalR] stop error:", e);
    } finally {
      connection = null;
    }
  }
}

/* =========================
   EVENT / INVOKE
   ========================= */
export function on(event, handler) {
  if (!connection) return;
  connection.on?.(event, handler);
}

export function off(event, handler) {
  if (!connection) return;
  connection.off?.(event, handler);
}

export async function invoke(methodName, ...args) {
  if (!connection || !isConnected(connection)) {
    return null;
  }
  try {
    return await connection.invoke(methodName, ...args);
  } catch (e) {
    console.warn(`[SignalR] invoke(${methodName}) error:`, e);
    return null;
  }
}
