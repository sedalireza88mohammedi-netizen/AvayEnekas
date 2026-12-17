import { useEffect, useState } from "react";
import { invoiceSignature } from "../../invoiceSecurity";

/** محاسبهٔ کد اصالت سفارش؛ با تغییر اطلاعات سفارش دوباره محاسبه می‌شود. */
export default function useInvoiceSignature(order) {
  const [signature, setSignature] = useState("");

  useEffect(() => {
    let alive = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSignature("");
    if (!order || !order.id) return () => { alive = false; };

    invoiceSignature(order)
      .then((value) => {
        if (alive) setSignature(value);
      })
      .catch(() => {
        if (alive) setSignature("");
      });

    return () => { alive = false; };
  }, [order]);

  return signature;
}
