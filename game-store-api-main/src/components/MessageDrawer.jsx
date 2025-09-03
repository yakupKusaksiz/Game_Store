// src/components/MessageDrawer.jsx
import React, { useEffect, useRef, useState, useCallback } from "react";
import { chatApi, friendsApi, getMe } from "../api/client.js";
import { startSignalR, on, off, getConnection, setSignalRToken } from "../lib/signalr";

/* ---------- Public API: dışarıdan aç/kapat ---------- */
export function openMessageDrawer({ username, userId } = {}) {
  const detail = { username, userId };
  window.dispatchEvent(new CustomEvent("message:open", { detail }));
  document.dispatchEvent(new CustomEvent("message:open", { detail }));
  if (typeof window !== "undefined") window.openMessageDrawer = openMessageDrawer;
}
export function closeMessageDrawer() {
  window.dispatchEvent(new Event("message:close"));
  document.dispatchEvent(new CustomEvent("message:close", { detail: {} }));
  if (typeof window !== "undefined") window.closeMessageDrawer = closeMessageDrawer;
}

/* ---------- Helpers ---------- */
const lc = (s) => (s || "").toLowerCase();
const ensureDict = (val) => (val && typeof val === "object" && !Array.isArray(val)) ? val : {};
const ensureArray = (val) => Array.isArray(val) ? val : [];

function sanitizeMsg(m, fallback = {}) {
  if (!m || typeof m !== "object") return null;
  return {
    id: m.id ?? (globalThis.crypto?.randomUUID?.() || Math.random()),
    fromId: m.fromId ?? null,
    toId: m.toId ?? null,
    fromName: m.fromName ?? fallback.fromName ?? "",
    text: m.text ?? "",
    ts: Number.isFinite(m.ts) ? m.ts : null,
    rawTs: m.rawTs ?? "",
    isMine: Boolean(m.isMine),
  };
}

