import { isRecord } from "./errors";
import { getFirebaseIdToken } from "./firebase/authService";
import type {
  CheckoutToken,
  DeleteAccountResponse,
  InvoiceData,
  NotificationList,
  Order,
  PaymentOrder,
  Service,
  UploadedDocument,
  User,
} from "./types";

const BASE_URL =
  process.env.EXPO_PUBLIC_BACKEND_URL ||
  "https://zolvit-api.divyansh-shukla.workers.dev";
const REQUEST_TIMEOUT_MS = 15000;

type JsonBody = Record<string, unknown> | unknown[];
type FetchOpts = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: JsonBody;
  auth?: boolean;
  retryOn401?: boolean;
};

async function request<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  if (!BASE_URL) {
    throw new Error("App is not configured. Please contact support.");
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.auth !== false) {
    const token = await getFirebaseIdToken(false);
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api${path}`, {
      method: opts.method || "GET",
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Request timed out. Please check your connection and try again.");
    }
    throw new Error("Network error. Please check your connection and try again.");
  } finally {
    clearTimeout(timeout);
  }

  if (res.status === 401 && opts.auth !== false && opts.retryOn401 !== false) {
    const freshToken = await getFirebaseIdToken(true);
    if (freshToken) {
      return request<T>(path, { ...opts, retryOn401: false });
    }
  }

  const text = await res.text();
  let data: unknown = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { detail: text };
  }
  if (!res.ok) {
    const msg = isRecord(data) && typeof data.detail === "string" ? data.detail : "Something went wrong";
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  // Firebase Auth Sync
  syncFirebaseUser: (body: { name?: string; phone?: string; referral_code?: string }) =>
    request<User>("/auth/sync", { method: "POST", body }),
  me: () => request<User>("/auth/me"),
  sendVerificationEmail: () =>
    request<{ status: string }>("/auth/send-verification", { method: "POST" }),
  requestPasswordReset: (email: string) =>
    request<{ status: string; message: string }>("/auth/password-reset", {
      method: "POST",
      body: { email },
      auth: false,
    }),

  services: (params?: { category?: string; featured?: boolean }) => {
    const q = new URLSearchParams();
    if (params?.category) q.set("category", params.category);
    if (params?.featured !== undefined) q.set("featured", String(params.featured));
    const qs = q.toString();
    return request<Service[]>(`/services${qs ? `?${qs}` : ""}`, { auth: false });
  },
  categories: () => request<{ name: string; count: number }[]>("/services/categories", { auth: false }),
  service: (slug: string) => request<Service>(`/services/${slug}`, { auth: false }),

  createOrder: (body: { service_id: string; documents?: UploadedDocument[]; notes?: string; apply_credits?: boolean }) =>
    request<Order>("/orders", { method: "POST", body }),
  myOrders: () => request<Order[]>("/orders"),
  getOrder: (id: string) => request<Order>(`/orders/${id}`),

  createPayment: (order_id: string) =>
    request<PaymentOrder>("/payments/create-order", { method: "POST", body: { order_id } }),
  verifyPayment: (body: { order_id: string; razorpay_payment_id: string; razorpay_signature: string }) =>
    request<{ status: string; message: string }>("/payments/verify", { method: "POST", body }),

  adminStats: () => request<Record<string, number>>("/admin/stats"),
  adminOrders: (status?: string) => request<Order[]>(`/admin/orders${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  adminUpdateOrder: (id: string, body: { status: string; note?: string }) =>
    request<Order>(`/admin/orders/${id}/status`, { method: "PATCH", body }),
  adminUsers: () => request<User[]>("/admin/users"),

  // Documents (D1 private storage + metadata)
  updateDocuments: (orderId: string, documents: UploadedDocument[]) =>
    request<{ status: "ok"; count: number }>(`/orders/${orderId}/documents`, { method: "PATCH", body: { documents } }),
  uploadDocument: (body: { order_id: string; filename: string; required_for: string; data_uri: string }) =>
    request<UploadedDocument>("/documents/upload", { method: "POST", body }),
  getDocument: (documentId: string) =>
    request<{ id: string; order_id: string; filename: string; content_type: string; file_size: number; data_uri: string; created_at: string }>(`/documents/${documentId}`),
  getDocumentDownloadUrl: (documentId: string) =>
    request<{ download_url: string; expires_in: number }>(`/documents/${documentId}/download-url`),
  deleteDocument: (documentId: string) =>
    request<{ status: string }>(`/documents/${documentId}`, { method: "DELETE" }),

  // Push & Profile
  savePushToken: (push_token: string) =>
    request<{ status: "ok" }>("/users/push-token", { method: "POST", body: { push_token } }),
  deleteAccount: () => request<DeleteAccountResponse>("/users/me", { method: "DELETE" }),

  // Wallet & referral
  myReferral: () => request<Record<string, unknown>>("/users/me/referral"),
  myWallet: () => request<{ balance: number; transactions: Record<string, unknown>[] }>("/users/me/wallet"),

  // Notifications
  notifications: () => request<NotificationList>("/notifications"),
  markNotificationsRead: () => request<{ status: "ok" }>("/notifications/mark-read", { method: "POST" }),

  // Packages, Testimonials, Knowledge
  packages: () => request<Record<string, unknown>[]>("/packages", { auth: false }),
  testimonials: () => request<Record<string, unknown>[]>("/testimonials", { auth: false }),
  knowledge: () => request<Record<string, unknown>[]>("/knowledge", { auth: false }),
  article: (id: string) => request<Record<string, unknown>>(`/knowledge/${id}`, { auth: false }),

  // Consultations / Leads
  createConsultation: (body: { name: string; phone: string; email?: string; service_interest?: string; message?: string }) =>
    request<{ status: string; id: string; message: string }>("/consultations", { method: "POST", body, auth: false }),
  adminConsultations: () => request<Record<string, unknown>[]>("/admin/consultations"),
  adminUpdateConsultation: (id: string, status: string) =>
    request<{ status: string }>(`/admin/consultations/${id}`, { method: "PATCH", body: { status } }),

  // Support tickets
  createSupportTicket: (body: { subject: string; message: string; order_id?: string }) =>
    request<Record<string, unknown>>("/support/tickets", { method: "POST", body }),
  mySupportTickets: () => request<Record<string, unknown>[]>("/support/tickets"),

  // Experts
  experts: () => request<Record<string, unknown>[]>("/experts", { auth: false }),
  adminExperts: () => request<Record<string, unknown>[]>("/admin/experts"),
  adminCreateExpert: (body: Record<string, unknown>) => request<Record<string, unknown>>("/admin/experts", { method: "POST", body }),
  adminUpdateExpert: (id: string, body: Record<string, unknown>) => request<Record<string, unknown>>(`/admin/experts/${id}`, { method: "PATCH", body }),
  adminDeleteExpert: (id: string) => request<{ status: "deleted" }>(`/admin/experts/${id}`, { method: "DELETE" }),
  adminAssignExpert: (orderId: string, expert_id: string) =>
    request<Order>(`/admin/orders/${orderId}/assign`, { method: "PATCH", body: { expert_id } }),

  // Services CRUD (admin)
  adminCreateService: (body: Record<string, unknown>) => request<Service>("/admin/services", { method: "POST", body }),
  adminUpdateService: (slug: string, body: Record<string, unknown>) => request<Service>(`/admin/services/${slug}`, { method: "PATCH", body }),
  adminDeleteService: (slug: string) => request<{ status: "deleted" }>(`/admin/services/${slug}`, { method: "DELETE" }),

  // Chat
  chatList: (orderId: string) => request<Record<string, unknown>[]>(`/orders/${orderId}/messages`),
  chatSend: (orderId: string, text: string) =>
    request<Record<string, unknown>>(`/orders/${orderId}/messages`, { method: "POST", body: { text } }),

  // Invoice
  invoice: (orderId: string) => request<InvoiceData>(`/orders/${orderId}/invoice`),

  // Razorpay hosted checkout
  paymentCheckoutToken: (orderId: string) =>
    request<CheckoutToken>(`/payments/checkout-token?order_id=${encodeURIComponent(orderId)}`),

  // Analytics
  adminAnalytics: () => request<Record<string, unknown>>("/admin/analytics"),

  // Client Account & Staff RBAC (admin)
  adminUpdateUserStatus: (id: string, disabled: boolean) =>
    request<User>(`/admin/users/${id}/status`, { method: "PATCH", body: { disabled } }),
  adminStaff: () => request<User[]>("/admin/staff"),
  adminCreateStaff: (body: { email: string; name: string; role: string; permissions: string[] }) =>
    request<User>("/admin/staff", { method: "POST", body }),
  adminUpdateStaff: (id: string, body: { role?: string; permissions?: string[]; disabled?: boolean }) =>
    request<User>(`/admin/staff/${id}`, { method: "PATCH", body }),
};
