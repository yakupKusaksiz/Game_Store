// src/pages/Friends.jsx — LS'siz, 4 sekmeli, MessageDrawer + SignalR entegre
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, friendsApi, getMe } from "../api/client.js";
import { openMessageDrawer } from "../components/MessageDrawer.jsx";
import { on, off } from "../lib/signalr"; // Receive/Sent olaylarını dinlemek için

// Güvenli "null birleştirici"
const n = (x, ...alts) => { for (const a of [x, ...alts]) if (a != null) return a; };

// Sunucudan gelen friend/request objelerindeki username alanını yakala
const pickUsername = (obj) => (
  obj?.friendUsername ?? obj?.username ?? obj?.userName ??
  // TO tarafı
  obj?.toUsername ?? obj?.toUserName ?? obj?.to ??
  obj?.recipientUserName ?? obj?.targetUserName ?? obj?.targetUsername ??
  obj?.destinationUserName ??
  // FROM tarafı
  obj?.fromUsername ?? obj?.fromUserName ?? obj?.from ??
  obj?.requesterUserName ?? obj?.senderUserName ?? obj?.sourceUserName ??
  // iç içe gelenler
  obj?.friend?.userName ?? obj?.user?.userName ?? ""
);

const pickId = (obj, idx) =>
  obj?.friendUserId ?? obj?.id ?? obj?.userId ?? obj?.friendId ?? obj?.friend?.id ?? obj?.user?.id ?? idx ?? null;

// Mesaj DTO → tek tipe çevir (UI güvenli)
function mapMessageDto(dto) {
  const ts =
    typeof dto?.ts === "number"
      ? dto.ts
      : Date.parse(dto?.createdAt ?? dto?.timestamp ?? dto?.sentAt ?? "") || Date.now();

  const from =
    dto?.fromUsername ?? dto?.senderUsername ?? dto?.from ?? dto?.sender?.username ?? "";

  const to =
    dto?.toUsername ?? dto?.receiverUsername ?? dto?.to ?? dto?.receiver?.username ?? "";

  const text = dto?.text ?? dto?.message ?? dto?.content ?? "";

  return {
    id: dto?.id ?? (globalThis.crypto?.randomUUID?.() || String(ts) + ":" + Math.random().toString(36).slice(2)),
    text,
    ts,
    from,
    to,
  };
}