/* ---------- normalize helpers ---------- */
const n = (x, ...alts) => { for (const a of [x, ...alts]) if (a!=null) return a; };
function pickIds(m){ const fromId = n(m?.senderId, m?.fromUserId, m?.fromId, m?.fromUserID); const toId = n(m?.receiverId, m?.toUserId, m?.toId, m?.toUserID); return { fromId, toId }; }
function pickNames(m){ const fromName = n(m?.senderUserName, m?.fromUserName, m?.fromUsername, m?.from); const toName = n(m?.receiverUserName, m?.toUserName, m?.toUsername, m?.to); return { fromName, toName }; }
function pickText(m){ return n(m?.content, m?.text, m?.message, ""); }
function pickServerTs(m){
  const cand = [m?.createdAt, m?.sentAt, m?.timestampUtc, m?.timestamp, m?.ts];
  for (const v of cand){
    if (v == null) continue;
    
    if (typeof v === "number"){ 
      const ms = v > 1e12 ? v : v * 1000; 
      if (Number.isFinite(ms)) return ms;
    }
    
    if (typeof v === "string"){
      // .NET Date format'ını kontrol et
      const mDotNet = v.match?.(/Date\((\d+)\)/);
      if (mDotNet){ 
        const ms = Number(mDotNet[1]); 
        if (Number.isFinite(ms)) return ms; 
      }
      
      // ISO string format'ını kontrol et
      const p = Date.parse(v); 
      if (!Number.isNaN(p)) return p;
      
      // Custom format'ları kontrol et
      const customFormats = [
        /(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/, // ISO-like
        /(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/, // DD/MM/YYYY HH:MM
        /(\d{2}):(\d{2})/ // HH:MM
      ];
      
      for (const format of customFormats) {
        const match = v.match(format);
        if (match) {
          try {
            if (format.source.includes('T')) {
              // ISO format
              return Date.parse(v);
            } else if (format.source.includes('/')) {
              // DD/MM/YYYY HH:MM format
              const [, day, month, year, hour, minute] = match;
              return new Date(year, month - 1, day, hour, minute).getTime();
            } else {
              // HH:MM format - bugün olarak kabul et
              const [, hour, minute] = match;
              const today = new Date();
              today.setHours(parseInt(hour), parseInt(minute), 0, 0);
              return today.getTime();
            }
          } catch (error) {
            console.log("Custom timestamp parse hatası:", error);
          }
        }
      }
    }
  }
  return null;
}
function pickRawTs(m){ return n(m?.createdAt, m?.sentAt, m?.timestampUtc, m?.timestamp, m?.date, m?.createdDate, m?.createdOn, m?.sentOn, m?.time, m?.messageTime); }
function fmtTimeUTC(ms){
  const date = new Date(ms);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const isYesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000).toDateString() === date.toDateString();
  
  if (isToday) {
    // Bugün: sadece saat
    return date.toLocaleTimeString("tr-TR", { 
      hour: "2-digit", 
      minute: "2-digit" 
    });
  } else if (isYesterday) {
    // Dün: "Dün" + saat
    return `Dün ${date.toLocaleTimeString("tr-TR", { 
      hour: "2-digit", 
      minute: "2-digit" 
    })}`;
  } else {
    // Diğer günler: gün/ay + saat
    return date.toLocaleDateString("tr-TR", { 
      day: "2-digit", 
      month: "2-digit" 
    }) + " " + date.toLocaleTimeString("tr-TR", { 
      hour: "2-digit", 
      minute: "2-digit" 
    });
  }
}

function displayTime(ms, raw){
  if (ms!=null && Number.isFinite(ms)) {
    return fmtTimeUTC(ms);
  }
  
  if (typeof raw==="string" && raw.trim()){
    // Raw timestamp string'ini parse et
    try {
      const parsedDate = new Date(raw);
      if (!isNaN(parsedDate.getTime())) {
        return fmtTimeUTC(parsedDate.getTime());
      }
    } catch (error) {
      console.log("Raw timestamp parse hatası:", error);
    }
    
    // Eğer parse edilemezse, regex ile dene
    const m = raw.match(/(\d{2}:\d{2})(?::\d{2})?/);
    if (m) return m[1];
    
    return raw;
  }
  
  return "";
}
function normalizeIncoming(args){
  if (args.length===1 && typeof args[0]==="object" && args[0]){
    const o=args[0]; const {fromId,toId}=pickIds(o); const {fromName,toName}=pickNames(o);
    return {fromId,toId,fromName,toName,text:pickText(o),ts:pickServerTs(o),rawTs:pickRawTs(o)};
  }
  const [pFrom,pTo,pText,pTs]=args;
  const obj={from:pFrom,to:pTo,content:pText,createdAt:pTs}; const {fromId,toId}=pickIds(obj);
  const fromName = typeof pFrom==="string" ? pFrom : undefined;
  const toName   = typeof pTo==="string"   ? pTo   : undefined;
  return {fromId,toId,fromName,toName,text:pickText(obj)||(typeof pText==="string"?pText:""),ts:pickServerTs(obj),rawTs:pickRawTs(obj)??(typeof pTs!=="object"?pTs:undefined)};
}

/* ---------- Component ---------- */
export default function MessageDrawer(){
  const [me, setMe] = useState(null);
  const [messages,setMessages]=useState({});
  const [open,setOpen]=useState(false);
  const [targetUsername,setTargetUsername]=useState("");
  const [targetId,setTargetId]=useState(null);
  const [chatInput,setChatInput]=useState("");
  const [srConnected,setSrConnected]=useState(false);
  const messagesEndRef=useRef(null);
  const startedRef = useRef(false); // StrictMode guard
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const listKey = lc(targetUsername);
  const rawList = ensureArray(messages[listKey]);
  const list = rawList.map((m)=>sanitizeMsg(m, { fromName: targetUsername })).filter(Boolean);
  
  // Geçmiş
  const loadHistory = useCallback(async () => {
    console.log("🔍 loadHistory başladı - Parametreler:", { targetId, targetUsername, me });
    
    if (targetId==null || !targetUsername) {
      console.log("❌ loadHistory erken çıkış:", { targetId, targetUsername });
      return;
    }
    
    console.log("✅ loadHistory devam ediyor - Backend çağrısı yapılıyor...");
    
    try{
      setIsLoadingHistory(true);
      console.log("📚 DM geçmişi yükleniyor:", { targetId, targetUsername });
      
      const meId = me?.id;
      console.log("🔍 Me ID:", meId);
      
      console.log("📡 chatApi.getDMHistory çağrılıyor:", targetId);
      const res = await chatApi.getDMHistory(targetUsername);
      console.log("📡 Backend response:", res);
      
      console.log("📚 Backend'den gelen mesajlar:", res);
      
      const arr = ensureArray(res).map((m)=>{
        const {fromId,toId}=pickIds(m); 
        const {fromName}=pickNames(m);
        const isMine = (fromId!=null && meId!=null) ? (fromId===meId) : (fromName===me?.username);
        
        const sanitizedMsg = sanitizeMsg({
          id: m.id ?? globalThis.crypto?.randomUUID?.() ?? Math.random(),
          fromId,toId,
          fromName: isMine ? me?.username : (fromName ?? targetUsername),
          text: pickText(m),
          ts: pickServerTs(m),
          rawTs: pickRawTs(m),
          isMine,
        }, { fromName: targetUsername });
        
        console.log("📚 Mesaj normalize edildi:", { original: m, sanitized: sanitizedMsg });
        return sanitizedMsg;
      }).filter(Boolean);

      // Mesajları timestamp'e göre sırala (eskiden yeniye)
      arr.sort((a, b) => {
        const tsA = a.ts || 0;
        const tsB = b.ts || 0;
        return tsA - tsB;
      });

      console.log("📚 Sıralanmış mesajlar:", arr);

      const key = lc(targetUsername);
      setMessages(prev=>{
        const base = ensureDict(prev);
        const updated = { ...base, [key]: arr };
        console.log("📚 Messages state güncellendi:", { key, messageCount: arr.length, updated });
        return updated;
      });
      
      // Scroll to bottom
      setTimeout(()=>messagesEndRef.current?.scrollIntoView({behavior:"smooth"}),100);
      
    }catch(e){ 
      console.error("❌ DM geçmişi yüklenemedi:", e?.message || e);
      
      // Hata durumunda kullanıcıya bilgi ver
      const key = lc(targetUsername);
      setMessages(prev => ({
        ...prev,
        [key]: []
      }));
    } finally {
      setIsLoadingHistory(false);
    }
  }, [targetId, targetUsername, me?.id]);

  // Parametreli loadHistory (kullanıcı adı kullanarak)
  const loadHistoryWithParams = useCallback(async (userId, username) => {
    console.log("🔍 loadHistoryWithParams başladı:", { userId, username, me });
    
    if (!username) {
      console.log("❌ loadHistoryWithParams erken çıkış:", { userId, username });
      return;
    }
    
    console.log("✅ loadHistoryWithParams devam ediyor - Backend çağrısı yapılıyor...");
    
    try{
      setIsLoadingHistory(true);
      console.log("📚 DM geçmişi yükleniyor:", { username });
      
      const meId = me?.id;
      const meUsername = me?.username;
      console.log("🔍 Me bilgileri:", { meId, meUsername });
      
      // Kullanıcı adı kullanarak mesaj geçmişini al
      console.log("📡 chatApi.getDMHistory çağrılıyor:", username);
      const res = await chatApi.getDMHistory(username);
      console.log("📡 Backend response:", res);
      
      console.log("📚 Backend'den gelen mesajlar:", res);
      
      const arr = ensureArray(res).map((m)=>{
        const {fromId,toId}=pickIds(m); 
        const {fromName}=pickNames(m);
        const isMine = (fromId!=null && meId!=null) ? (fromId===meId) : (fromName===meUsername);
        
        const sanitizedMsg = sanitizeMsg({
          id: m.id ?? globalThis.crypto?.randomUUID?.() ?? Math.random(),
          fromId,toId,
          fromName: isMine ? meUsername : (fromName ?? username),
          text: pickText(m),
          ts: pickServerTs(m),
          rawTs: pickRawTs(m),
          isMine,
        }, { fromName: username });
        
        console.log("📚 Mesaj normalize edildi:", { original: m, sanitized: sanitizedMsg });
        return sanitizedMsg;
      }).filter(Boolean);

      // Mesajları timestamp'e göre sırala (eskiden yeniye)
      arr.sort((a, b) => {
        const tsA = a.ts || 0;
        const tsB = b.ts || 0;
        return tsA - tsB;
      });

      console.log("📚 Sıralanmış mesajlar:", arr);

      const key = lc(username);
      setMessages(prev=>{
        const base = ensureDict(prev);
        const updated = { ...base, [key]: arr };
        console.log("📚 Messages state güncellendi:", { key, messageCount: arr.length, updated });
        return updated;
      });
      
      // Scroll to bottom
      setTimeout(()=>messagesEndRef.current?.scrollIntoView({behavior:"smooth"}),100);
      
    }catch(e){ 
      console.error("❌ DM geçmişi yüklenemedi:", e?.message || e);
      
      // Hata durumunda kullanıcıya bilgi ver
      const key = lc(username);
      setMessages(prev => ({
        ...prev,
        [key]: []
      }));
    } finally {
      setIsLoadingHistory(false);
    }
  }, [me?.id, me?.username]);
  
  // Gelen mesajları işle
  const handleIncomingMessage = (message) => {
    try {
      console.log("📨 Gelen mesaj işleniyor:", message);
      
      if (!message || !message.text) {
        console.log("⚠️ Mesaj geçersiz, text yok");
        return;
      }
      
      // Mesajı doğru chat key'ine ekle
      let chatKey = null;
      
      if (message.fromName && message.fromName !== me?.username) {
        // Başkasından gelen mesaj
        chatKey = lc(message.fromName);
      } else if (message.toName && message.toName !== me?.username) {
        // Başkasına giden mesaj
        chatKey = lc(message.toName);
      } else if (targetUsername) {
        // Mevcut chat
        chatKey = lc(targetUsername);
      }
      
      if (chatKey) {
        const newMsg = {
          id: message.messageId || message.id || (globalThis.crypto?.randomUUID?.() ?? Math.random()),
          fromId: message.from,
          toId: message.to,
          fromName: message.fromName || message.fromUsername,
          text: message.text || message.content,
          ts: message.ts ? new Date(message.ts).getTime() : Date.now(),
          isMine: message.from === me?.id || message.fromName === me?.username,
        };
        
        console.log("📨 Mesaj state'e ekleniyor:", { chatKey, newMsg });
        
        setMessages(prev => ({
          ...prev,
          [chatKey]: [...(prev[chatKey] || []), newMsg]
        }));
        
        // Scroll to bottom
        setTimeout(() => messagesEndRef.current?.scrollIntoView({behavior:"smooth"}), 100);
      }
    } catch (error) {
      console.error("❌ Mesaj işleme hatası:", error);
    }
  };

  // me'yi çek ve SignalR token'ını set et
  useEffect(() => {
    let conn = null;
    
    (async () => {
      try { 
        setMe(await getMe()); 
        
        // Token'ı SignalR'a set et
        const token = sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
        if (token) {
          setSignalRToken(token);
          console.log("🔐 Component mount'ta token SignalR'a set edildi");
          
          // SignalR bağlantısını başlat
          try {
            conn = await startSignalR();
            if (conn) {
              setSrConnected(true);
              console.log("✅ SignalR bağlantısı component mount'ta başarılı");
              
              // Bağlantı durumunu dinle
              conn.onclose(() => {
                setSrConnected(false);
                console.log("🔌 SignalR bağlantısı kapandı");
              });
              
              conn.onreconnecting(() => {
                setSrConnected(false);
                console.log("🔌 SignalR yeniden bağlanıyor");
              });
              
              conn.onreconnected(() => {
                setSrConnected(true);
                console.log("🔌 SignalR yeniden bağlandı");
              });
              
              // Mesaj dinleyicilerini ekle
              conn.on("ReceiveMessage", (message) => {
                console.log("📨 SignalR mesaj alındı:", message);
                // Mesajı state'e ekle
                if (message && message.fromName && message.text) {
                  const key = lc(message.fromName);
                  setMessages(prev => ({
                    ...prev,
                    [key]: [...(prev[key] || []), message]
                  }));
                }
              });
              
              conn.on("ReceiveDm", (message) => {
                console.log("📨 SignalR DM alındı:", message);
                // DM mesajını state'e ekle
                if (message && message.fromName && message.text) {
                  const key = lc(message.fromName);
                  setMessages(prev => ({
                    ...prev,
                    [key]: [...(prev[key] || []), message]
                  }));
                }
              });
              
              // Tüm olası event isimlerini dinle
              conn.on("chat.message", (message) => {
                console.log("📨 SignalR chat.message alındı:", message);
                if (message && message.text) {
                  const key = lc(message.fromName);
                  setMessages(prev => ({
                    ...prev,
                    [key]: [...(prev[key] || []), message]
                  }));
                }
              });
              
              conn.on("MessageReceived", (message) => {
                console.log("📨 SignalR MessageReceived alındı:", message);
                if (message && message.text) {
                  const key = lc(message.fromName);
                  setMessages(prev => ({
                    ...prev,
                    [key]: [...(prev[key] || []), message]
                  }));
                }
              });
              
              conn.on("DmReceived", (message) => {
                console.log("📨 SignalR DmReceived alındı:", message);
                if (message && message.text) {
                  const key = lc(message.fromName);
                  setMessages(prev => ({
                    ...prev,
                    [key]: [...(prev[key] || []), message]
                  }));
                }
              });
            }
          } catch (error) {
            console.error("❌ Component mount'ta SignalR bağlantı hatası:", error);
          }
        }
      } catch { setMe(null); }
    })();
    
    // Cleanup: component unmount'ta bağlantıyı kapat
    return () => {
      if (conn) {
        try {
          conn.off("ReceiveMessage");
          conn.off("ReceiveDm");
          conn.off("chat.message");
          conn.off("MessageReceived");
          conn.off("DmReceived");
          conn.off("close");
          conn.off("reconnecting");
          conn.off("reconnected");
        } catch (error) {
          console.warn("SignalR event listener cleanup hatası:", error);
        }
      }
    };
  }, []);

  // Aç/Kapat event'leri
  useEffect(()=>{
    const onOpen = async (e) => {
      const { username, userId } = e.detail || {};
      console.log("📱 MessageDrawer açılıyor:", { username, userId });
      
      setTargetUsername(username || "");
      let id = userId ?? null;
      
      console.log("🔍 Kullanıcı ID'si bulunuyor:", { username, userId, id });
      
      if (!id && username){
        try{
          console.log("🔍 Arkadaş listesi alınıyor...");
          const lst = await friendsApi.list();
          console.log("🔍 Arkadaş listesi:", lst);
          
          const match = lst.find(f => (f.username || f.userName || f.friendUsername)?.toLowerCase() === username.toLowerCase());
          console.log("🔍 Bulunan eşleşme:", match);
          
          id = match?.friendUserId ?? match?.id ?? match?.userId ?? match?.friendId ?? null;
          console.log("🔍 Bulunan kullanıcı ID:", { username, id, match });
        }catch(error){
          console.error("❌ Arkadaş listesi alınamadı:", error);
        }
      }
      
      console.log("🔍 Final değerler:", { username, id });
      setTargetId(id);
      setOpen(true);
      
      // State güncellemelerini bekle ve sonra loadHistory çağır
      // React 18'de state güncellemeleri batch'lenir, bu yüzden daha uzun bir gecikme gerekebilir
      setTimeout(() => {
        console.log("📚 loadHistory çağrılıyor:", { username, id, targetId: id, targetUsername: username });
        // State değerlerini doğrudan kullan
        if (username) {
          loadHistoryWithParams(id, username);
        } else {
          console.log("❌ loadHistory çağrılamadı - eksik parametreler:", { id, username });
        }
      }, 200);
    };
    const onClose = () => setOpen(false);

    window.addEventListener("message:open", onOpen);
    document.addEventListener("message:open", onOpen);
    window.addEventListener("message:close", onClose);
    document.addEventListener("message:close", onClose);

    return ()=>{
      window.removeEventListener("message:open", onOpen);
      document.removeEventListener("message:open", onOpen);
      window.removeEventListener("message:close", onClose);
      document.removeEventListener("message:close", onClose);
    };
  }, [loadHistory]);

  // SignalR bağlan (giriş varsa)
  useEffect(()=>{
    if (startedRef.current) return; // dev modda çift çalışmayı engelle
    startedRef.current = true;

    const handlers = [];
    let connRef = null;

    (async () => {
      if (!me?.id && !me?.username) {
        setSrConnected(false);
        return;
      }

      // Authentication token'ı SignalR'a ekle
      const token = sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
      if (token) {
        setSignalRToken(token);
        console.log("🔐 SignalR token set:", token.substring(0, 20) + "...");
      } else {
        console.warn("⚠️ Token bulunamadı! authToken key'i kontrol ediliyor...");
        console.log("🔍 SessionStorage authToken:", sessionStorage.getItem('authToken'));
        console.log("🔍 LocalStorage authToken:", localStorage.getItem('authToken'));
      }

      const conn = await startSignalR();
      if (!conn) {
        setSrConnected(false);
        console.warn("Sohbet servisine bağlanılamadı (hub yok veya erişilemiyor).");
        return;
      }

      connRef = conn;
      setSrConnected(true);

      const handleClose = () => { setSrConnected(false); };
      const handleReconnecting = () => {};
      const handleReconnected = () => { setSrConnected(true); };

      try { conn.onclose(handleClose); } catch {}
      try { conn.onreconnecting(handleReconnecting); } catch {}
      try { conn.onreconnected(handleReconnected); } catch {}

      const appendMsg = (chatKey,item)=>{
        const safeItem = sanitizeMsg(item, { fromName: targetUsername });
        if(!chatKey || !safeItem) return;
        setMessages(prev=>{
          const base = ensureDict(prev);
          const arr = ensureArray(base[chatKey]);
          return { ...base, [chatKey]: [...arr, safeItem] };
        });
        setTimeout(()=>messagesEndRef.current?.scrollIntoView({behavior:"smooth"}),0);
      };

      const addIncoming = (norm)=>{
        const meId = me?.id;
        const meNameLC = lc(me?.username);
        const fromLC = lc(norm.fromName);
        const toLC   = lc(norm.toName);
        const isMine = (norm.fromId!=null && meId!=null) ? (norm.fromId===meId) : (fromLC && meNameLC && fromLC===meNameLC);
        const chatKey = isMine ? (toLC || lc(targetUsername)) : (fromLC || lc(targetUsername));
        if(!chatKey) return;
        appendMsg(chatKey,{
          id: globalThis.crypto?.randomUUID?.() ?? Math.random(),
          fromId:norm.fromId, toId:norm.toId, fromName:norm.fromName,
          text:norm.text, ts:norm.ts, rawTs:norm.rawTs, isMine,
        });
      };

      // Backend'deki gerçek event isimlerini kullan
      const hChatMsg = (data) => { 
        try { 
          console.log("📨 Chat message received:", data);
          // Backend'den gelen veriyi normalize et
          const norm = {
            fromId: data.from,
            toId: data.to,
            fromName: data.fromUsername,
            toName: data.toUsername,
            text: data.text,
            ts: data.ts ? new Date(data.ts).getTime() : null,
            rawTs: data.ts
          };
          addIncoming(norm);
        } catch(e) { 
          console.error("ChatMessage parse hatası:", e); 
        } 
      };

      // Tüm olası event isimlerini dinle
      on("chat.message", hChatMsg);
      on("ReceiveMessage", hChatMsg);
      on("ReceiveDm", hChatMsg);
      on("MessageReceived", hChatMsg);
      on("DmReceived", hChatMsg);
      
      // Debug: Tüm gelen event'leri yakala
      const debugHandler = (methodName, ...args) => {
        console.log("🔍 SignalR Event yakalandı:", methodName, args);
      };
      
      // Hub'da tanımlı olan tüm method'ları dinle
      on("ReceiveMessage", debugHandler);
      on("ReceiveDm", debugHandler);
      on("MessageReceived", debugHandler);
      on("DmReceived", debugHandler);
      on("chat.message", debugHandler);
      on("dm.message", debugHandler);
      on("message", debugHandler); 
      handlers.push(["chat.message", hChatMsg]);

      // Typing event'ini de dinle
      const hTyping = (data) => {
        console.log("⌨️ Typing indicator:", data);
      };
      on("chat.typing", hTyping);
      handlers.push(["chat.typing", hTyping]);
    })();

    return ()=>{
      handlers.forEach(([evt,fn])=>off(evt,fn));
      try { connRef?.onclose?.(null); } catch {}
      try { connRef?.onreconnecting?.(null); } catch {}
      try { connRef?.onreconnected?.(null); } catch {}
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, me?.username, targetUsername]);

  // Gönder
  async function sendChat(){
    const text = chatInput.trim();
    if(!text || !targetUsername) return;
    
    console.log("📤 Mesaj gönderiliyor:", { text, targetUsername });
    
    setChatInput("");
    try{
      const connection = getConnection();
      if(!connection){
        console.error("❌ SignalR bağlantısı yok!");
        return;
      }
      
      if (connection.state !== "Connected") {
        console.error("❌ SignalR bağlantısı aktif değil:", connection.state);
        return;
      }
      
      console.log("📤 SendDm çağrılıyor:", targetUsername, text);
      
      // Backend'e daha detaylı bilgi gönder
      const messageData = {
        toUsername: targetUsername,
        toUserId: targetId,
        fromUsername: me?.username,
        fromUserId: me?.id,
        text: text,
        timestamp: new Date().toISOString()
      };
      
      console.log("📤 Gönderilen mesaj verisi:", messageData);
      
      // Farklı method isimlerini dene
      let result = null;
      try {
        // Önce backend'de hangi method'ların tanımlı olduğunu öğren
        console.log("🔍 Backend'de tanımlı method'lar kontrol ediliyor...");
        
        // SendDm method'unu dene
        result = await connection.invoke("SendDm", targetUsername, text);
        console.log("✅ SendDm başarılı, sonuç:", result);
        
      } catch (error) {
        console.log("⚠️ SendDm başarısız, SendMessage deneniyor...");
        
      }
      
      // Mesajı local olarak da ekle
      const newMsg = {
        id: globalThis.crypto?.randomUUID?.() ?? Math.random(),
        fromId: me?.id,
        toId: targetId,
        fromName: me?.username,
        text: text,
        ts: Date.now(),
        isMine: true,
      };
      
      console.log("📝 Local mesaj ekleniyor:", { newMsg, targetUsername, key: lc(targetUsername) });
      
      const key = lc(targetUsername);
      setMessages(prev => {
        const base = ensureDict(prev);
        const arr = ensureArray(base[key] || []);
        const updated = { ...base, [key]: [...arr, newMsg] };
        console.log("📝 Messages state güncellendi:", updated);
        return updated;
      });
      
      // Scroll to bottom
      setTimeout(() => messagesEndRef.current?.scrollIntoView({behavior:"smooth"}), 100);
      
    }catch(e){ 
      console.error("❌ [SR] SendDm hatası:", e); 
      // Hata durumunda input'u geri yükle
      setChatInput(text);
    }
  }

  // Debug test fonksiyonları
  const testSignalR = async () => {
    console.log("🧪 SignalR test başlatılıyor...");
    
    // Token kontrolü
    const token = sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
    console.log("🔐 Token mevcut mu:", !!token);
    if (token) {
      console.log("🔐 Token başlangıcı:", token.substring(0, 50) + "...");
    } else {
      console.warn("⚠️ Token bulunamadı! Tüm key'leri kontrol ediliyor...");
      console.log("🔍 SessionStorage authToken:", sessionStorage.getItem('authToken'));
      console.log("🔍 LocalStorage authToken:", localStorage.getItem('authToken'));
      console.log("🔍 SessionStorage __AUTH_TOKEN:", sessionStorage.getItem('__AUTH_TOKEN'));
      console.log("🔍 LocalStorage __AUTH_TOKEN:", localStorage.getItem('__AUTH_TOKEN'));
    }
    
    // Me kontrolü
    console.log("👤 Me bilgisi:", me);
    
    // SignalR bağlantı testi
    try {
      console.log("🔌 SignalR bağlantısı deneniyor...");
      
      // Token'ı SignalR'a set et
      if (token) {
        setSignalRToken(token);
        console.log("🔐 Token SignalR'a set edildi");
        
        // Kısa bir bekleme ekle (token'ın set edilmesi için)
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      const conn = await startSignalR();
      if (conn) {
        console.log("✅ SignalR bağlantısı başarılı:", conn.state);
        console.log("🔌 Hub URL:", conn.baseUrl);
        
        // Backend'de tanımlı method'ları test et
        console.log("🔍 Backend'de tanımlı method'lar test ediliyor...");
        
        // Hub'da tanımlı method'ları listele
        try {
          const hubMethods = Object.getOwnPropertyNames(conn);
          console.log("🔍 Hub'da tanımlı method'lar:", hubMethods);
        } catch (error) {
          console.log("⚠️ Hub method'ları listelenemedi:", error);
        }
        
        // Backend'de hangi method'ların çalıştığını test et
        const testMethods = [
          "GetHubInfo",
          "GetMethods", 
          "ListMethods",
          "GetConnectionInfo",
          "GetUserInfo"
        ];
        
        for (const method of testMethods) {
          try {
            const result = await conn.invoke(method);
            console.log(`✅ ${method} method'u çalışıyor:`, result);
          } catch (error) {
            console.log(`❌ ${method} method'u çalışmıyor:`, error.message);
          }
        }
        
        return conn;
      } else {
        console.log("❌ SignalR bağlantısı başarısız");
        return null;
      }
    } catch (error) {
      console.error("💥 SignalR bağlantı hatası:", error);
      return null;
    }
  };

  const testSendMessage = async () => {
    if (!targetUsername) {
      console.log("❌ Hedef kullanıcı seçilmemiş");
      return;
    }
    
    console.log("🧪 Mesaj gönderme testi başlatılıyor...");
    const conn = await testSignalR();
    
    if (!conn) {
      console.log("❌ SignalR bağlantısı yok, test edilemiyor");
      return;
    }
    
    try {
      console.log("📤 SendDm çağrılıyor:", targetUsername, "Test mesajı");
      
      // Farklı method isimlerini dene
      let result = null;
      try {
        result = await conn.invoke("SendDm", targetUsername, "Test mesajı - " + new Date().toLocaleTimeString());
        console.log("✅ SendDm başarılı, sonuç:", result);
        
        // Mesajı karşı tarafa iletmek için backend'e bildir
        try {
          console.log("🔍 Test mesajı karşı tarafa iletme method'u aranıyor...");
          
          // Method 1: BroadcastMessage
          try {
            await conn.invoke("BroadcastMessage", {
              toUsername: targetUsername,
              fromUsername: me?.username,
              text: "Test mesajı - " + new Date().toLocaleTimeString()
            });
            console.log("✅ BroadcastMessage çağrıldı");
            return;
          } catch (error) {
            console.log("⚠️ BroadcastMessage başarısız:", error.message);
          }
          
          // Method 2: SendToUser
          try {
            await conn.invoke("SendToUser", targetUsername, {
              type: "newMessage",
              from: me?.username,
              text: "Test mesajı - " + new Date().toLocaleTimeString()
            });
            console.log("✅ SendToUser çağrıldı");
            return;
          } catch (error) {
            console.log("⚠️ SendToUser başarısız:", error.message);
          }
          
          // Method 3: NotifyUser
          try {
            await conn.invoke("NotifyUser", targetUsername, {
              type: "newMessage",
              from: me?.username,
              text: "Test mesajı - " + new Date().toLocaleTimeString()
            });
            console.log("✅ NotifyUser çağrıldı");
            return;
          } catch (error) {
            console.log("⚠️ NotifyUser başarısız:", error.message);
          }
          
          console.log("⚠️ Hiçbir test mesaj iletme method'u çalışmadı");
          
        } catch (error) {
          console.error("❌ Test mesaj iletme hatası:", error);
        }
        
      } catch (error) {
        console.log("⚠️ SendDm başarısız, SendMessage deneniyor...");
        try {
          result = await conn.invoke("SendMessage", {
            toUsername: targetUsername,
            text: "Test mesajı - " + new Date().toLocaleTimeString()
          });
          console.log("✅ SendMessage başarılı, sonuç:", result);
        } catch (error2) {
          console.log("⚠️ SendMessage da başarısız, ChatMessage deneniyor...");
          try {
            result = await conn.invoke("ChatMessage", {
              toUsername: targetUsername,
              text: "Test mesajı - " + new Date().toLocaleTimeString()
            });
            console.log("✅ ChatMessage başarılı, sonuç:", result);
          } catch (error3) {
            console.error("❌ Tüm method'lar başarısız:", { error, error2, error3 });
            throw error3;
          }
        }
      }
    } catch (error) {
      console.error("💥 Tüm mesaj gönderme method'ları başarısız:", error);
    }
  };

  // Debug butonları (sadece development'ta)
  const debugButtons = process.env.NODE_ENV === 'development' && (
    <div className="p-2 border-b border-white/10 bg-yellow-500/10">
      <div className="text-xs text-yellow-400 mb-2">🔧 Debug Butonları</div>
      <div className="flex gap-2">
        <button onClick={testSignalR} className="text-xs px-2 py-1 bg-blue-500/20 rounded">
          Test SignalR
        </button>
        <button onClick={testSendMessage} className="text-xs px-2 py-1 bg-green-500/20 rounded">
          Test Mesaj
        </button>
      </div>
    </div>
  );

  // UI
  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-[9998] bg-black/40 transition-opacity ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onMouseDown={(e)=>{ if(e.target===e.currentTarget) setOpen(false); }}
      />
      {/* Drawer */}
      <aside className={`fixed right-0 top-0 bottom-0 z-[9999] w-[92vw] max-w-[460px] transform transition-transform duration-300 ${open ? "translate-x-0" : "translate-x-full"}`}>
        <div className="h-full flex flex-col bg-[#0b0f19] border-l border-white/10">
                     {/* Debug Butonları */}
           {debugButtons}
           
           {/* Header */}
           <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold">
                {(targetUsername?.[0] || "?").toUpperCase()}
              </div>
              <div>
                <div className="font-semibold">{targetUsername || "Kullanıcı seç"}</div>
                <div className="text-xs opacity-60">
                  {srConnected ? <span className="text-green-400">● Canlı</span> : <span className="text-yellow-400">● Bağlantı…</span>}
                </div>
              </div>
            </div>
            <button className="btn ghost !py-1 !px-3" onClick={closeMessageDrawer}>Kapat</button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {!targetUsername ? (
              <div className="h-full grid place-items-center text-center opacity-70">
                <div>
                  <div className="text-lg font-semibold mb-1">Mesaj göndermek için bir arkadaş seç</div>
                  <div className="text-sm">Arkadaşlar listesinde "Mesaj" butonuna tıkla.</div>
                </div>
              </div>
            ) : isLoadingHistory ? (
              <div className="h-full grid place-items-center text-center opacity-70">
                <div>
                  <div className="text-lg font-semibold mb-1">Mesajlar yükleniyor...</div>
                  <div className="text-sm">Lütfen bekleyin</div>
                </div>
              </div>
            ) : list.length === 0 ? (
              <div className="h-full grid place-items-center text-center opacity-70">
                <div>
                  <div className="text-lg font-semibold mb-1">Henüz mesaj yok</div>
                  <div className="text-sm">İlk mesajı sen gönder!</div>
                </div>
              </div>
            ) : (
              list.map((m, idx) => {
                const isMine = !!m?.isMine;
                const cls = isMine ? "ml-auto bg-emerald-500/20 border border-emerald-500/30" : "bg-white/10 border border-white/10";
                return (
                  <div key={m?.id ?? idx} className={`max-w-[82%] rounded-xl px-3 py-2 text-sm ${cls}`}>
                    {!isMine && <div className="text-[10px] opacity-70 mb-0.5">{m?.fromName ?? targetUsername}</div>}
                    <div className="opacity-90 break-words">{m?.text ?? ""}</div>
                    <div className="text-[10px] opacity-60 mt-1">{displayTime(m?.ts, m?.rawTs)}</div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer */}
          <form onSubmit={(e)=>{ e.preventDefault(); sendChat(); }} className="p-3 border-t border-white/10 flex gap-2">
            <input
              disabled={!targetUsername}
              value={chatInput}
              onChange={(e)=>setChatInput(e.target.value)}
              placeholder={targetUsername ? "Mesaj yaz..." : "Önce arkadaş seç"}
              className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none disabled:opacity-50"
            />
            <button disabled={!targetUsername} className="btn cta !py-2 !px-4">Gönder</button>
          </form>
        </div>
      </aside>
    </>
  );
}
