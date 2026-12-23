export type UserRole = "user" | "customer" | "expert" | "support" | "manager" | "staff" | "admin" | "super_admin";

export type User = {
  id: string;
  firebase_uid?: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  permissions?: string[];
  disabled?: boolean;
  email_verified?: boolean;
  referral_code?: string;
  wallet_balance?: number;
  created_at?: string;
};

export type AuthResponse = {
  token: string;
  user: User;
};

export type UploadedDocument = {
  id?: string;
  name: string;
  required_for: string;
  object_key?: string;
  uri?: string;
  type?: "image" | "file";
  size?: number;
  mime?: string;
};

export type Service = {
  id: string;
  slug: string;
  category: string;
  name: string;
  short_desc?: string;
  description: string;
  price: number;
  original_price: number;
  timeline: string;
  inclusions: string[];
  documents_required: string[];
  faqs: { q: string; a: string }[];
  featured?: boolean;
  popular?: boolean;
  icon?: string;
  image_url?: string;
};

export type OrderTimelineItem = {
  stage: string;
  at: string;
  note?: string;
};

export type Order = {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone?: string;
  service_id: string;
  service_slug: string;
  service_name: string;
  amount: number;
  base_amount?: number;
  credits_used: number;
  status: string;
  payment_status: "paid" | "pending" | "failed" | "refunded" | string;
  razorpay_order_id?: string | null;
  razorpay_payment_id?: string | null;
  documents: UploadedDocument[];
  notes?: string;
  timeline: OrderTimelineItem[];
  assigned_expert_name?: string;
  assigned_expert_role?: string;
};

export type PaymentOrder = {
  razorpay_order_id: string;
  razorpay_key_id: string;
  amount: number;
  currency: "INR";
  order_id: string;
  service_name: string;
  checkout_url: string;
  live: boolean;
};

export type CheckoutToken = {
  token: string;
};

export type NotificationList = {
  items: { id: string; title: string; body: string; read?: boolean; created_at: string; data?: Record<string, unknown> }[];
  unread: number;
};

export type DeleteAccountResponse = {
  status: "deleted";
};

export type InvoiceData = {
  invoice_no: string;
  order_id: string;
  issued_at: string;
  company: {
    name: string;
    address: string;
    gstin?: string | null;
    email: string;
    phone: string;
  };
  customer: {
    name: string;
    email: string;
    phone?: string;
  };
  items: { description: string; qty: number; rate: number; amount: number }[];
  subtotal: number;
  gst_rate_percent?: number;
  cgst: number;
  sgst: number;
  credits_applied: number;
  total: number;
  payment_method: string;
  razorpay_payment_id?: string | null;
};