export default function Friends() {
  // sekme ve durumlar
  const [tab, setTab] = useState("friends"); // friends | requests | pending | add
  const [friends, setFriends] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [outgoingRequests, setOutgoingRequests] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  // Me (oturumdaki kullanıcı) ve kişi-bazlı mesajlar
  const [me, setMe] = useState(null); // { id, username, ... } beklenir
  const [msgByUser, setMsgByUser] = useState({}); // { [username]: Message[] }

  // Mesaj ekleme (yalnızca bellek)
  function appendMessage(username, msg) {
    if (!username || !msg) return;
    setMsgByUser(prev => {
      const next = { ...prev, [username]: [ ...(prev[username] ?? []), msg ] };
      // Drawer canlı güncelleme için event (MessageDrawer dinliyorsa)
      window.dispatchEvent(new CustomEvent("dm:updated", { detail: { username, message: msg } }));
      return next;
    });
  }

  // Liste yenileyiciler (tamamen API)
  async function refreshFriends() {
    const fr = await friendsApi.list();
    const friendsVm = fr.map((f, i) => ({
      id: pickId(f, i),
      username: pickUsername(f),
      addedAt: n(f.since, f.addedAt, f.createdAt, new Date().toISOString()),
    }));
    setFriends(friendsVm);
  }

  async function refreshIncoming() {
    const inc = await friendsApi.incoming();
    const incomingVm = inc.map((r, i) => ({
      id: r.id ?? r.requestId ?? r.guid ?? i,
      from: pickUsername({
        ...r,
        friendUsername:
          r.from ?? r.fromUsername ?? r.fromUserName ??
          r.requesterUserName ?? r.senderUserName ?? r.sourceUserName
      }),
      timestamp: n(r.createdAt, r.date, r.requestedAt, new Date().toISOString()),
    }));
    setIncomingRequests(incomingVm);
  }

  async function refreshPending() {
    const pen = await friendsApi.pending();
    const pendingVm = pen.map((r, i) => ({
      id: r.id ?? r.requestId ?? r.guid ?? i,
      to: pickUsername({
        ...r,
        friendUsername:
          r.to ?? r.toUsername ?? r.toUserName ??
          r.recipientUserName ?? r.targetUserName ?? r.targetUsername ?? r.destinationUserName
      }),
      timestamp: n(r.createdAt, r.date, r.requestedAt, new Date().toISOString()),
    }));
    setPendingRequests(pendingVm);
  }

  async function refreshOutgoing() {
    const out = await friendsApi.outgoing();
    const outgoingVm = out.map((r, i) => ({
      id: r.id ?? r.requestId ?? r.guid ?? i,
      to: pickUsername({
        ...r,
        friendUsername:
          r.to ?? r.toUsername ?? r.toUserName ??
          r.recipientUserName ?? r.targetUserName ?? r.targetUsername ?? r.destinationUserName
      }),
      timestamp: n(r.createdAt, r.date, r.requestedAt, new Date().toISOString()),
    }));
    setOutgoingRequests(outgoingVm);
  }

  // İlk yükleme: me + listeler
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const meData = await getMe().catch(() => null);
        if (meData) setMe(meData);
        await Promise.all([refreshFriends(), refreshIncoming(), refreshPending(), refreshOutgoing()]);
      } catch (e) {
        console.error("Friends init error:", e);
        setErr("Arkadaş verileri yüklenemedi.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // SignalR: gelen/giden DM'leri dinle
  useEffect(() => {
    const handler = (dto) => {
      // me henüz bilinmiyorsa bekle
      if (!me?.username) return;
      const m = mapMessageDto(dto);
      const my = String(me.username || "").toLowerCase();
      const from = String(m.from || "").toLowerCase();
      const to   = String(m.to   || "").toLowerCase();

      // karşı tarafın kullanıcı adı
      const peer = from === my ? m.to : m.from;
      if (peer) appendMessage(peer, m);
    };

    on("ReceiveDirectMessage", handler);
    on("DirectMessageSent", handler);

    return () => {
      off("ReceiveDirectMessage", handler);
      off("DirectMessageSent", handler);
    };
  }, [me?.username]); // me değişirse handler güncellensin

  // Aksiyonlar (tamamen API, optimistic isteğe bağlı)
  const sendFriendRequest = async (username) => {
    const user = (username || "").trim();
    if (!user) { setErr("Kullanıcı adı gerekli"); return; }
    if (me?.username && me.username.toLowerCase() === user.toLowerCase()) { setErr("Kendinize istek gönderemezsiniz"); return; }
    if (friends.some(f => (f.username || "").toLowerCase() === user.toLowerCase())) { setErr("Zaten arkadaşsınız"); return; }
    if (pendingRequests.some(r => (r.to || "").toLowerCase() === user.toLowerCase())) { setErr("Bu kullanıcıya zaten istek gönderdiniz"); return; }

    setLoading(true); setErr("");
    try {
      await friendsApi.sendRequest(user);
      await refreshPending();
      setOk("Arkadaş isteği gönderildi"); setTimeout(() => setOk(""), 2500);
      setTab("pending");
    } catch (e) {
      console.error("sendFriendRequest", e?.response || e);
      setErr(e?.response?.status === 409 ? "Bekleyen bir isteğiniz var" : (e?.message || "İstek gönderilemedi"));
    } finally { setLoading(false); }
  };

  const acceptFriendRequest = async (req) => {
    try {
      await friendsApi.accept(req.id);
      await Promise.all([refreshFriends(), refreshIncoming(), refreshPending()]);
    } catch (e) {
      console.error(e);
    }
  };

  const rejectFriendRequest = async (req) => {
    try {
      // client.js içindeki isimlendirmene göre: reject/decline
      await (friendsApi.reject ? friendsApi.reject(req.id) : friendsApi.decline(req.id));
      await Promise.all([refreshIncoming(), refreshPending()]);
    } catch (e) {
      console.error(e);
    }
  };

  const removeFriend = async (friend) => {
    if (!confirm(`${friend.username} arkadaşınızı kaldırmak istiyor musunuz?`)) return;
    try {
      // backend "remove by username" değil de id istiyorsa değiştir.
      await (friendsApi.remove ? friendsApi.remove(friend.username) : api.delete(`/friends/${encodeURIComponent(friend.username)}`));
      await refreshFriends();
    } catch (e) {
      console.error(e);
    }
  };

  const cancelPending = async (req) => {
    try {
      // Backend iptal endpoint'in varsa onu çağır:
      // await api.post(`/friends/requests/${req.id}/cancel`);
    } catch {}
    // Ardından sunucudan günceli çek
    await refreshPending();
  };

  // Mesajlaşma penceresini aç
  const openChat = (friend) => {
    const myName = me?.username || "";
    const peer = friend.username;

    openMessageDrawer({
      username: peer,
      me: myName,                       // Drawer içinde from===me ile isMine hesaplanabilir
      initial: msgByUser[peer] ?? [],   // şu ana kadarki bellek içi mesajlar
      onSent: (dtoOrText) => {
        const dto = typeof dtoOrText === "string"
          ? { text: dtoOrText, from: myName, to: peer, ts: Date.now() }
          : dtoOrText;
        const m = mapMessageDto(dto);
        appendMessage(peer, m);
      },
      onReceive: (dto) => {
        const m = mapMessageDto(dto);
        const other = (String(m.from || "").toLowerCase() === String(myName).toLowerCase()) ? m.to : m.from;
        if (other) appendMessage(other, m);
      },
    });
  };

  const filteredFriends = friends.filter(f => (f.username || "").toLowerCase().includes(searchQuery.toLowerCase()));

  if (loading && !friends.length && !incomingRequests.length && !pendingRequests.length) {
    return (
      <div className="wrap py-10">
        <div className="opacity-80">Yükleniyor…</div>
      </div>
    );
  }

  return (
    <div className="wrap py-10 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-wide">Arkadaşlar</h1>
          <p className="opacity-80 mt-1">Arkadaşlarınızı yönetin</p>
        </div>
        <Link to="/game" className="btn ghost">← Mağazaya Dön</Link>
      </div>

      {ok && <div className="bg-green-500/20 border border-green-500/30 rounded-xl p-4 text-green-300">{ok}</div>}
      {err && <div className="bg-red-500/20 border border-red-500/30 rounded-xl p-4 text-red-300">{err}</div>}

      {/* SEKME ÇUBUĞU */}
      <div className="flex gap-6 border-b border-white/10 text-sm">
        {[
          { k: "friends",  t: `Arkadaşlar (${friends.length})` },
          { k: "requests", t: `Gelen istekler (${incomingRequests.length})` },
          { k: "pending",  t: `Gönderilen istekler (${outgoingRequests.length})` },
          { k: "add",      t: `Arkadaş Ekle` },
        ].map(i => (
          <button
            key={i.k}
            onClick={() => setTab(i.k)}
            className={`px-3 py-2 rounded-t-lg ${tab===i.k ? "bg-white/20 text-white" : "text-white/70 hover:text-white"}`}
          >
            {i.t}
          </button>
        ))}
      </div>

      {/* İÇERİKLER */}
      {tab === "friends" && (
        <div className="space-y-4">
          <div className="flex gap-4">
            <input
              type="text"
              placeholder="Arkadaş ara…"
              value={searchQuery}
              onChange={(e)=>setSearchQuery(e.target.value)}
              className="flex-1 rounded-lg bg-white/10 border border-white/20 px-4 py-2 outline-none focus:ring-2 focus:ring-cyan-300"
            />
          </div>

          {filteredFriends.length === 0 ? (
            <div className="text-center py-12 opacity-60">{searchQuery ? "Arama sonucu bulunamadı" : "Henüz arkadaşınız yok"}</div>
          ) : (
            <div className="grid gap-3">
              {filteredFriends.map((friend, idx) => (
                <div
                  key={(friend.id ?? friend.username ?? idx)}
                  className="flex items-center justify-between p-4 rounded-xl border border-white/10 bg-white/5"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 grid place-items-center text-white font-bold">
                      {(friend.username?.[0] || "?").toUpperCase()}
                    </div>
                    <div>
                      <div className="font-semibold">{friend.username || "Kullanıcı"}</div>
                      <div className="text-[11px] opacity-70">
                        {new Date(friend.addedAt).toLocaleDateString("tr-TR")} tarihinde eklendi
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => openChat(friend)}
                      className="btn solid !py-1 !px-3"
                    >
                      Mesaj
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFriend(friend)}
                      className="btn ghost text-red-400 hover:text-red-300 !py-1 !px-3"
                    >
                      Kaldır
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "requests" && (
        <div className="space-y-3">
          {incomingRequests.length === 0 ? (
            <div className="text-center py-12 opacity-60">Gelen arkadaş isteği yok</div>
          ) : (
            incomingRequests.map(req => (
              <div key={req.id} className="flex items-center justify-between p-4 rounded-xl border border-white/10 bg-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 grid place-items-center text-white font-bold">
                    {(req.from?.[0] || "?").toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold">{req.from || "Kullanıcı"}</div>
                    <div className="text-[11px] opacity-70">{new Date(req.timestamp).toLocaleDateString("tr-TR")} gönderdi</div>
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => acceptFriendRequest(req)} className="btn cta !py-1 !px-3">Kabul</button>
                  <button type="button" onClick={() => rejectFriendRequest(req)} className="btn ghost text-red-400 hover:text-red-300 !py-1 !px-3">Reddet</button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "pending" && (
        <div className="space-y-3">
          {outgoingRequests.length === 0 ? (
            <div className="text-center py-12 opacity-60">Gönderilen arkadaş isteği yok</div>
          ) : (
            outgoingRequests.map(req => (
              <div key={req.id} className="flex items-center justify-between p-4 rounded-xl border border-white/10 bg-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-yellow-400 to-orange-500 grid place-items-center text-white font-bold">
                    {(req.to?.[0] || "?").toUpperCase()}
                  </div>
                  <div>
                    <div className="font-semibold">{req.to || "Kullanıcı"}</div>
                    <div className="text-[11px] opacity-60">{new Date(req.timestamp).toLocaleDateString("tr-TR")} gönderildi</div>
                  </div>
                </div>
                <button type="button" onClick={() => cancelPending(req)} className="btn ghost text-red-400 hover:text-red-300 !py-1 !px-3">İptal</button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "add" && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 max-w-md">
          <div className="font-semibold mb-3">Kullanıcı adıyla ekle</div>
          <form
            onSubmit={(e) => { e.preventDefault(); const u = new FormData(e.currentTarget).get("u"); sendFriendRequest(String(u || "")); }}
            className="flex gap-2"
          >
            <input name="u" className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none" placeholder="kullanıcı adı" />
            <button disabled={loading} className="btn cta !px-4">Gönder</button>
          </form>
          <div className="text-xs opacity-70 mt-3">Kendi kullanıcı adınızı ekleyemezsiniz.</div>
        </div>
      )}
    </div>
  );
}
