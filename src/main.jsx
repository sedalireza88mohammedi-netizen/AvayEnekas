import { StrictMode } from 'react'
import {BrowserRouter} from "react-router-dom"
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { StoreProvider } from './cartStore.jsx'

// اگر مرورگر کاربر نسخه‌ی قدیمی صفحه را کش کرده باشد، فایل‌های بخش‌های تنبل (chunk)
// پیدا نمی‌شوند و صفحه سفید می‌ماند. در این حالت یک بار صفحه را تازه می‌کنیم.
window.addEventListener("vite:preloadError", () => {
  try {
    if (sessionStorage.getItem("avay_preload_retry") === "1") return;
    sessionStorage.setItem("avay_preload_retry", "1");
  } catch {
    /* دسترسی به sessionStorage ممکن نیست */
  }
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <StoreProvider>
        <App />
      </StoreProvider>
    </BrowserRouter>
  </StrictMode>,
)
