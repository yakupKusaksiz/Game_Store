// src/pages/SignalRTest.jsx
import React, { useEffect, useState } from "react";
import { startSignalR, on, off, getConnection, setSignalRToken, stopSignalR } from "../lib/signalr";

export default function SignalRTest() {
  const [status, setStatus] = useState("disconnected");
  const [logs, setLogs] = useState([]);
  const [message, setMessage] = useState("");
  const [targetUser, setTargetUser] = useState("");

  const addLog = (message, type = "info") => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, { timestamp, message, type }]);
  };

  useEffect(() => {
    // Token'ı al ve SignalR'a set et
    const token = sessionStorage.getItem('authToken') || localStorage.getItem('authToken');
    if (token) {
      setSignalRToken(token);
      addLog(`Token set: ${token.substring(0, 20)}...`, "success");
    } else {
      addLog("No token found!", "error");
    }

    // SignalR event listener'ları
    const handleMessage = (data) => {
      addLog(`Message received: ${JSON.stringify(data)}`, "success");
    };

    const handleTyping = (data) => {
      addLog(`Typing: ${JSON.stringify(data)}`, "info");
    };

    on("chat.message", handleMessage);
    on("chat.typing", handleTyping);

    return () => {
      off("chat.message", handleMessage);
      off("chat.typing", handleTyping);
    };
  }, []);

  const connect = async () => {
    try {
      addLog("Connecting to SignalR...", "info");
      setStatus("connecting");
      
      const connection = await startSignalR();
      
      if (connection) {
        setStatus("connected");
        addLog("Successfully connected to SignalR!", "success");
        addLog(`Connection ID: ${connection.connectionId}`, "info");
        addLog(`State: ${connection.state}`, "info");
      } else {
        setStatus("failed");
        addLog("Failed to connect to SignalR", "error");
      }
    } catch (error) {
      setStatus("failed");
      addLog(`Connection error: ${error.message}`, "error");
    }
  };

  const disconnect = async () => {
    try {
      await stopSignalR();
      setStatus("disconnected");
      addLog("Disconnected from SignalR", "info");
    } catch (error) {
      addLog(`Disconnect error: ${error.message}`, "error");
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !targetUser.trim()) {
      addLog("Please enter both message and target user", "error");
      return;
    }

    try {
      const connection = getConnection();
      if (!connection) {
        addLog("No SignalR connection", "error");
        return;
      }

      addLog(`Sending message to ${targetUser}: ${message}`, "info");
      const result = await connection.invoke("SendDm", targetUser, message);
      addLog(`Message sent successfully! ID: ${result}`, "success");
      
      setMessage("");
    } catch (error) {
      addLog(`Send error: ${error.message}`, "error");
    }
  };

  const clearLogs = () => {
    setLogs([]);
  };

  const testConnection = async () => {
    try {
      addLog("Testing connection to backend...", "info");
      
      // Backend'e basit bir HTTP isteği yap
      const response = await fetch('http://10.11.20.174:5155/api/users/me', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${sessionStorage.getItem('authToken') || localStorage.getItem('authToken')}`,
          'Content-Type': 'application/json'
        }
      });
      
      if (response.ok) {
        addLog("✅ Backend HTTP connection successful", "success");
      } else {
        addLog(`❌ Backend HTTP connection failed: ${response.status}`, "error");
      }
    } catch (error) {
      addLog(`❌ Backend HTTP connection error: ${error.message}`, "error");
    }
  };

  return (
    <div className="wrap py-10 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-wide">SignalR Test</h1>
        <div className="flex items-center gap-4">
          <div className={`px-3 py-1 rounded-full text-sm font-medium ${
            status === "connected" ? "bg-green-500/20 text-green-400" :
            status === "connecting" ? "bg-yellow-500/20 text-yellow-400" :
            status === "failed" ? "bg-red-500/20 text-red-400" :
            "bg-gray-500/20 text-gray-400"
          }`}>
            {status === "connected" ? "● Connected" :
             status === "connecting" ? "● Connecting..." :
             status === "failed" ? "● Failed" :
             "● Disconnected"}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Connection Controls */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h3 className="text-lg font-semibold mb-4">Connection Controls</h3>
            <div className="space-y-4">
              <button
                onClick={connect}
                disabled={status === "connected" || status === "connecting"}
                className="btn primary w-full"
              >
                Connect
              </button>
              <button
                onClick={disconnect}
                disabled={status !== "connected"}
                className="btn ghost w-full"
              >
                Disconnect
              </button>
              <button
                onClick={testConnection}
                className="btn ghost w-full"
              >
                Test HTTP Connection
              </button>
            </div>
          </div>

          {/* Message Sending */}
          <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h3 className="text-lg font-semibold mb-4">Send Message</h3>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Target Username"
                value={targetUser}
                onChange={(e) => setTargetUser(e.target.value)}
                className="input w-full"
              />
              <textarea
                placeholder="Message content"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="input w-full h-24 resize-none"
              />
              <button
                onClick={sendMessage}
                disabled={status !== "connected" || !message.trim() || !targetUser.trim()}
                className="btn primary w-full"
              >
                Send Message
              </button>
            </div>
          </div>
        </div>

        {/* Logs */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold">Connection Logs</h3>
            <button onClick={clearLogs} className="btn ghost text-sm">
              Clear
            </button>
          </div>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {logs.map((log, index) => (
              <div
                key={index}
                className={`text-sm p-2 rounded ${
                  log.type === "error" ? "bg-red-500/20 text-red-400" :
                  log.type === "success" ? "bg-green-500/20 text-green-400" :
                  log.type === "info" ? "bg-blue-500/20 text-blue-400" :
                  "bg-gray-500/20 text-gray-400"
                }`}
              >
                <span className="text-xs opacity-60">{log.timestamp}</span>
                <span className="ml-2">{log.message}</span>
              </div>
            ))}
            {logs.length === 0 && (
              <div className="text-center text-gray-500 py-8">
                No logs yet
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
