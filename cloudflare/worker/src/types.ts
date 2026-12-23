export interface Env {
  ENVIRONMENT: string;
  FIREBASE_PROJECT_ID: string;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  RESEND_REPLY_TO?: string;
  COMPANY_NAME?: string;
  COMPANY_ADDRESS?: string;
  COMPANY_GSTIN?: string;
  COMPANY_EMAIL?: string;
  COMPANY_PHONE?: string;
  ADMIN_BOOTSTRAP_UID?: string;
  ADMIN_BOOTSTRAP_SECRET?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  ALLOWED_ORIGINS: string;
  DB: D1Database;
}

export interface UserRow {
  id: string;
  firebase_uid: string | null;
  name: string;
  email: string;
  phone: string;
  role: string;
  email_verified: number;
  referral_code: string | null;
  referred_by: string | null;
  wallet_balance: number;
  first_paid_order_done: number;
  push_token: string | null;
  account_status: string;
  disabled: number;
  permissions_json?: string;
  created_at: string;
  updated_at: string;
}
