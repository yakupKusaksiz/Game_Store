// src/pages/Messages.jsx
import React, { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { chatApi, friendsApi, getSessionUser } from "../api/client.js";
import { startSignalR, on, off, getConnection, setSignalRToken } from "../lib/signalr";

// ---- normalize helpers (mesajlaşma için gerekenler) ----
function n(x, ...alts){ for (const a of [x, ...alts]) if (a!=null) return a; return undefined; }
function pickIds(m){
  const fromId = n(m?.senderId, m?.fromUserId, m?.fromId, m?.fromUserID);
  const toId   = n(m?.receiverId, m?.toUserId, m?.toId, m?.toUserID);
  return { fromId, toId };
}
function pickNames(m){
  const fromName = n(m?.senderUserName, m?.fromUserName, m?.fromUsername, m?.from);
  const toName   = n(m?.receiverUserName, m?.toUserName, m?.toUsername, m?.to);
  return { fromName, toName };
}
function pickText(m){ return n(m?.content, m?.text, m?.message, ""); }
function pickServerTs(m){
  const cand = [m?.createdAt, m?.sentAt, m?.timestampUtc, m?.timestamp];
  for (const v of cand){
    if (v == null) continue;
    if (typeof v === "number"){ const ms = v > 1e12 ? v : v * 1000; return Number.isFinite(ms) ? ms : null; }
    if (typeof v === "string"){
      const mDotNet = v.match(/Date\((\d+)\)/);
      if (mDotNet){ const ms = Number(mDotNet[1]); if (Number.isFinite(ms)) return ms; }
      const p = Date.parse(v); if (!Number.isNaN(p)) return p;
    }
  }
  return null;
}
function pickRawTs(m){
  return n(m?.createdAt, m?.sentAt, m?.timestampUtc, m?.timestamp, m?.date, m?.createdDate, m?.createdOn, m?.sentOn, m?.time, m?.messageTime);
}
function fmtTimeUTC(ms){
  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", timeZone: "UTC",
  }).format(new Date(ms));
}
function displayTime(ms, raw){
  if (ms != null && Number.isFinite(ms)) return fmtTimeUTC(ms);
  if (typeof raw === "string" && raw.trim()){
    const m = raw.match(/(\d{2}:\d{2})(?::\d{2})?/); return m ? m[1] : raw;
  }
  return "";
}
const lc = (s) => (s || "").toLowerCase();

// SignalR event payload’ını tek noktadan normalize et
function normalizeIncoming(args) {
  // 1) Tek obje geldiyse
  if (args.length === 1 && typeof args[0] === "object" && args[0] !== null) {
    const o = args[0];
    const { fromId, toId } = pickIds(o);
    const { fromName, toName } = pickNames(o);
    return {
      fromId, toId,
      fromName, toName,
      text: pickText(o),
      ts: pickServerTs(o),
      rawTs: pickRawTs(o),
    };
  }

  // 2) Parametreli geldiyse (fromName, toName, text, ts?) varsayalım
  const [pFrom, pTo, pText, pTs] = args;
  const obj = { from: pFrom, to: pTo, content: pText, createdAt: pTs };
  const { fromId, toId } = pickIds(obj);
  const fromName = typeof pFrom === "string" ? pFrom : undefined;
  const toName   = typeof pTo   === "string" ? pTo   : undefined;
  return {
    fromId, toId, fromName, toName,
    text: pickText(obj) || (typeof pText === "string" ? pText : ""),
    ts: pickServerTs(obj),
    rawTs: pickRawTs(obj) ?? (typeof pTs !== "object" ? pTs : undefined),
  };
}

