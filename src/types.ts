import type { Product } from "./domain/sale.ts";
export type { Product };

export type SaleItem = {
  sale_id?: number;
  product_id: number;
  name: string;
  quantity: number;
  price: number;
  cost: number;
  tracked?: number;
};

export type Sale = {
  id: number;
  created_at: string;
  business_day: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  costs: number;
  profit: number;
  received: number;
  change_amount: number;
  status: string;
  method: string;
  note: string;
  refunded_at: string | null;
  items: SaleItem[];
};

export type Expense = {
  id: number;
  label: string;
  amount: number;
  business_day: string;
  category: string;
  created_at: string;
};

export type StockMovement = {
  id: number;
  product_id: number | null;
  product_name: string;
  product_sku: string;
  product_unit?: string;
  quantity: number;
  reason: string;
  created_at: string;
};

export type BusinessSettings = {
  name: string;
  type: string;
  low_stock_threshold: number;
  tax_percent: number;
  address: string;
  phone: string;
  receipt_note: string;
};

export type State = {
  products: Product[];
  sales: Sale[];
  expenses: Expense[];
  stockMovements: StockMovement[];
  settings: BusinessSettings;
  businessDay: string;
  mode: "local-learning" | "postgres-single-business";
};

export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);

export const receiptCode = (id: number) =>
  `LABA-${String(id).padStart(5, "0")}`;

export const formatDateTimeWib = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));

export const formatDayLabel = (businessDay: string) => {
  const [y, m, d] = businessDay.split("-").map(Number);
  if (!y || !m || !d) return businessDay;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
};
