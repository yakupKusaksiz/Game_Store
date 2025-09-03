// src/components/ProfilePanel.jsx
import React, { useState } from "react";

export default function ProfilePanel({
  currentUser,
  friendsCount = 0,
  messagesCount = 0,
  incomingCount = 0,
  onAddFriend,           // (username) => void | Promise<void>
  adding = false,        // butonu disable etmek için
}) {
  const [username, setUsername] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !onAddFriend) return;
    await onAddFriend(username.trim());
    setUsername("");
  };

  return (
    <aside className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 flex items-center justify-center text-white font-bold text-xl">
            {(currentUser?.username?.[0] || "?").toUpperCase()}
          </div>
          <div>
            <div className="text-lg font-semibold">
              {currentUser?.displayName || currentUser?.username || "Kullanıcı"}
            </div>
            <div className="text-xs opacity-70">@{currentUser?.username || "username"}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mt-5 text-center">
          <div className="rounded-xl border border-white/10 p-3">
            <div className="text-2xl font-bold">{friendsCount}</div>
            <div className="text-xs opacity-70">Arkadaş</div>
          </div>
          <div className="rounded-xl border border-white/10 p-3">
            <div className="text-2xl font-bold">{messagesCount}</div>
            <div className="text-xs opacity-70">Mesaj</div>
          </div>
          <div className="rounded-xl border border-white/10 p-3">
            <div className="text-2xl font-bold">{incomingCount}</div>
            <div className="text-xs opacity-70">İstek</div>
          </div>
        </div>

        <div className="mt-5 text-sm opacity-80">
          Hesap açılış: {currentUser?.createdAt ? new Date(currentUser.createdAt).toLocaleDateString("tr-TR") : "—"}
        </div>
      </div>

      {/* Hızlı Arkadaş Ekle */}
      <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <div className="font-semibold mb-3">Hızlı Arkadaş Ekle</div>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            className="flex-1 rounded-lg bg-white/10 border border-white/20 px-3 py-2 outline-none"
            placeholder="kullanıcı adı"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <button disabled={adding} className="btn cta !px-4">Gönder</button>
        </form>
        <div className="text-xs opacity-70 mt-3">Kendi kullanıcı adınızı ekleyemezsiniz.</div>
      </div>
    </aside>
  );
}
