"use client";
import { useEffect, useState } from "react";
import {
  formatDateTimeWib,
  money,
  receiptCode,
  type BusinessSettings,
  type Sale,
} from "../types";
import ConfirmDialog from "./ConfirmDialog";
import { PrinterIcon } from "./Icons";

export default function ReceiptModal({
  sale,
  settings,
  onClose,
  onRefund,
}: {
  sale: Sale | null;
  settings: BusinessSettings;
  onClose: () => void;
  onRefund?: (saleId: number) => Promise<boolean>;
}) {
  const [confirmRefund, setConfirmRefund] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfirmRefund(false);
    setBusy(false);
  }, [sale?.id]);

  useEffect(() => {
    if (!sale || confirmRefund) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sale, confirmRefund, onClose]);

  if (!sale) return null;

  return (
    <>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Struk ${receiptCode(sale.id)}`}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <section className="panel receipt">
          <div className="no-print-top">
            <span
              className={`badge ${sale.status === "paid" ? "success" : "danger"}`}
            >
              {sale.status === "paid" ? "LUNAS" : "REFUND"}
            </span>
            <button type="button" className="ghost small" onClick={onClose}>
              Tutup ×
            </button>
          </div>

          <div className="receipt-header">
            <h2>{settings.name}</h2>
            <small>{settings.type}</small>
            {settings.address && <small>{settings.address}</small>}
            {settings.phone && <small>Telp/WA: {settings.phone}</small>}
          </div>

          <div className="receipt-meta">
            <div className="receipt-row">
              <span className="muted">No. Struk</span>
              <b className="mono">{receiptCode(sale.id)}</b>
            </div>
            <div className="receipt-row">
              <span className="muted">Waktu (WIB)</span>
              <span>{formatDateTimeWib(sale.created_at)}</span>
            </div>
            <div className="receipt-row">
              <span className="muted">Pembayaran</span>
              <span>{sale.method}</span>
            </div>
            {sale.note && (
              <div className="receipt-row">
                <span className="muted">Catatan</span>
                <span>{sale.note}</span>
              </div>
            )}
            {sale.status === "refunded" && sale.refunded_at && (
              <div className="receipt-row">
                <span className="muted">Direfund pada</span>
                <span>{formatDateTimeWib(sale.refunded_at)}</span>
              </div>
            )}
          </div>

          <div className="receipt-items">
            {sale.items.map((i, idx) => (
              <div className="receipt-row" key={idx}>
                <div>
                  <div>{i.name}</div>
                  <small>
                    {i.quantity} × {money(i.price)}
                  </small>
                </div>
                <b className="num">{money(i.price * i.quantity)}</b>
              </div>
            ))}
          </div>

          <div className="receipt-row">
            <span className="muted">Subtotal</span>
            <span className="num">{money(sale.subtotal)}</span>
          </div>
          {sale.discount > 0 && (
            <div className="receipt-row">
              <span className="muted">Diskon</span>
              <span className="num">−{money(sale.discount)}</span>
            </div>
          )}
          {sale.tax > 0 && (
            <div className="receipt-row">
              <span className="muted">Pajak / PPN</span>
              <span className="num">{money(sale.tax)}</span>
            </div>
          )}

          <div className="total">
            <span>Total</span>
            <b className="num">{money(sale.total)}</b>
          </div>

          <div className="receipt-row" style={{ marginTop: 8 }}>
            <span className="muted">Diterima ({sale.method})</span>
            <span className="num">{money(sale.received)}</span>
          </div>
          <div className="receipt-row">
            <span className="muted">Kembalian</span>
            <span className="num">{money(sale.change_amount)}</span>
          </div>

          <div className="receipt-footer">
            {settings.receipt_note || "Terima kasih telah berbelanja!"}
          </div>

          <div className="no-print">
            <button
              type="button"
              className="primary"
              onClick={() => window.print()}
            >
              <PrinterIcon size={16} />
              Cetak struk
            </button>
            {onRefund && sale.status === "paid" && (
              <button
                type="button"
                className="danger"
                onClick={() => setConfirmRefund(true)}
              >
                Refund transaksi
              </button>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirmRefund}
        title={`Refund ${receiptCode(sale.id)}?`}
        message="Seluruh transaksi ini akan ditandai refund dan stok barang yang dilacak akan dikembalikan otomatis."
        confirmLabel="Ya, refund transaksi"
        danger
        busy={busy}
        onCancel={() => setConfirmRefund(false)}
        onConfirm={async () => {
          if (!onRefund) return;
          setBusy(true);
          try {
            const ok = await onRefund(sale.id);
            if (ok) {
              setConfirmRefund(false);
              onClose();
            }
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}
