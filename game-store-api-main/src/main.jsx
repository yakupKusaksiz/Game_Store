// src/main.jsx
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";

import { Toaster } from "react-hot-toast";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
      <Toaster
  position="top-right"
  toastOptions={{
    style: { 
      background: "#0b0f19",
      color: "#fff",
      border: "1px solid #3b82f6",
      fontSize: "15x",        // Yazıyı büyüt
      padding: "12px 16px",    // İç boşluğu artır
      borderRadius: "20px"     // Köşeleri yumuşat
    },
    duration: 3000,
  }}
  containerStyle={{ 
    zIndex: 99999,
    marginTop: "5px"  // Üstten boşluk ekle         
  }}
/>
    </BrowserRouter>
  </React.StrictMode>
);
