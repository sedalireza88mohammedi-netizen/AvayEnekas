/**
 * دانلود فوری فاکتور به‌صورت PDF واقعی (بدون دیالوگ چاپ مرورگر)
 *
 * از کتابخانه‌های محلی وندور‌شده (html2canvas + jsPDF) استفاده می‌کند و
 * به‌صورت تنبل (lazy) بارگذاری می‌شود تا سرعت اولیهٔ سایت کم نشود.
 */

const PLACEHOLDER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="88" height="88" viewBox="0 0 88 88"><rect width="88" height="88" rx="14" fill="#f3f4f6"/><text x="44" y="54" font-size="34" text-anchor="middle" fill="#9ca3af">♪</text></svg>'
  );

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("read-failed"));
    reader.readAsDataURL(blob);
  });
}

async function imageToDataUrl(src) {
  const res = await fetch(src, { mode: "cors", credentials: "omit" });
  if (!res.ok) throw new Error("fetch-failed");
  return blobToDataUrl(await res.blob());
}

/** تصاویر را به dataURL تبدیل می‌کند تا در PDF بدون خطای CORS/taint رندر شوند. */
async function inlineImages(root) {
  const imgs = Array.from(root.querySelectorAll("img"));
  const restores = [];
  await Promise.all(
    imgs.map(async (img) => {
      const original = img.currentSrc || img.src;
      if (!original || original.startsWith("data:")) return;
      const restore = () => {
        if (img.getAttribute("src") !== original) img.setAttribute("src", original);
      };
      restores.push(restore);
      try {
        const dataUrl = await imageToDataUrl(original);
        img.setAttribute("src", dataUrl);
        await new Promise((resolve) => {
          if (img.complete && img.naturalWidth > 0) return resolve();
          const done = () => resolve();
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
          setTimeout(done, 4000);
        });
      } catch {
        img.setAttribute("src", PLACEHOLDER);
      }
    })
  );
  return () => restores.forEach((fn) => fn());
}

function canvasToJpeg(canvas, quality = 0.94) {
  return canvas.toDataURL("image/jpeg", quality);
}

/** ساخت PDF چندصفحه‌ای A4 از یک بوم بلند. */
async function buildPdfFromCanvas(canvas, filename) {
  const jspdfMod = await import("../../vendor/jspdf.umd.min.js");
  const jsPDF = jspdfMod.default?.jsPDF || jspdfMod.default?.default?.jsPDF;
  if (!jsPDF) throw new Error("jspdf-unavailable");

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  const pageW = 210;
  const pageH = 297;
  const imgW = pageW;
  const mmPerPx = imgW / canvas.width;
  const fullH = canvas.height * mmPerPx;

  if (fullH <= pageH + 1) {
    pdf.addImage(canvasToJpeg(canvas), "JPEG", 0, 0, imgW, fullH, undefined, "FAST");
  } else {
    const pagePx = Math.floor(pageH / mmPerPx);
    let offset = 0;
    let first = true;
    while (offset < canvas.height) {
      const sliceH = Math.min(pagePx, canvas.height - offset);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = sliceH;
      const ctx = slice.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, offset, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      if (!first) pdf.addPage();
      pdf.addImage(
        canvasToJpeg(slice),
        "JPEG",
        0,
        0,
        imgW,
        sliceH * mmPerPx,
        undefined,
        "FAST"
      );
      first = false;
      offset += sliceH;
    }
  }

  pdf.save(filename);
}

/**
 * رندر گرفتن از فاکتور و دانلود فوری PDF.
 * @param {HTMLElement} element ریشهٔ .invoice-document
 * @param {string} filename نام فایل خروجی
 */
export async function downloadInvoicePdf(element, filename = "invoice.pdf") {
  if (!element) throw new Error("invoice-element-missing");
  const html2canvasMod = await import("../../vendor/html2canvas.min.js");
  const html2canvas = html2canvasMod.default?.default || html2canvasMod.default;
  if (typeof html2canvas !== "function") throw new Error("html2canvas-unavailable");

  // اطمینان از بارگذاری فونت‌ها و تصاویر
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
  } catch {
    /* مهم نیست */
  }

  const restore = await inlineImages(element);
  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      allowTaint: false,
      logging: false,
      windowWidth: 1100,
      imageTimeout: 8000,
      onclone: (doc) => {
        const node = doc.querySelector(".invoice-document");
        if (node) {
          node.style.width = "860px";
          node.style.maxWidth = "none";
          node.style.margin = "0";
          node.style.boxShadow = "none";
          node.style.borderRadius = "0";
        }
        const style = doc.createElement("style");
        style.textContent =
          ".invoice-document .inv-hero{backdrop-filter:none!important} .invoice-document *{animation:none!important;transition:none!important}";
        doc.head.appendChild(style);
      },
    });
    await buildPdfFromCanvas(canvas, filename);
  } finally {
    restore();
  }
}

/** چاپ مرورگر به‌عنوان جایگزین در صورت خطای PDF */
export function printInvoiceDocument() {
  document.body.classList.add("printing-invoice-doc");
  const cleanup = () => {
    document.body.classList.remove("printing-invoice-doc");
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
  setTimeout(cleanup, 2000);
}
