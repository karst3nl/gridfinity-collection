import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    const swUrl = new URL("./sw.js", document.baseURI).href;
    const scopeUrl = new URL("./", document.baseURI).href;
    navigator.serviceWorker
      .register(swUrl, { scope: scopeUrl })
      .catch((error: unknown) => {
        console.warn("Service worker registration failed:", error);
      });
  });
}
