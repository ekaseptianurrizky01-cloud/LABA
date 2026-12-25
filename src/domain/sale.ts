export type Product = {
  id: number;
  sku: string;
  name: string;
  category: string;
  unit?: string;
  price: number;
  cost: number;
  stock: number;
  track_stock: number;
};
export type CartLine = { productId: number; quantity: number };
export function integer(
  value: unknown,
  label: string,
  min = 0,
  max = 1_000_000_000,
) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  )
    throw Error(label + " tidak valid");
  return value;
}
export function text(value: unknown, label: string, max = 100) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw Error(label + " wajib diisi (maks " + max + " karakter)");
  return value.trim();
}
export function calculateSale(
  products: Product[],
  raw: unknown,
  discount: unknown,
  received: unknown,
  method: unknown,
) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 100)
    throw Error("Keranjang harus berisi 1–100 baris");
  const grouped = new Map<number, number>();
  for (const line of raw) {
    const id = integer(line?.productId, "Produk", 1);
    const qty = integer(line?.quantity, "Jumlah", 1, 999);
    grouped.set(id, (grouped.get(id) || 0) + qty);
  }
  const items = [...grouped]
    .sort((a, b) => a[0] - b[0])
    .map(([id, quantity]) => {
      integer(quantity, "Jumlah total", 1, 999);
      const p = products.find((p) => p.id === id);
      if (!p) throw Error("Produk tidak ditemukan");
      if (p.track_stock && p.stock < quantity)
        throw Error("Stok " + p.name + " tidak cukup");
      return {
        productId: id,
        name: p.name,
        quantity,
        price: p.price,
        cost: p.cost,
        tracked: p.track_stock,
      };
    });
  const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
  const costs = items.reduce((n, i) => n + i.cost * i.quantity, 0);
  integer(subtotal, "Subtotal");
  integer(costs, "Modal");
  const off = integer(discount, "Diskon", 0, subtotal);
  if (!["Tunai", "Transfer", "QRIS manual"].includes(String(method)))
    throw Error("Metode pembayaran tidak valid");
  const total = subtotal - off;
  const paid =
    method === "Tunai" ? integer(received, "Uang diterima", total) : total;
  return {
    items,
    subtotal,
    discount: off,
    total,
    costs,
    profit: total - costs,
    received: paid,
    change: paid - total,
    method: String(method),
  };
}
