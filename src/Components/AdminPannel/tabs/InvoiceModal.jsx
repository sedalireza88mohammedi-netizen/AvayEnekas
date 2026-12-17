import { useRef, useState } from "react";
import { Download, Printer, X } from "lucide-react";
import InvoiceDocument from "../../Invoice/InvoiceDocument";
import useInvoiceSignature from "../../Invoice/useInvoiceSignature";
import { downloadInvoicePdf, printInvoiceDocument } from "../../Invoice/invoicePdf";

export default function InvoiceModal({ order, settings, invoiceConfig, onClose }) {
  const docRef = useRef(null);
  const signature = useInvoiceSignature(order);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");

  if (!order) return null;

  const handleDownload = async () => {
    setPdfBusy(true);
    setPdfError("");
    try {
      await downloadInvoicePdf(docRef.current, `invoice-${order.id || "order"}.pdf`);
    } catch {
      setPdfError("دانلود مستقیم PDF ممکن نشد؛ پنجرهٔ چاپ باز شد.");
      printInvoiceDocument();
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal--invoice" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header no-print">
          <h3>فاکتور سفارش {order.id}</h3>
          <button type="button" onClick={onClose} className="icon-btn" aria-label="بستن پنجره">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="invoice-print">
            <div ref={docRef}>
              <InvoiceDocument
                order={order}
                settings={settings}
                invoiceConfig={invoiceConfig}
                signature={signature}
              />
            </div>
          </div>

          {pdfError ? <p className="form-error">{pdfError}</p> : null}

          <div className="modal-actions no-print invoice-modal-actions">
            <button type="button" className="btn btn-primary" onClick={handleDownload} disabled={pdfBusy}>
              <Download size={16} /> {pdfBusy ? "در حال ساخت PDF..." : "دانلود PDF"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => printInvoiceDocument()}>
              <Printer size={16} /> چاپ فاکتور
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              بستن
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