export default function Messages() {
  const [searchParams] = useSearchParams();
  const urlUser = searchParams.get("user") || "";  // ?user=ali
  const urlId = searchParams.get("id");            // ?id=42

  const [currentUser, setCurrentUser] = useState(null); // { id, username, ... }
  const [targetUsername, setTargetUsername] = useState(urlUser);
  const [targetId, setTargetId] = useState(urlId ? Number(urlId) : null);

  // { [lower(username)]: Message[] }
  const [messages, setMessages] = useState({});
  const [chatInput, setChatInput] = useState("");
  const [srConnected, setSrConnected] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToEnd = () =>
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 0);

  const appendMsg = useCallback((chatKey, item) => {
    if (!chatKey) return;
    setMessages(prev => {
      const list = prev[chatKey] || [];
      return { ...prev, [chatKey]: [...list, item] };
    });
    scrollToEnd();
  }, []);

  // Me'yi backend'den çek (cookie tabanlı oturum varsayıldı)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await getSessionUser(); // { id, username, ... }
        if (!cancelled) setCurrentUser(me || null);
      } catch (e) {
        console.warn("Me alınamadı:", e);
        if (!cancelled) setCurrentUser(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Eğer sadece username geldiyse id’yi listeden bul
  useEffect(() => {
    (async () => {
      if (targetId != null || !targetUsername) return;
      try {
        const list = await friendsApi.list();
        const match = list.find(f =>
          (f.username || f.userName || f.friendUsername)?.toLowerCase() === targetUsername.toLowerCase()
        );
        if (match) {
          const id = match.friendUserId ?? match.id ?? match.userId ?? match.friendId ?? null;
          if (id != null) setTargetId(id);
        }
      } catch {}
    })();
  }, [targetUsername, targetId]);

  // Geçmişi çek
  const loadHistory = useCallback(async () => {
    if (targetId == null || !targetUsername || !currentUser?.id) return;
    try {
      const meId = currentUser.id;
      const res = await chatApi.getDMHistory(targetId);
      const list = (res || []).map((m) => {
        const { fromId, toId } = pickIds(m);
        const { fromName } = pickNames(m);
        const isMine = (fromId != null && meId != null) ? (Number(fromId) === Number(meId)) : (fromName === currentUser?.username);
        return {
          id: m.id ?? crypto.randomUUID?.() ?? Math.random(),
          fromId, toId,
          fromName: isMine ? currentUser?.username : (fromName ?? targetUsername),
          text: pickText(m),
          ts: pickServerTs(m),
          rawTs: pickRawTs(m),
          isMine,
        };
      });

      const key = lc(targetUsername);
      setMessages(prev => ({ ...prev, [key]: list }));
      scrollToEnd();
    } catch (e) {
      console.error("DM geçmişi yüklenemedi:", e?.message || e);
    }
  }, [targetId, targetUsername, currentUser]);

  // SignalR subscribe
  useEffect(() => {
    const handlers = [];
    let isMounted = true;

    // Authentication token'ı SignalR'a ekle
    const token = sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
    if (token) {
      setSignalRToken(token);
      console.log("🔐 SignalR token set:", token.substring(0, 20) + "...");
    } else {
      console.warn("⚠️ Token bulunamadı! authToken key'i kontrol ediliyor...");
    }

    startSignalR()
      .then((conn) => {
        if (!isMounted) return;
        setSrConnected(true);
        conn.onclose(() => setSrConnected(false));

        const meId = currentUser?.id;
        const meNameLC = lc(currentUser?.username);

        // Ortak ekleme fonksiyonu
        const addIncoming = (norm) => {
          const fromLC = lc(norm.fromName);
          const toLC   = lc(norm.toName);

          const isMine = (norm.fromId != null && meId != null)
            ? (Number(norm.fromId) === Number(meId))
            : (fromLC && meNameLC && fromLC === meNameLC);

          // Ben gönderdiysem konuşma karşı taraf anahtarında, değilse gönderen taraf anahtarında tutulmalı
          const chatKey = isMine ? (toLC || lc(targetUsername)) : (fromLC || lc(targetUsername));
          if (!chatKey) return;

          const newMsg = {
            id: crypto.randomUUID?.() ?? Math.random(),
            fromId: norm.fromId,
            toId: norm.toId,
            fromName: norm.fromName,
            text: norm.text,
            ts: norm.ts,
            rawTs: norm.rawTs,
            isMine,
          };
          appendMsg(chatKey, newMsg);
        };

        const hChatMsg = (...args) => {
          try {
            const norm = normalizeIncoming(args);
            addIncoming(norm);
          } catch (e) {
            console.error("ChatMessage parse hatası:", e);
          }
        };

        const hChatAck = (...args) => {
          try {
            const norm = normalizeIncoming(args);
            addIncoming(norm);
          } catch (e) {
            console.error("ChatAck parse hatası:", e);
          }
        };

        // Backend'deki gerçek event isimlerini kullan
        on("chat.message", hChatMsg);
        handlers.push(["chat.message", hChatMsg]);

        // Typing event'ini de dinle
        const hTyping = (data) => {
          console.log("⌨️ Typing indicator:", data);
        };
        on("chat.typing", hTyping);
        handlers.push(["chat.typing", hTyping]);
      })
      .catch((e) => console.error("SignalR start error:", e));

    return () => {
      isMounted = false;
      handlers.forEach(([evt, fn]) => off(evt, fn));
    };
  }, [currentUser?.id, currentUser?.username, targetUsername, appendMsg]);

  // URL/parametreler ve currentUser hazır olduğunda geçmişi çek
  useEffect(() => { loadHistory(); }, [loadHistory]);

  // mesaj gönder
  const sendChat = async () => {
    const text = chatInput.trim();
    if (!text || !targetUsername) return;
    
    console.log("📤 Mesaj gönderiliyor:", { text, targetUsername });
    setChatInput("");
    
    try {
      const connection = getConnection();
      if (!connection) {
        console.error("❌ SignalR bağlantısı yok!");
        return;
      }
      
      console.log("🔌 Bağlantı durumu:", connection.state);
      console.log("🔌 ConnectionId:", connection.connectionId);
      
      const result = await connection.invoke("SendDm", targetUsername, text);
      console.log("✅ Mesaj gönderildi, sonuç:", result);
      
      // ACK gelince server saatli kayıt eklenecek (hChatMsg)
    } catch (e) {
      console.error("❌ [SR] SendDm hatası:", e);
      console.error("❌ Hata detayları:", {
        message: e.message,
        name: e.name,
        stack: e.stack
      });
      
      // Hata durumunda mesajı geri ekle
      setChatInput(text);
    }
  };

  const listKey = lc(targetUsername);
  const list = listKey ? (messages[listKey] || []) : [];

  return (
    <div className="wrap py-10 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-wide">Mesajlaşma</h1>
          <p className="opacity-80 mt-1">
            {targetUsername ? `@${targetUsername} ile sohbet` : "Sağdan/URL'den kullanıcı seç"}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-sm opacity-60">
            {srConnected ? <span className="text-green-400">● Canlı</span> : <span className="text-yellow-400">● Bağlantı…</span>}
          </div>
          <Link to="/friends" className="btn ghost">← Arkadaşlara Dön</Link>
        </div>
      </div>

      {/* Başlık */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold">
            {(targetUsername?.[0] || "?").toUpperCase()}
          </div>
          <strong>{targetUsername || "Kullanıcı seçilmedi"}</strong>
        </div>
        {targetUsername && (
          <button className="btn ghost !py-1 !px-3" onClick={()=>{ setTargetUsername(""); setTargetId(null); }}>
            Kapat
          </button>
        )}
      </div>

      {/* Mesaj listesi */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-5 flex flex-col min-h-[520px]">
        <div className="flex-1 overflow-y-auto py-1 space-y-2">
          {!targetUsername ? (
            <div className="h-full grid place-items-center text-center opacity-70">
              <div>
                <div className="text-xl font-semibold mb-2">Sohbet başlatmak için kullanıcı seç</div>
                <div className="text-sm">URL’ye <code>?user=kisi</code> ekleyebilir veya Friends sayfasından “Mesaj” butonuna geçiş yapabilirsin.</div>
              </div>
            </div>
          ) : (
            list.map((m, idx) => {
              const cls = m.isMine
                ? "ml-auto bg-emerald-500/20 border border-emerald-500/30"
                : "bg-white/10 border border-white/10";
              return (
                <div key={m.id ?? idx} className={`max-w-[80%] rounded-xl px-3 py-2 text-sm ${cls}`}>
                  {!m.isMine && (
                    <div className="text-[10px] opacity-70 mb-0.5">{m.fromName ?? targetUsername}</div>
                  )}
                  <div className="opacity-90 break-words">{m.text}</div>
                  <div className="text-[10px] opacity-60 mt-1">{displayTime(m.ts, m.rawTs)}</div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e)=>{ e.preventDefault(); sendChat(); }}
          className="flex gap-2 pt-3 border-t border-white/10"
        >
          <input
            disabled={!targetUsername}
            value={chatInput}
            onChange={(e)=>setChatInput(e.target.value)}
            placeholder={targetUsername ? "Mesaj yaz..." : "Önce kullanıcı seç"}
            className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none disabled:opacity-50"
          />
          <button disabled={!targetUsername} className="btn cta !py-2 !px-4">Gönder</button>
        </form>
      </div>
    </div>
  );
}
