import type { Product } from "./domain/sale.ts";
import type { PlanId, UserRole } from "./domain/plans.ts";

export type { Product, PlanId, UserRole };

export type AuthUser = {
  id: number;
  username: string;
  displayName: string;
  role: UserRole;
  businessId: number | null;
  businessName: string | null;
  businessType: string | null;
  plan: PlanId;
  planSelected: boolean;
  planExpiresAt: string | null;
  ocrQuota: number;
  ocrUsed: number;
  isActive: boolean;
};

export type Sale = {
  id: number;
  outlet_id?: number | null;
  cashier_name?: string;
  created_at: string;
  business_day: string;
  subtotal: number;
  total: number;
  costs: number;
  profit: number;
  discount: number;
  received: number;
  change_amount: number;
  status: string;
  method: string;
  items: { name: string; quantity: number; price: number; cost?: number }[];
};

export type StockMovement = {
  id: number;
  product_id: number;
  product_name?: string;
  quantity: number;
  reason: string;
  source: string;
  created_at: string;
};

export type PurchaseItem = {
  id: number;
  purchase_id: number;
  product_id: number;
  raw_name: string;
  quantity: number;
  unit: string;
  conversion_factor: number;
  stock_added: number;
  unit_cost: number;
  line_total: number;
};

export type PurchaseInvoice = {
  id: number;
  supplier_name: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  source: string;
  notes: string;
  receipt_image_path?: string;
  created_by: string;
  created_at: string;
  items: PurchaseItem[];
};

export type Outlet = {
  id: number;
  business_id: number;
  name: string;
  address: string;
  is_default: number;
  created_at: string;
};

export type StaffMember = {
  id: number;
  username: string;
  display_name: string;
  role: UserRole;
  is_active: number;
  created_at: string;
  last_login_at: string | null;
};

export type SubscriptionRequest = {
  id: number;
  business_id: number;
  business_name?: string;
  current_plan?: PlanId;
  user_id: number;
  username?: string;
  display_name?: string;
  requested_plan: "pro" | "business";
  amount: number;
  saweria_sender: string;
  saweria_reference: string;
  note: string;
  status: "pending" | "approved" | "rejected";
  admin_note: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
};

export type SupportTicket = {
  id: number;
  business_id: number;
  business_name?: string;
  current_plan?: PlanId;
  user_id: number;
  username?: string;
  display_name?: string;
  subject: string;
  message: string;
  status: "open" | "in_progress" | "resolved";
  admin_reply: string;
  created_at: string;
  updated_at: string;
};

export type PlatformConfigDTO = {
  saweria_pro_url: string;
  saweria_business_url: string;
  pro_price: number;
  business_price: number;
  pro_ocr_quota: number;
  business_ocr_quota: number;
  payment_instructions: string;
  support_whatsapp: string;
  updated_at: string;
};

export type State = {
  products: (Product & { unit?: string })[];
  sales: Sale[];
  expenses: {
    id: number;
    label: string;
    category?: string;
    amount: number;
    business_day: string;
    created_at?: string;
  }[];
  stockMovements: StockMovement[];
  purchases: PurchaseInvoice[];
  outlets: Outlet[];
  staff: StaffMember[];
  subscriptionRequests: SubscriptionRequest[];
  supportTickets: SupportTicket[];
  settings: {
    businessId: number;
    name: string;
    type: string;
    plan: PlanId;
    rawPlan: string;
    planSelected: boolean;
    planExpiresAt: string | null;
    ocrQuota: number;
    ocrUsed: number;
    isActive: boolean;
    notes: string;
  };
  platform?: PlatformConfigDTO;
  businessDay: string;
  mode?: string;
};

export type AdminDashboardData = {
  summary: {
    totalBusinesses: number;
    basicBusinesses: number;
    proBusinesses: number;
    businessTierCount: number;
    pendingRequests: number;
    openTickets: number;
    totalGmv: number;
    totalOcrUsed: number;
  };
  businesses: {
    id: number;
    name: string;
    type: string;
    plan: PlanId;
    plan_selected: number;
    plan_expires_at: string | null;
    ocr_quota: number;
    ocr_used: number;
    is_active: number;
    notes: string;
    created_at: string;
    owner_username: string | null;
    owner_name: string | null;
    owner_id: number | null;
    product_count: number;
    sale_count: number;
    total_revenue: number;
    purchase_count: number;
    pending_upgrades: number;
    open_tickets: number;
  }[];
  requests: SubscriptionRequest[];
  tickets: SupportTicket[];
  auditLogs: {
    id: number;
    actor_username: string;
    business_name: string | null;
    action: string;
    detail: string;
    created_at: string;
  }[];
  platformConfig: PlatformConfigDTO;
  system: {
    geminiConfigured: boolean;
    geminiKeyHint: string;
    geminiModel: string;
    chatConfigured?: boolean;
    chatKeyHint?: string;
    webhookConfigured: boolean;
    databaseMode: string;
  };
};

export const money = (n: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Math.round(n || 0));

export const shortDate = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};
