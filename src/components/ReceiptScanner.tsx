"use client";

import { useRef, useState } from "react";
import type { ReceiptDraft, ReceiptItemDraft } from "../domain/receipt";
import { money, type Product } from "../types";
import { IconAlert, IconCheck, IconScan, IconTrash, IconUpload } from "./Icons";

export default function ReceiptScanner({
  products,
  defaultCategory,
  ocrUsed,
  ocrQuota,
  onCommitted,
}: {
  products: Product[];
  defaultCategory: string;
  ocrUsed: number;
  ocrQuota: number;
  onCommitted: (message: string) => Promise<void>;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [imageHash, setImageHash] = useState("");
  const [receiptImagePath, setReceiptImagePath] = useState("");
  const [duplicate, setDuplicate] = useState<{
    id: number;
    supplier_name: string;
    invoice_date: string;
  } | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [recordExpense, setRecordExpense] = useState(false);
  const [modelUsed, setModelUsed] = useState("");
  const [draft, setDraft] = useState<ReceiptDraft | null>(null);
  const [usedLocal, setUsedLocal] = useState(ocrUsed);

  async function runScan(file?: File, useSample = false) {
    setError("");
    setWarning("");
    setDuplicate(null);
    setAllowDuplicate(false);
    setScanning(true);
    try {
      let res: Response;
      if (useSample) {
        setPreviewUrl("/images/sample-receipt.jpg");
        res = await fetch("/api/ocr/receipt", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ useSample: true }),
        });
      } else if (file) {
        setPreviewUrl(URL.createObjectURL(file));
        const fd = new FormData();
        fd.append("receipt", file);
        res = await fetch("/api/ocr/receipt", { method: "POST", body: fd });
      } else {
        return;
      }
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Gagal membaca foto nota");
      setDraft(data.draft);
      setImageHash(data.imageHash || "");
      setReceiptImagePath(data.receiptImagePath || "");
      setDuplicate(data.duplicate || null);
      setWarning(data.warning || "");
      setModelUsed(data.modelUsed || "");
      if (typeof data.ocrUsed === "number") setUsedLocal(data.ocrUsed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses foto nota",
      );
    } finally {
      setScanning(false);
    }
  }

  function updateHeader(
    patch: Partial<
      Pick<
        ReceiptDraft,
        | "supplierName"
        | "invoiceNumber"
        | "invoiceDate"
        | "discount"
        | "tax"
        | "notes"
      >
    >,
  ) {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      return {
        ...next,
        total: Math.max(
          0,
          next.subtotal - Math.max(0, next.discount) + Math.max(0, next.tax),
        ),
      };
    });
  }

  function updateItem(index: number, patch: Partial<ReceiptItemDraft>) {
    setDraft((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, ...patch };
        if (patch.quantity !== undefined || patch.unitCost !== undefined) {
          next.lineTotal =
            Math.max(0, next.quantity) * Math.max(0, next.unitCost);
        }
        return next;
      });
      const subtotal = items
        .filter((i) => i.include)
        .reduce((sum, i) => sum + i.lineTotal, 0);
      return {
        ...prev,
        items,
        subtotal,
        total: Math.max(0, subtotal - prev.discount + prev.tax),
      };
    });
  }

  function addManualRow(preserveErrorClear = true) {
    if (preserveErrorClear) setError("");
    setDraft((prev) => {
      const base: ReceiptDraft = prev ?? {
        supplierName: "Supplier Manual",
        invoiceNumber: "",
        invoiceDate: new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Jakarta",
        }).format(new Date()),
        subtotal: 0,
        discount: 0,
        tax: 0,
        total: 0,
        notes: "",
        source: "manual",
        items: [],
      };
      const idx = base.items.length + 1;
      return {
        ...base,
        items: [
          ...base.items,
          {
            name: "",
            quantity: 1,
            unit: "pcs",
            conversionFactor: 1,
            unitCost: 0,
            lineTotal: 0,
            include: true,
            mode: "create",
            matchedProductId: null,
            suggestedSku: `NB-${String(Date.now()).slice(-4)}${idx}`,
            suggestedCategory: defaultCategory || "Retail",
            suggestedSellPrice: 0,
            updateCost: true,
          },
        ],
      };
    });
  }

  async function commitPurchase() {
    if (!draft) return;
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "purchase_commit",
          supplierName: draft.supplierName,
          invoiceNumber: draft.invoiceNumber,
          invoiceDate: draft.invoiceDate,
          discount: draft.discount,
          tax: draft.tax,
          notes: draft.notes,
          source: draft.source,
          imageHash,
          receiptImagePath,
          allowDuplicate,
          recordExpense,
          items: draft.items,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Gagal menyimpan pembelian");
      const info = data.result;
      setDraft(null);
      setPreviewUrl("");
      setImageHash("");
      setReceiptImagePath("");
      setDuplicate(null);
      setWarning("");
      await onCommitted(
        `Pembelian #${info.purchaseId} tersimpan! ${info.createdProducts} produk baru dibuat dan ${info.updatedProducts} stok produk diperbarui otomatis.`,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menyimpan nota ke stok",
      );
    } finally {
      setSaving(false);
    }
  }

  const includedItems = draft?.items.filter((i) => i.include) ?? [];
  const totalUnitsAdded = includedItems.reduce(
    (sum, i) => sum + Math.max(1, i.quantity) * Math.max(1, i.conversionFactor),
    0,
  );
  const quotaPct =
    ocrQuota > 0 ? Math.min(100, (usedLocal / ocrQuota) * 100) : 0;

  return (
    <>
      <section className="panel">
        <div className="section-head" style={{ flexWrap: "wrap" }}>
          <div>
            <h2>Scan Foto Nota Otomatis (AI)</h2>
            <p className="muted" style={{ margin: 0 }}>
              Foto atau unggah nota belanja supplier. AI membaca barang, jumlah,
              satuan, dan harga beli, lalu siap Anda koreksi sebelum langsung
              masuk ke stok.
            </p>
          </div>
          <div style={{ minWidth: 210 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 12,
              }}
            >
              <span className="muted">Kuota nota AI</span>
              <b className="tabular">
                {usedLocal} / {ocrQuota > 0 ? ocrQuota : "0 (Belum ada kuota)"}
              </b>
            </div>
            <div className="quota-bar">
              <div
                className="quota-fill"
                style={{
                  width: `${quotaPct}%`,
                  background: quotaPct > 85 ? "var(--amber)" : "var(--green)",
                }}
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="notification error" role="alert">
            <div style={{ flex: 1 }}>
              <div>{error}</div>
              {!draft && (
                <div className="row-actions" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="sm primary"
                    onClick={() => addManualRow(true)}
                  >
                    {previewUrl
                      ? "Ketik Manual Sambil Lihat Foto Ini →"
                      : "+ Input Draft Manual"}
                  </button>
                  <button
                    type="button"
                    className="sm"
                    onClick={() => runScan(undefined, true)}
                  >
                    <IconScan size={13} /> Coba dengan Nota Contoh
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="sm ghost"
              onClick={() => setError("")}
            >
              ×
            </button>
          </div>
        )}
        {warning && (
          <div className="notification warn" role="status">
            <span>{warning}</span>
          </div>
        )}
        {duplicate && (
          <div className="notification warn" role="alert">
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <IconAlert size={16} />
              <b>Peringatan Nota Ganda:</b> Foto ini sudah pernah disimpan pada
              Pembelian #{duplicate.id} ({duplicate.supplier_name} ·{" "}
              {duplicate.invoice_date}).
            </span>
          </div>
        )}

        {!draft ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) runScan(file);
                e.target.value = "";
              }}
            />
            <div
              className={`dropzone ${dragging ? "dragging" : ""}`}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const file = e.dataTransfer.files?.[0];
                if (file) runScan(file);
              }}
            >
              {scanning ? (
                <>
                  <div className="spinner" />
                  <b>AI sedang membaca foto nota Anda…</b>
                  <span className="muted">
                    Mengekstrak nama barang, jumlah, satuan, dan harga beli
                    satuan.
                  </span>
                </>
              ) : (
                <>
                  <IconUpload size={26} style={{ color: "var(--brand)" }} />
                  <b style={{ fontSize: 15 }}>
                    Klik untuk ambil foto nota atau tarik gambar ke sini
                  </b>
                  <span className="muted">
                    Mendukung JPG, PNG, WebP (maks. 6 MB) · Pastikan tulisan
                    nota terlihat jelas
                  </span>
                </>
              )}
            </div>
            <div
              className="row-actions"
              style={{ marginTop: 14, justifyContent: "space-between" }}
            >
              <div className="row-actions">
                <button
                  type="button"
                  id="btn-scan-sample"
                  disabled={scanning}
                  onClick={() => runScan(undefined, true)}
                >
                  <IconScan size={15} /> Coba dengan Nota Contoh
                </button>
                <button
                  type="button"
                  className="ghost"
                  disabled={scanning}
                  onClick={() => addManualRow(true)}
                >
                  + Input Draft Nota Manual
                </button>
              </div>
              <small>
                API Key AI berjalan aman di server (tidak pernah tampil di
                browser).
              </small>
            </div>
          </>
        ) : (
          <div className="ocr-split" style={{ marginTop: 14 }}>
            <div>
              {previewUrl && (
                <div className="receipt-preview-box">
                  <img src={previewUrl} alt="Pratinjau foto nota supplier" />
                </div>
              )}
              <div className="row-actions" style={{ marginTop: 10 }}>
                <button
                  type="button"
                  className="sm full-btn"
                  onClick={() => {
                    setDraft(null);
                    setPreviewUrl("");
                    setWarning("");
                    setDuplicate(null);
                  }}
                >
                  Scan Nota Lain
                </button>
              </div>
              <div style={{ marginTop: 12 }}>
                <span
                  className={`badge ${
                    draft.source === "gemini"
                      ? "badge-pro"
                      : draft.source === "sample-local"
                        ? "badge-warn"
                        : ""
                  }`}
                >
                  {draft.source === "gemini"
                    ? `Gemini AI${modelUsed ? ` · ${modelUsed}` : ""}`
                    : draft.source === "sample-local"
                      ? "Simulasi contoh lokal"
                      : "Draft manual"}
                </span>
              </div>
            </div>

            <div>
              <div className="form-grid">
                <label>
                  Nama supplier
                  <input
                    value={draft.supplierName}
                    onChange={(e) =>
                      updateHeader({ supplierName: e.target.value })
                    }
                  />
                </label>
                <label>
                  Nomor nota / faktur
                  <input
                    value={draft.invoiceNumber}
                    placeholder="mis. 04223/TRX"
                    onChange={(e) =>
                      updateHeader({ invoiceNumber: e.target.value })
                    }
                  />
                </label>
                <label>
                  Tanggal nota
                  <input
                    type="date"
                    value={draft.invoiceDate}
                    onChange={(e) =>
                      updateHeader({ invoiceDate: e.target.value })
                    }
                  />
                </label>
                <label>
                  Diskon nota (Rp)
                  <input
                    type="number"
                    min={0}
                    value={draft.discount}
                    onChange={(e) =>
                      updateHeader({
                        discount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </label>
                <label>
                  Pajak / Ongkir nota (Rp)
                  <input
                    type="number"
                    min={0}
                    value={draft.tax}
                    onChange={(e) =>
                      updateHeader({
                        tax: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </label>
                <label>
                  Catatan nota (opsional)
                  <input
                    value={draft.notes}
                    placeholder="mis. Bayar tempo 7 hari"
                    onChange={(e) => updateHeader({ notes: e.target.value })}
                  />
                </label>
              </div>

              <div className="table-wrap">
                <table className="ocr-table">
                  <thead>
                    <tr>
                      <th>✓</th>
                      <th>Barang di nota</th>
                      <th>Qty</th>
                      <th>Satuan</th>
                      <th>× Isi</th>
                      <th>Masuk stok</th>
                      <th>Harga beli</th>
                      <th>Tujuan katalog</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {draft.items.map((item, idx) => {
                      const factor = Math.max(1, item.conversionFactor);
                      const added = Math.max(1, item.quantity) * factor;
                      const hppPerStockUnit = Math.round(
                        item.unitCost / factor,
                      );
                      return (
                        <tr
                          key={idx}
                          style={!item.include ? { opacity: 0.45 } : undefined}
                        >
                          <td>
                            <input
                              type="checkbox"
                              checked={item.include}
                              style={{ width: 16, height: 16 }}
                              onChange={(e) =>
                                updateItem(idx, { include: e.target.checked })
                              }
                            />
                          </td>
                          <td style={{ minWidth: 165 }}>
                            <input
                              value={item.name}
                              placeholder="Nama barang"
                              onChange={(e) =>
                                updateItem(idx, { name: e.target.value })
                              }
                            />
                            {item.mode === "create" && (
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "1fr 1fr",
                                  gap: 4,
                                  marginTop: 4,
                                }}
                              >
                                <input
                                  value={item.suggestedSku}
                                  placeholder="SKU"
                                  title="SKU produk baru"
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      suggestedSku: e.target.value,
                                    })
                                  }
                                />
                                <input
                                  type="number"
                                  min={0}
                                  value={item.suggestedSellPrice}
                                  placeholder="Harga jual"
                                  title="Harga jual di kasir (Rp)"
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      suggestedSellPrice:
                                        Number(e.target.value) || 0,
                                    })
                                  }
                                />
                              </div>
                            )}
                          </td>
                          <td style={{ width: 72 }}>
                            <input
                              type="number"
                              min={1}
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(idx, {
                                  quantity: Math.max(
                                    1,
                                    Number(e.target.value) || 1,
                                  ),
                                })
                              }
                            />
                          </td>
                          <td style={{ width: 78 }}>
                            <input
                              value={item.unit}
                              onChange={(e) =>
                                updateItem(idx, { unit: e.target.value })
                              }
                            />
                          </td>
                          <td style={{ width: 94 }}>
                            <input
                              type="number"
                              min={1}
                              title="Contoh: 1 dus = 12 pcs → isi 12"
                              value={item.conversionFactor}
                              onChange={(e) =>
                                updateItem(idx, {
                                  conversionFactor: Math.max(
                                    1,
                                    Number(e.target.value) || 1,
                                  ),
                                })
                              }
                            />
                            <div className="preset-chips">
                              {[12, 20, 24].map((p) => (
                                <button
                                  key={p}
                                  type="button"
                                  className="preset-chip"
                                  title={`Set konversi ×${p}`}
                                  onClick={() =>
                                    updateItem(idx, { conversionFactor: p })
                                  }
                                >
                                  ×{p}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-pro tabular">
                              +{added}
                            </span>
                          </td>
                          <td style={{ minWidth: 118 }}>
                            <input
                              type="number"
                              min={0}
                              value={item.unitCost}
                              onChange={(e) =>
                                updateItem(idx, {
                                  unitCost: Math.max(
                                    0,
                                    Number(e.target.value) || 0,
                                  ),
                                })
                              }
                            />
                            <small className="tabular">
                              Sub: {money(item.lineTotal)}
                              {factor > 1
                                ? ` · ${money(hppPerStockUnit)}/pcs`
                                : ""}
                            </small>
                          </td>
                          <td style={{ minWidth: 170 }}>
                            <select
                              value={
                                item.mode === "match" && item.matchedProductId
                                  ? String(item.matchedProductId)
                                  : "create"
                              }
                              onChange={(e) => {
                                if (e.target.value === "create") {
                                  updateItem(idx, {
                                    mode: "create",
                                    matchedProductId: null,
                                  });
                                } else {
                                  const pid = Number(e.target.value);
                                  const p = products.find((x) => x.id === pid);
                                  updateItem(idx, {
                                    mode: "match",
                                    matchedProductId: pid,
                                    suggestedSellPrice:
                                      p?.price ?? item.suggestedSellPrice,
                                  });
                                }
                              }}
                            >
                              <option value="create">+ Buat produk baru</option>
                              {products
                                .filter((p) => p.track_stock)
                                .map((p) => (
                                  <option key={p.id} value={String(p.id)}>
                                    Stok: {p.name} ({p.stock})
                                  </option>
                                ))}
                            </select>
                            {item.mode === "match" && (
                              <label
                                className="check"
                                style={{ margin: "4px 0 0", fontSize: 11 }}
                              >
                                <input
                                  type="checkbox"
                                  checked={item.updateCost}
                                  style={{ width: 13, height: 13 }}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      updateCost: e.target.checked,
                                    })
                                  }
                                />
                                Update modal
                              </label>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="sm ghost"
                              title="Hapus baris"
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        items: prev.items.filter(
                                          (_, i) => i !== idx,
                                        ),
                                      }
                                    : prev,
                                )
                              }
                            >
                              <IconTrash size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div
                className="row-actions"
                style={{ justifyContent: "space-between", marginTop: 12 }}
              >
                <button
                  type="button"
                  className="sm"
                  onClick={() => addManualRow(false)}
                >
                  + Tambah Baris
                </button>
                <div style={{ textAlign: "right" }}>
                  <span className="muted">Total pembelian (terpilih): </span>
                  <b className="tabular" style={{ fontSize: 18 }}>
                    {money(draft.total)}
                  </b>
                  <small>Total penambahan: +{totalUnitsAdded} unit stok</small>
                </div>
              </div>

              <div style={{ marginTop: 14, display: "grid", gap: 6 }}>
                {duplicate && (
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={allowDuplicate}
                      onChange={(e) => setAllowDuplicate(e.target.checked)}
                    />
                    <span>
                      Saya yakin ini bukan nota ganda, tetap simpan pembelian
                    </span>
                  </label>
                )}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={recordExpense}
                    onChange={(e) => setRecordExpense(e.target.checked)}
                  />
                  <span>
                    Catat juga total nota ini sebagai pengeluaran kas hari ini
                    (opsional; secara default stok dipisah dari biaya
                    operasional)
                  </span>
                </label>
              </div>

              <div className="row-actions" style={{ marginTop: 12 }}>
                <button
                  type="button"
                  id="btn-commit-receipt"
                  className="success"
                  disabled={
                    saving ||
                    includedItems.length === 0 ||
                    (Boolean(duplicate) && !allowDuplicate)
                  }
                  onClick={commitPurchase}
                >
                  <IconCheck size={16} />
                  {saving
                    ? "Menyimpan ke stok…"
                    : `Simpan Pembelian & Tambah Stok (+${totalUnitsAdded} unit)`}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
