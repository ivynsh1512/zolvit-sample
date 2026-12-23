import { sendTransactionalEmail } from "./email";
import { verifyFirebaseIdToken, type FirebaseClaims } from "./firebaseAuth";
import { checkRateLimit } from "./rateLimit";
import { KNOWLEDGE_ARTICLES, PACKAGES, SEED_SERVICES, TESTIMONIALS } from "./seed";
import type { Env, UserRow } from "./types";

const ORDER_STAGES = [
  "Order Placed",
  "Documents Received",
  "Under Process",
  "Filed / Submitted",
  "Completed",
];
const REFERRAL_REWARD = 100;
const REFEREE_BONUS = 50;
const ADMIN_EMAILS = new Set(["mp4345908@gmail.com"]);

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin") || "*";
  const allowed = (env.ALLOWED_ORIGINS || "*").split(",").map((s) => s.trim());
  const allowOrigin = allowed.includes("*") ? "*" : allowed.includes(origin) ? origin : allowed[0] || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Request-ID",
    "Access-Control-Max-Age": "86400",
  };
}

function json(data: unknown, status = 200, request?: Request, env?: Env, requestId = ""): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    ...(requestId ? { "X-Request-ID": requestId } : {}),
    ...(request && env ? corsHeaders(request, env) : {}),
  };
  return new Response(JSON.stringify(data), { status, headers });
}

async function readBody<T = Record<string, unknown>>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, "Invalid JSON request body");
  }
}

function genReferralCode(name: string): string {
  const base = name.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4) || "USER";
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${base}${num}`;
}

function formatServiceRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    slug: r.slug,
    category: r.category,
    name: r.name,
    short_desc: r.short_desc,
    description: r.description,
    price: r.price,
    original_price: r.original_price,
    timeline: r.timeline,
    icon: r.icon,
    image_url: r.image_url || "",
    featured: Boolean(r.featured),
    popular: Boolean(r.popular),
    inclusions: JSON.parse(String(r.inclusions_json || "[]")),
    documents_required: JSON.parse(String(r.documents_required_json || "[]")),
    faqs: JSON.parse(String(r.faqs_json || "[]")),
  };
}

function formatOrderRow(r: Record<string, unknown>) {
  return {
    ...r,
    documents: JSON.parse(String(r.documents_json || "[]")),
    timeline: JSON.parse(String(r.timeline_json || "[]")),
  };
}

function formatUserOut(u: UserRow) {
  let permissions: string[] = [];
  try {
    permissions = JSON.parse(String(u.permissions_json || "[]"));
  } catch {
    permissions = [];
  }
  return {
    id: u.id,
    firebase_uid: u.firebase_uid,
    name: u.name,
    email: u.email,
    phone: u.phone || "",
    role: u.role,
    permissions,
    disabled: Boolean(u.disabled),
    email_verified: Boolean(u.email_verified),
    referral_code: u.referral_code,
    wallet_balance: u.wallet_balance || 0,
    created_at: u.created_at,
  };
}

const STAFF_ROLES = new Set(["admin", "super_admin", "manager", "staff", "expert", "support"]);

function isStaffRole(role: string): boolean {
  return STAFF_ROLES.has(role);
}

function hasPermission(user: UserRow, perm: string): boolean {
  if (user.role === "admin" || user.role === "super_admin") return true;
  if (!isStaffRole(user.role)) return false;
  try {
    const perms = JSON.parse(String(user.permissions_json || "[]")) as string[];
    return perms.includes(perm);
  } catch {
    return false;
  }
}

async function authenticate(request: Request, env: Env): Promise<{ user: UserRow; claims: FirebaseClaims }> {
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) {
    throw new HttpError(401, "Not authenticated");
  }
  const token = authHeader.slice(7).trim();
  let claims: FirebaseClaims;
  try {
    claims = await verifyFirebaseIdToken(token, env);
  } catch (err) {
    throw new HttpError(401, err instanceof Error ? err.message : "Invalid token");
  }

  let user = await env.DB.prepare("SELECT * FROM users WHERE firebase_uid = ?")
    .bind(claims.sub)
    .first<UserRow>();
  if (!user) {
    throw new HttpError(401, "User profile not synced");
  }
  if (user.account_status === "deleted" || user.disabled) {
    throw new HttpError(403, "Account is disabled or deleted");
  }
  if (ADMIN_EMAILS.has(user.email.toLowerCase()) && user.role !== "admin" && user.role !== "super_admin") {
    await env.DB.prepare("UPDATE users SET role = 'admin', updated_at = ? WHERE id = ?")
      .bind(new Date().toISOString(), user.id)
      .run();
    user = { ...user, role: "admin" };
  }
  return { user, claims };
}

function requireAdmin(user: UserRow, perm?: string): void {
  if (!isStaffRole(user.role)) {
    throw new HttpError(403, "Admin or staff access required");
  }
  if (perm && !hasPermission(user, perm)) {
    throw new HttpError(403, `Missing required permission: ${perm}`);
  }
}

async function ensureSeeded(env: Env): Promise<void> {
  const row = await env.DB.prepare("SELECT COUNT(*) as c FROM services").first<{ c: number }>();
  if (row && row.c > 0) return;
  const now = new Date().toISOString();
  for (const s of SEED_SERVICES) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO services (id, slug, category, name, short_desc, description, price, original_price, timeline, inclusions_json, documents_required_json, faqs_json, icon, featured, popular, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        crypto.randomUUID(),
        s.slug,
        s.category,
        s.name,
        s.short_desc,
        s.description,
        s.price,
        s.original_price,
        s.timeline,
        JSON.stringify(s.inclusions),
        JSON.stringify(s.documents_required),
        JSON.stringify(s.faqs),
        s.icon,
        s.featured,
        s.popular,
        now
      )
      .run();
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const requestId = request.headers.get("X-Request-ID") || crypto.randomUUID();
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }

    try {
      const rate = await checkRateLimit(request, env as never);
      if (!rate.allowed) {
        return json({ detail: "Rate limit exceeded" }, 429, request, env, requestId);
      }

      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";
      const method = request.method;

      // Health
      if ((path === "/api" || path === "/api/health" || path === "/") && method === "GET") {
        await env.DB.prepare("SELECT 1").first();
        return json({ status: "ok", service: "zolvit-api", database: "d1", environment: env.ENVIRONMENT }, 200, request, env, requestId);
      }

      // Auth Sync
      if (path === "/api/auth/sync" && method === "POST") {
        const authHeader = request.headers.get("Authorization") || "";
        if (!authHeader.startsWith("Bearer ")) throw new HttpError(401, "Not authenticated");
        const claims = await verifyFirebaseIdToken(authHeader.slice(7).trim(), env);
        const email = (claims.email || "").toLowerCase().trim();
        if (!email) throw new HttpError(400, "Firebase account must have an email");
        const isConfiguredAdmin = ADMIN_EMAILS.has(email);

        let existing = await env.DB.prepare("SELECT * FROM users WHERE firebase_uid = ?")
          .bind(claims.sub)
          .first<UserRow>();
        if (!existing) {
          // Link pre-provisioned staff/admin account by email
          const byEmail = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = ?")
            .bind(email)
            .first<UserRow>();
          if (byEmail && !byEmail.firebase_uid) {
            await env.DB.prepare("UPDATE users SET firebase_uid = ?, email_verified = ?, updated_at = ? WHERE id = ?")
              .bind(claims.sub, claims.email_verified ? 1 : 0, new Date().toISOString(), byEmail.id)
              .run();
            existing = { ...byEmail, firebase_uid: claims.sub, email_verified: claims.email_verified ? 1 : 0 };
          }
        }
        if (existing) {
          if (existing.account_status === "deleted" || existing.disabled) {
            throw new HttpError(403, "Account is disabled or deleted");
          }
          const nextRole = isConfiguredAdmin && existing.role === "user" ? "admin" : existing.role;
          const verifiedNum = claims.email_verified ? 1 : existing.email_verified;
          if (nextRole !== existing.role || verifiedNum !== existing.email_verified) {
            await env.DB.prepare("UPDATE users SET role = ?, email_verified = ?, updated_at = ? WHERE id = ?")
              .bind(nextRole, verifiedNum, new Date().toISOString(), existing.id)
              .run();
            existing = { ...existing, role: nextRole, email_verified: verifiedNum };
          }
          return json(formatUserOut(existing), 200, request, env, requestId);
        }

        const body = await readBody<{ name?: string; phone?: string; referral_code?: string }>(request);
        const displayName = (body.name || claims.name || email.split("@")[0] || "Zolvit User").trim();
        const phone = (body.phone || "").replace(/\D/g, "").slice(0, 10);
        const userId = crypto.randomUUID();
        const refCode = genReferralCode(displayName);
        const now = new Date().toISOString();
        const role = isConfiguredAdmin ? "admin" : "user";

        let referrerId: string | null = null;
        let welcomeCredit = 0;
        if (body.referral_code) {
          const ref = await env.DB.prepare(
            "SELECT id FROM users WHERE referral_code = ? AND account_status != 'deleted'"
          )
            .bind(body.referral_code.trim().toUpperCase())
            .first<{ id: string }>();
          if (ref) {
            referrerId = ref.id;
            welcomeCredit = REFEREE_BONUS;
          }
        }

        await env.DB.prepare(
          `INSERT INTO users (id, firebase_uid, name, email, phone, role, email_verified, referral_code, referred_by, wallet_balance, first_paid_order_done, account_status, disabled, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active', 0, ?, ?)`
        )
          .bind(userId, claims.sub, displayName, email, phone, role, claims.email_verified ? 1 : 0, refCode, referrerId, welcomeCredit, now, now)
          .run();

        if (welcomeCredit > 0) {
          await env.DB.prepare(
            "INSERT INTO wallet_transactions (id, user_id, amount, type, reason, created_at) VALUES (?, ?, ?, 'credit', ?, ?)"
          )
            .bind(crypto.randomUUID(), userId, welcomeCredit, `Welcome bonus from referral ${body.referral_code?.toUpperCase()}`, now)
            .run();
        }

        ctx.waitUntil(
          sendTransactionalEmail(env, {
            templateKey: "welcome",
            toEmail: email,
            recipientName: displayName,
            businessEventId: `welcome:${userId}`,
            subject: "Welcome to Wadhwani LegalPro",
            title: "Welcome to Wadhwani LegalPro",
            lines: [
              "Your account is ready. You can now browse tax, GST, incorporation, and compliance services.",
              `Your referral code is <strong>${refCode}</strong>.`,
            ],
          })
        );

        const created = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>();
        return json(formatUserOut(created!), 200, request, env, requestId);
      }

      if (path === "/api/auth/me" && method === "GET") {
        const { user } = await authenticate(request, env);
        return json(formatUserOut(user), 200, request, env, requestId);
      }

      if (path === "/api/auth/password-reset" && method === "POST") {
        return json({ status: "ok", message: "Use Firebase password reset flow." }, 200, request, env, requestId);
      }

      // Users
      if (path === "/api/users/push-token" && method === "POST") {
        const { user } = await authenticate(request, env);
        const body = await readBody<{ push_token: string }>(request);
        await env.DB.prepare("UPDATE users SET push_token = ?, updated_at = ? WHERE id = ?")
          .bind(body.push_token, new Date().toISOString(), user.id)
          .run();
        return json({ status: "ok" }, 200, request, env, requestId);
      }

      if (path === "/api/users/me" && method === "DELETE") {
        const { user } = await authenticate(request, env);
        const now = new Date().toISOString();
        const origEmail = user.email;
        const origName = user.name;
        await env.DB.prepare(
          `UPDATE users SET name = 'Deleted User', email = ?, phone = '', push_token = NULL, referral_code = NULL, account_status = 'deleted', disabled = 1, updated_at = ? WHERE id = ?`
        )
          .bind(`deleted-${user.id}@deleted.zolvit.local`, now, user.id)
          .run();
        await env.DB.prepare("DELETE FROM notifications WHERE user_id = ?").bind(user.id).run();
        ctx.waitUntil(
          sendTransactionalEmail(env, {
            templateKey: "account_deleted",
            toEmail: origEmail,
            recipientName: origName,
            businessEventId: `delete:${user.id}`,
            subject: "Your Wadhwani LegalPro account deletion confirmation",
            title: "Account Deleted",
            lines: ["Your Wadhwani LegalPro account has been deactivated and active access revoked."],
          })
        );
        return json({ status: "deleted" }, 200, request, env, requestId);
      }

      if (path === "/api/users/me/referral" && method === "GET") {
        const { user } = await authenticate(request, env);
        const refs = await env.DB.prepare(
          "SELECT name, created_at, first_paid_order_done FROM users WHERE referred_by = ? AND account_status != 'deleted'"
        )
          .bind(user.id)
          .all<{ name: string; created_at: string; first_paid_order_done: number }>();
        const list = refs.results || [];
        return json(
          {
            code: user.referral_code,
            wallet_balance: user.wallet_balance,
            referral_reward: REFERRAL_REWARD,
            referee_bonus: REFEREE_BONUS,
            referees: list.map((r) => ({ name: r.name, created_at: r.created_at })),
            total_referees: list.length,
            successful_paid: list.filter((r) => r.first_paid_order_done).length,
          },
          200,
          request,
          env,
          requestId
        );
      }

      if (path === "/api/users/me/wallet" && method === "GET") {
        const { user } = await authenticate(request, env);
        const txns = await env.DB.prepare(
          "SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
        )
          .bind(user.id)
          .all();
        return json({ balance: user.wallet_balance, transactions: txns.results || [] }, 200, request, env, requestId);
      }

      // Public Services
      if (path === "/api/services" && method === "GET") {
        await ensureSeeded(env);
        const category = url.searchParams.get("category");
        const featured = url.searchParams.get("featured");
        let query = "SELECT * FROM services WHERE 1=1";
        const binds: unknown[] = [];
        if (category) {
          query += " AND category = ?";
          binds.push(category);
        }
        if (featured === "true") {
          query += " AND featured = 1";
        }
        query += " LIMIT 100";
        const rows = await env.DB.prepare(query).bind(...binds).all<Record<string, unknown>>();
        return json((rows.results || []).map(formatServiceRow), 200, request, env, requestId);
      }

      if (path === "/api/services/categories" && method === "GET") {
        await ensureSeeded(env);
        const rows = await env.DB.prepare(
          "SELECT category as name, COUNT(*) as count FROM services GROUP BY category ORDER BY category ASC"
        ).all();
        return json(rows.results || [], 200, request, env, requestId);
      }

      if (path.startsWith("/api/services/") && method === "GET") {
        await ensureSeeded(env);
        const slug = decodeURIComponent(path.slice("/api/services/".length));
        const row = await env.DB.prepare("SELECT * FROM services WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
        if (!row) throw new HttpError(404, "Service not found");
        return json(formatServiceRow(row), 200, request, env, requestId);
      }

      // Public static content
      if (path === "/api/packages" && method === "GET") return json(PACKAGES, 200, request, env, requestId);
      if (path === "/api/testimonials" && method === "GET") return json(TESTIMONIALS, 200, request, env, requestId);
      if (path === "/api/knowledge" && method === "GET") {
        return json(KNOWLEDGE_ARTICLES.map(({ body: _b, ...rest }) => rest), 200, request, env, requestId);
      }
      if (path.startsWith("/api/knowledge/") && method === "GET") {
        const id = path.slice("/api/knowledge/".length);
        const art = KNOWLEDGE_ARTICLES.find((a) => a.id === id);
        if (!art) throw new HttpError(404, "Article not found");
        return json(art, 200, request, env, requestId);
      }
      if (path === "/api/experts" && method === "GET") {
        const rows = await env.DB.prepare("SELECT * FROM experts WHERE available = 1 LIMIT 100").all();
        return json(rows.results || [], 200, request, env, requestId);
      }

      // Consultations
      if (path === "/api/consultations" && method === "POST") {
        const body = await readBody<{ name: string; phone: string; email?: string; service_interest?: string; message?: string }>(request);
        const cid = crypto.randomUUID();
        const now = new Date().toISOString();
        await env.DB.prepare(
          "INSERT INTO consultations (id, name, phone, email, service_interest, message, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'new', ?)"
        )
          .bind(cid, body.name, body.phone, body.email || "", body.service_interest || "", body.message || "", now)
          .run();
        if (body.email) {
          ctx.waitUntil(
            sendTransactionalEmail(env, {
              templateKey: "consultation_booked",
              toEmail: body.email,
              recipientName: body.name,
              businessEventId: `consult:${cid}`,
              subject: "Consultation request received",
              title: "Consultation Request Confirmed",
              lines: [`We received your consultation request for <strong>${body.service_interest || "Tax & Legal Services"}</strong>.`],
            })
          );
        }
        return json({ status: "received", id: cid, message: "Our expert will call you back shortly." }, 200, request, env, requestId);
      }

      // Support Tickets
      if (path === "/api/support/tickets" && method === "POST") {
        const { user } = await authenticate(request, env);
        const body = await readBody<{ subject: string; message: string; order_id?: string }>(request);
        const tid = crypto.randomUUID();
        const now = new Date().toISOString();
        await env.DB.prepare(
          "INSERT INTO support_tickets (id, user_id, user_name, user_email, subject, message, order_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)"
        )
          .bind(tid, user.id, user.name, user.email, body.subject.trim(), body.message.trim(), body.order_id || null, now, now)
          .run();
        ctx.waitUntil(
          sendTransactionalEmail(env, {
            templateKey: "support_received",
            toEmail: user.email,
            recipientName: user.name,
            businessEventId: `support:${tid}`,
            subject: `Support ticket #${tid.slice(0, 8).toUpperCase()} received`,
            title: "Support Request Received",
            lines: [`We received your support ticket <strong>#${tid.slice(0, 8).toUpperCase()}</strong>: ${body.subject}`],
          })
        );
        return json({ id: tid, status: "open", subject: body.subject, created_at: now }, 200, request, env, requestId);
      }

      if (path === "/api/support/tickets" && method === "GET") {
        const { user } = await authenticate(request, env);
        const rows = await env.DB.prepare(
          "SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
        )
          .bind(user.id)
          .all();
        return json(rows.results || [], 200, request, env, requestId);
      }

      // Orders
      if (path === "/api/orders" && method === "POST") {
        const { user } = await authenticate(request, env);
        const body = await readBody<{ service_id: string; documents?: unknown[]; notes?: string; apply_credits?: boolean }>(request);
        const svc = await env.DB.prepare("SELECT * FROM services WHERE id = ? OR slug = ?")
          .bind(body.service_id, body.service_id)
          .first<Record<string, unknown>>();
        if (!svc) throw new HttpError(404, "Service not found");

        const baseAmount = Number(svc.price);
        let creditsUsed = 0;
        const orderId = crypto.randomUUID();
        const now = new Date().toISOString();

        if (body.apply_credits && user.wallet_balance > 0) {
          creditsUsed = Math.min(user.wallet_balance, baseAmount);
          const updated = await env.DB.prepare(
            "UPDATE users SET wallet_balance = wallet_balance - ? WHERE id = ? AND wallet_balance >= ?"
          )
            .bind(creditsUsed, user.id, creditsUsed)
            .run();
          if (!updated.meta.changes) {
            throw new HttpError(409, "Insufficient wallet balance");
          }
          await env.DB.prepare(
            "INSERT INTO wallet_transactions (id, user_id, amount, type, reason, order_id, created_at) VALUES (?, ?, ?, 'debit', ?, ?, ?)"
          )
            .bind(crypto.randomUUID(), user.id, -creditsUsed, `Used on order ${orderId.slice(0, 8).toUpperCase()}`, orderId, now)
            .run();
        }

        const finalAmount = baseAmount - creditsUsed;
        const timeline = [{ stage: ORDER_STAGES[0], at: now, note: "Order created" }];
        await env.DB.prepare(
          `INSERT INTO orders (id, user_id, user_firebase_uid, user_name, user_email, user_phone, service_id, service_slug, service_name, amount, base_amount, credits_used, status, payment_status, paid_at, documents_json, notes, timeline_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            orderId,
            user.id,
            user.firebase_uid,
            user.name,
            user.email,
            user.phone,
            svc.id,
            svc.slug,
            svc.name,
            finalAmount,
            baseAmount,
            creditsUsed,
            ORDER_STAGES[0],
            finalAmount === 0 ? "paid" : "pending",
            finalAmount === 0 ? now : null,
            JSON.stringify(body.documents || []),
            (body.notes || "").slice(0, 1000),
            JSON.stringify(timeline),
            now,
            now
          )
          .run();

        ctx.waitUntil(
          sendTransactionalEmail(env, {
            templateKey: "order_created",
            toEmail: user.email,
            recipientName: user.name,
            businessEventId: `order_created:${orderId}`,
            subject: `Order created: ${svc.name} (#${orderId.slice(0, 8).toUpperCase()})`,
            title: "Order Created",
            lines: [`Order <strong>#${orderId.slice(0, 8).toUpperCase()}</strong> for <strong>${svc.name}</strong> has been created. Amount: INR ${finalAmount}.`],
          })
        );

        const created = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
        return json(formatOrderRow(created!), 200, request, env, requestId);
      }

      if (path === "/api/orders" && method === "GET") {
        const { user } = await authenticate(request, env);
        const rows = await env.DB.prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
          .bind(user.id)
          .all<Record<string, unknown>>();
        return json((rows.results || []).map(formatOrderRow), 200, request, env, requestId);
      }

      // Order by ID & subroutes
      const orderMatch = path.match(/^\/api\/orders\/([^/]+)(\/(.+))?$/);
      if (orderMatch) {
        const { user } = await authenticate(request, env);
        const orderId = orderMatch[1];
        const sub = orderMatch[3] || "";
        const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
        if (!order) throw new HttpError(404, "Order not found");
        const isAdmin = user.role === "admin" || user.role === "super_admin";
        if (!isAdmin && order.user_id !== user.id) throw new HttpError(403, "Forbidden");

        if (!sub && method === "GET") {
          const docRows = await env.DB.prepare(
            "SELECT id, filename as name, required_for, content_type as mime, file_size as size, created_at FROM documents WHERE order_id = ? ORDER BY created_at ASC"
          )
            .bind(orderId)
            .all<Record<string, unknown>>();
          const formatted = formatOrderRow(order);
          if ((docRows.results || []).length > 0) {
            formatted.documents = docRows.results;
          }
          return json(formatted, 200, request, env, requestId);
        }
        if (sub === "documents" && method === "PATCH") {
          const body = await readBody<{ documents: unknown[] }>(request);
          await env.DB.prepare("UPDATE orders SET documents_json = ?, updated_at = ? WHERE id = ?")
            .bind(JSON.stringify(body.documents || []), new Date().toISOString(), orderId)
            .run();
          return json({ status: "ok", count: (body.documents || []).length }, 200, request, env, requestId);
        }
        if (sub === "messages" && method === "GET") {
          const msgs = await env.DB.prepare("SELECT * FROM chat_messages WHERE order_id = ? ORDER BY created_at ASC LIMIT 200")
            .bind(orderId)
            .all();
          return json(msgs.results || [], 200, request, env, requestId);
        }
        if (sub === "messages" && method === "POST") {
          const body = await readBody<{ text: string }>(request);
          const msg = {
            id: crypto.randomUUID(),
            order_id: orderId,
            sender_id: user.id,
            sender_name: user.name,
            sender_role: user.role,
            text: body.text.trim(),
            created_at: new Date().toISOString(),
          };
          await env.DB.prepare(
            "INSERT INTO chat_messages (id, order_id, sender_id, sender_name, sender_role, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
          )
            .bind(msg.id, msg.order_id, msg.sender_id, msg.sender_name, msg.sender_role, msg.text, msg.created_at)
            .run();
          return json(msg, 200, request, env, requestId);
        }
        if (sub === "invoice" && method === "GET") {
          if (order.payment_status !== "paid") throw new HttpError(400, "Invoice available only after payment");
          return json(
            {
              invoice_no: `INV-${orderId.slice(0, 8).toUpperCase()}`,
              order_id: orderId,
              issued_at: order.paid_at || order.updated_at,
              company: {
                name: env.COMPANY_NAME || "Wadhwani Associates",
                address: env.COMPANY_ADDRESS || "",
                gstin: env.COMPANY_GSTIN || null,
                email: env.COMPANY_EMAIL || "accounts@wadhwaniassociates.in",
                phone: env.COMPANY_PHONE || "",
              },
              customer: { name: order.user_name, email: order.user_email, phone: order.user_phone },
              items: [{ description: order.service_name, qty: 1, rate: order.base_amount, amount: order.base_amount }],
              subtotal: order.base_amount,
              cgst: 0,
              sgst: 0,
              credits_applied: order.credits_used,
              total: order.amount,
              payment_method: Number(order.amount) > 0 ? "Razorpay" : "Wallet Credits",
              razorpay_payment_id: order.razorpay_payment_id || null,
            },
            200,
            request,
            env,
            requestId
          );
        }
      }

      // Documents (stored in D1 documents table)
      if (path === "/api/documents/upload" && method === "POST") {
        const { user } = await authenticate(request, env);
        const body = await readBody<{
          order_id: string;
          filename: string;
          required_for?: string;
          data_uri: string;
        }>(request);
        if (!body.order_id || !body.filename || !body.data_uri) {
          throw new HttpError(400, "order_id, filename, and data_uri are required");
        }
        const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?")
          .bind(body.order_id)
          .first<Record<string, unknown>>();
        if (!order) throw new HttpError(404, "Order not found");
        const isAdmin = user.role === "admin" || user.role === "super_admin";
        if (!isAdmin && order.user_id !== user.id) throw new HttpError(403, "Forbidden");

        const match = body.data_uri.match(/^data:([^;]+);base64,(.+)$/);
        if (!match) throw new HttpError(400, "Invalid base64 data URI");
        const contentType = match[1].toLowerCase();
        if (contentType !== "application/pdf" && !contentType.startsWith("image/")) {
          throw new HttpError(400, "Only PDF and image files are allowed");
        }
        const approxSize = Math.floor((match[2].length * 3) / 4);
        if (approxSize <= 0 || approxSize > 5 * 1024 * 1024) {
          throw new HttpError(400, "File exceeds 5 MB upload limit");
        }

        const docId = crypto.randomUUID();
        const now = new Date().toISOString();
        const safeName = body.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
        const reqFor = (body.required_for || safeName).slice(0, 120);

        await env.DB.prepare(
          `INSERT INTO documents (id, order_id, user_id, filename, required_for, content_type, file_size, data_uri, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(docId, body.order_id, user.id, safeName, reqFor, contentType, approxSize, body.data_uri, now)
          .run();

        const docRows = await env.DB.prepare(
          "SELECT id, filename as name, required_for, content_type as mime, file_size as size, created_at FROM documents WHERE order_id = ? ORDER BY created_at ASC"
        )
          .bind(body.order_id)
          .all();

        const timeline = JSON.parse(String(order.timeline_json || "[]")) as unknown[];
        let nextStatus = String(order.status || ORDER_STAGES[0]);
        if (nextStatus === ORDER_STAGES[0]) {
          nextStatus = ORDER_STAGES[1];
          timeline.push({ stage: ORDER_STAGES[1], at: now, note: `Uploaded ${reqFor}` });
        }

        await env.DB.prepare(
          "UPDATE orders SET documents_json = ?, status = ?, timeline_json = ?, updated_at = ? WHERE id = ?"
        )
          .bind(JSON.stringify(docRows.results || []), nextStatus, JSON.stringify(timeline), now, body.order_id)
          .run();

        return json(
          {
            id: docId,
            name: safeName,
            required_for: reqFor,
            mime: contentType,
            size: approxSize,
            created_at: now,
          },
          200,
          request,
          env,
          requestId
        );
      }

      const docIdMatch = path.match(/^\/api\/documents\/([^/]+)$/);
      if (docIdMatch) {
        const { user } = await authenticate(request, env);
        const docId = docIdMatch[1];
        const doc = await env.DB.prepare("SELECT * FROM documents WHERE id = ?")
          .bind(docId)
          .first<Record<string, unknown>>();
        if (!doc) throw new HttpError(404, "Document not found");
        const order = await env.DB.prepare("SELECT user_id, timeline_json FROM orders WHERE id = ?")
          .bind(String(doc.order_id))
          .first<Record<string, unknown>>();
        const isAdmin = user.role === "admin" || user.role === "super_admin";
        if (!isAdmin && doc.user_id !== user.id && order?.user_id !== user.id) {
          throw new HttpError(403, "Forbidden");
        }
        if (method === "GET") {
          return json(
            {
              id: doc.id,
              order_id: doc.order_id,
              filename: doc.filename,
              required_for: doc.required_for,
              content_type: doc.content_type,
              file_size: doc.file_size,
              data_uri: doc.data_uri,
              created_at: doc.created_at,
            },
            200,
            request,
            env,
            requestId
          );
        }
        if (method === "DELETE") {
          await env.DB.prepare("DELETE FROM documents WHERE id = ?").bind(docId).run();
          const remaining = await env.DB.prepare(
            "SELECT id, filename as name, required_for, content_type as mime, file_size as size, created_at FROM documents WHERE order_id = ? ORDER BY created_at ASC"
          )
            .bind(String(doc.order_id))
            .all();
          await env.DB.prepare("UPDATE orders SET documents_json = ?, updated_at = ? WHERE id = ?")
            .bind(JSON.stringify(remaining.results || []), new Date().toISOString(), String(doc.order_id))
            .run();
          return json({ status: "deleted" }, 200, request, env, requestId);
        }
      }

      // Payments (Razorpay will be added later; never accept mock signatures)
      if (path.startsWith("/api/payments/")) {
        await authenticate(request, env);
        if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
          throw new HttpError(503, "Payment gateway is not configured yet");
        }
        throw new HttpError(501, "Razorpay integration pending configuration");
      }

      // Notifications
      if (path === "/api/notifications" && method === "GET") {
        const { user } = await authenticate(request, env);
        const rows = await env.DB.prepare(
          "SELECT id, title, body, data_json, read, created_at FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50"
        )
          .bind(user.id)
          .all<Record<string, unknown>>();
        const items = (rows.results || []).map((n) => ({
          id: n.id,
          title: n.title,
          body: n.body,
          read: Boolean(n.read),
          created_at: n.created_at,
          data: JSON.parse(String(n.data_json || "{}")),
        }));
        return json({ items, unread: items.filter((i) => !i.read).length }, 200, request, env, requestId);
      }

      if (path === "/api/notifications/mark-read" && method === "POST") {
        const { user } = await authenticate(request, env);
        await env.DB.prepare("UPDATE notifications SET read = 1 WHERE user_id = ? AND read = 0").bind(user.id).run();
        return json({ status: "ok" }, 200, request, env, requestId);
      }

      // Admin routes
      if (path.startsWith("/api/admin/")) {
        const { user } = await authenticate(request, env);
        requireAdmin(user);

        if (path === "/api/admin/stats" && method === "GET") {
          const stats = await env.DB.prepare(
            `SELECT
              COUNT(*) as total_orders,
              SUM(CASE WHEN payment_status = 'paid' THEN 1 ELSE 0 END) as paid_orders,
              SUM(CASE WHEN payment_status = 'pending' THEN 1 ELSE 0 END) as pending_orders,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) as completed_orders,
              COALESCE(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END), 0) as total_revenue
             FROM orders`
          ).first();
          const uCount = await env.DB.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'user' AND account_status != 'deleted'").first<{ c: number }>();
          return json({ ...stats, total_users: uCount?.c || 0 }, 200, request, env, requestId);
        }

        if (path === "/api/admin/orders" && method === "GET") {
          const statusFilter = url.searchParams.get("status");
          const rows = statusFilter
            ? await env.DB.prepare("SELECT * FROM orders WHERE status = ? ORDER BY created_at DESC LIMIT 100").bind(statusFilter).all<Record<string, unknown>>()
            : await env.DB.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 100").all<Record<string, unknown>>();
          return json((rows.results || []).map(formatOrderRow), 200, request, env, requestId);
        }

        const adminOrderStatus = path.match(/^\/api\/admin\/orders\/([^/]+)\/status$/);
        if (adminOrderStatus && method === "PATCH") {
          const orderId = adminOrderStatus[1];
          const body = await readBody<{ status: string; note?: string }>(request);
          if (!ORDER_STAGES.includes(body.status)) {
            throw new HttpError(400, "Invalid order status");
          }
          const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
          if (!order) throw new HttpError(404, "Order not found");
          const now = new Date().toISOString();
          const timeline = JSON.parse(String(order.timeline_json || "[]")) as unknown[];
          timeline.push({ stage: body.status, at: now, note: body.note || "" });
          await env.DB.prepare("UPDATE orders SET status = ?, timeline_json = ?, updated_at = ? WHERE id = ?")
            .bind(body.status, JSON.stringify(timeline), now, orderId)
            .run();
          await env.DB.prepare(
            "INSERT INTO notifications (id, user_id, title, body, data_json, read, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)"
          )
            .bind(
              crypto.randomUUID(),
              String(order.user_id),
              `Order update: ${body.status}`,
              `${order.service_name} is now ${body.status}`,
              JSON.stringify({ type: "status_change", order_id: orderId }),
              now
            )
            .run();
          ctx.waitUntil(
            sendTransactionalEmail(env, {
              templateKey: "status_changed",
              toEmail: String(order.user_email),
              recipientName: String(order.user_name),
              businessEventId: `status:${orderId}:${body.status}:${now.slice(0, 19)}`,
              subject: `Order #${orderId.slice(0, 8).toUpperCase()} update: ${body.status}`,
              title: "Application Status Updated",
              lines: [
                `Your <strong>${order.service_name}</strong> order moved to <strong>${body.status}</strong>.`,
                ...(body.note ? [`Note: ${body.note}`] : []),
              ],
            })
          );
          const updated = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
          return json(formatOrderRow(updated!), 200, request, env, requestId);
        }

        const adminOrderAssign = path.match(/^\/api\/admin\/orders\/([^/]+)\/assign$/);
        if (adminOrderAssign && method === "PATCH") {
          requireAdmin(user, "manage_orders");
          const orderId = adminOrderAssign[1];
          const body = await readBody<{ expert_id: string }>(request);
          const order = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
          if (!order) throw new HttpError(404, "Order not found");
          let assignee = await env.DB.prepare("SELECT id, name, role FROM experts WHERE id = ?").bind(body.expert_id).first<Record<string, unknown>>();
          if (!assignee) {
            assignee = await env.DB.prepare("SELECT id, name, role FROM users WHERE id = ? AND role != 'user'").bind(body.expert_id).first<Record<string, unknown>>();
          }
          if (!assignee) throw new HttpError(404, "Staff/Expert not found");
          const now = new Date().toISOString();
          await env.DB.prepare(
            "UPDATE orders SET assigned_expert_id = ?, assigned_expert_name = ?, assigned_expert_role = ?, updated_at = ? WHERE id = ?"
          )
            .bind(assignee.id, assignee.name, assignee.role, now, orderId)
            .run();
          ctx.waitUntil(
            sendTransactionalEmail(env, {
              templateKey: "expert_assigned",
              toEmail: String(order.user_email),
              recipientName: String(order.user_name),
              businessEventId: `expert:${orderId}:${assignee.id}`,
              subject: `Specialist assigned to Order #${orderId.slice(0, 8).toUpperCase()}`,
              title: "Dedicated Specialist Assigned",
              lines: [`<strong>${assignee.name}</strong> (${assignee.role}) has been assigned to your ${order.service_name} order.`],
            })
          );
          const updated = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(orderId).first<Record<string, unknown>>();
          return json(formatOrderRow(updated!), 200, request, env, requestId);
        }

        if (path === "/api/admin/users" && method === "GET") {
          requireAdmin(user, "manage_users");
          const rows = await env.DB.prepare(
            "SELECT * FROM users WHERE role = 'user' AND account_status != 'deleted' ORDER BY created_at DESC LIMIT 200"
          ).all<UserRow>();
          return json((rows.results || []).map(formatUserOut), 200, request, env, requestId);
        }

        const adminUserStatus = path.match(/^\/api\/admin\/users\/([^/]+)\/status$/);
        if (adminUserStatus && method === "PATCH") {
          requireAdmin(user, "manage_users");
          const uid = adminUserStatus[1];
          const body = await readBody<{ disabled: boolean }>(request);
          await env.DB.prepare("UPDATE users SET disabled = ?, updated_at = ? WHERE id = ?")
            .bind(body.disabled ? 1 : 0, new Date().toISOString(), uid)
            .run();
          const updated = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(uid).first<UserRow>();
          return json(formatUserOut(updated!), 200, request, env, requestId);
        }

        if (path === "/api/admin/staff" && method === "GET") {
          requireAdmin(user, "manage_staff");
          const rows = await env.DB.prepare(
            "SELECT * FROM users WHERE role != 'user' AND account_status != 'deleted' ORDER BY created_at DESC LIMIT 100"
          ).all<UserRow>();
          return json((rows.results || []).map(formatUserOut), 200, request, env, requestId);
        }

        if (path === "/api/admin/staff" && method === "POST") {
          requireAdmin(user, "manage_staff");
          const body = await readBody<{ email: string; name: string; role: string; permissions?: string[] }>(request);
          const email = (body.email || "").toLowerCase().trim();
          if (!email || !body.name?.trim()) throw new HttpError(400, "Name and email are required");
          const allowedRoles = new Set(["admin", "manager", "staff", "expert", "support"]);
          const role = allowedRoles.has(body.role) ? body.role : "staff";
          const perms = JSON.stringify(body.permissions || ["manage_orders"]);
          const now = new Date().toISOString();
          const existing = await env.DB.prepare("SELECT * FROM users WHERE lower(email) = ?").bind(email).first<UserRow>();
          if (existing) {
            await env.DB.prepare("UPDATE users SET name = ?, role = ?, permissions_json = ?, disabled = 0, updated_at = ? WHERE id = ?")
              .bind(body.name.trim(), role, perms, now, existing.id)
              .run();
            const updated = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(existing.id).first<UserRow>();
            return json(formatUserOut(updated!), 200, request, env, requestId);
          }
          const sid = crypto.randomUUID();
          await env.DB.prepare(
            `INSERT INTO users (id, firebase_uid, name, email, phone, role, permissions_json, email_verified, referral_code, wallet_balance, first_paid_order_done, account_status, disabled, created_at, updated_at)
             VALUES (?, NULL, ?, ?, '', ?, ?, 0, ?, 0, 0, 'active', 0, ?, ?)`
          )
            .bind(sid, body.name.trim(), email, role, perms, genReferralCode(body.name), now, now)
            .run();
          const created = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(sid).first<UserRow>();
          return json(formatUserOut(created!), 200, request, env, requestId);
        }

        const adminStaffPatch = path.match(/^\/api\/admin\/staff\/([^/]+)$/);
        if (adminStaffPatch && method === "PATCH") {
          requireAdmin(user, "manage_staff");
          const sid = adminStaffPatch[1];
          const body = await readBody<{ role?: string; permissions?: string[]; disabled?: boolean }>(request);
          const target = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(sid).first<UserRow>();
          if (!target) throw new HttpError(404, "Staff member not found");
          await env.DB.prepare(
            "UPDATE users SET role = ?, permissions_json = ?, disabled = ?, updated_at = ? WHERE id = ?"
          )
            .bind(
              body.role || target.role,
              body.permissions ? JSON.stringify(body.permissions) : (target.permissions_json || "[]"),
              body.disabled !== undefined ? (body.disabled ? 1 : 0) : target.disabled,
              new Date().toISOString(),
              sid
            )
            .run();
          const updated = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(sid).first<UserRow>();
          return json(formatUserOut(updated!), 200, request, env, requestId);
        }

        if (path === "/api/admin/consultations" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM consultations ORDER BY created_at DESC LIMIT 100").all();
          return json(rows.results || [], 200, request, env, requestId);
        }

        const adminConsultPatch = path.match(/^\/api\/admin\/consultations\/([^/]+)$/);
        if (adminConsultPatch && method === "PATCH") {
          const cid = adminConsultPatch[1];
          const body = await readBody<{ status: string }>(request);
          await env.DB.prepare("UPDATE consultations SET status = ?, updated_at = ? WHERE id = ?")
            .bind(body.status || "contacted", new Date().toISOString(), cid)
            .run();
          return json({ status: "ok" }, 200, request, env, requestId);
        }

        if (path === "/api/admin/experts" && method === "GET") {
          const rows = await env.DB.prepare("SELECT * FROM experts LIMIT 100").all();
          return json(rows.results || [], 200, request, env, requestId);
        }

        if (path === "/api/admin/experts" && method === "POST") {
          const body = await readBody<{ name: string; role: string; specialization: string; email?: string; phone?: string; bio?: string }>(request);
          const eid = crypto.randomUUID();
          const now = new Date().toISOString();
          await env.DB.prepare(
            "INSERT INTO experts (id, name, role, specialization, email, phone, bio, available, rating, orders_completed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 4.8, 0, ?)"
          )
            .bind(eid, body.name, body.role, body.specialization, body.email || "", body.phone || "", body.bio || "", now)
            .run();
          const created = await env.DB.prepare("SELECT * FROM experts WHERE id = ?").bind(eid).first();
          return json(created, 200, request, env, requestId);
        }

        const adminExpertId = path.match(/^\/api\/admin\/experts\/([^/]+)$/);
        if (adminExpertId) {
          const eid = adminExpertId[1];
          if (method === "PATCH") {
            const body = await readBody<Record<string, unknown>>(request);
            if (body.available !== undefined) {
              await env.DB.prepare("UPDATE experts SET available = ?, updated_at = ? WHERE id = ?")
                .bind(body.available ? 1 : 0, new Date().toISOString(), eid)
                .run();
            }
            const updated = await env.DB.prepare("SELECT * FROM experts WHERE id = ?").bind(eid).first();
            return json(updated, 200, request, env, requestId);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM experts WHERE id = ?").bind(eid).run();
            return json({ status: "deleted" }, 200, request, env, requestId);
          }
        }

        if (path === "/api/admin/services" && method === "POST") {
          await ensureSeeded(env);
          const body = await readBody<Record<string, unknown>>(request);
          const sid = crypto.randomUUID();
          const now = new Date().toISOString();
          await env.DB.prepare(
            `INSERT INTO services (id, slug, category, name, short_desc, description, price, original_price, timeline, inclusions_json, documents_required_json, faqs_json, icon, image_url, featured, popular, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
            .bind(
              sid,
              String(body.slug),
              String(body.category),
              String(body.name),
              String(body.short_desc || ""),
              String(body.description || ""),
              Number(body.price || 0),
              Number(body.original_price || 0),
              String(body.timeline || ""),
              JSON.stringify(body.inclusions || []),
              JSON.stringify(body.documents_required || []),
              JSON.stringify(body.faqs || []),
              String(body.icon || "FileText"),
              String(body.image_url || ""),
              body.featured ? 1 : 0,
              body.popular ? 1 : 0,
              now
            )
            .run();
          const created = await env.DB.prepare("SELECT * FROM services WHERE id = ?").bind(sid).first<Record<string, unknown>>();
          return json(formatServiceRow(created!), 200, request, env, requestId);
        }

        const adminServiceSlug = path.match(/^\/api\/admin\/services\/([^/]+)$/);
        if (adminServiceSlug) {
          const slug = decodeURIComponent(adminServiceSlug[1]);
          if (method === "PATCH") {
            const body = await readBody<Record<string, unknown>>(request);
            const existing = await env.DB.prepare("SELECT * FROM services WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
            if (!existing) throw new HttpError(404, "Service not found");
            await env.DB.prepare(
              `UPDATE services SET
                category = ?, name = ?, short_desc = ?, description = ?,
                price = ?, original_price = ?, timeline = ?,
                inclusions_json = ?, documents_required_json = ?, faqs_json = ?,
                icon = ?, image_url = ?, featured = ?, popular = ?
               WHERE slug = ?`
            )
              .bind(
                body.category !== undefined ? String(body.category) : existing.category,
                body.name !== undefined ? String(body.name) : existing.name,
                body.short_desc !== undefined ? String(body.short_desc) : existing.short_desc,
                body.description !== undefined ? String(body.description) : existing.description,
                body.price !== undefined ? Number(body.price) : existing.price,
                body.original_price !== undefined ? Number(body.original_price) : existing.original_price,
                body.timeline !== undefined ? String(body.timeline) : existing.timeline,
                body.inclusions !== undefined ? JSON.stringify(body.inclusions) : existing.inclusions_json,
                body.documents_required !== undefined ? JSON.stringify(body.documents_required) : existing.documents_required_json,
                body.faqs !== undefined ? JSON.stringify(body.faqs) : existing.faqs_json,
                body.icon !== undefined ? String(body.icon) : existing.icon,
                body.image_url !== undefined ? String(body.image_url) : (existing.image_url || ""),
                body.featured !== undefined ? (body.featured ? 1 : 0) : existing.featured,
                body.popular !== undefined ? (body.popular ? 1 : 0) : existing.popular,
                slug
              )
              .run();
            const updated = await env.DB.prepare("SELECT * FROM services WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
            return json(formatServiceRow(updated!), 200, request, env, requestId);
          }
          if (method === "DELETE") {
            await env.DB.prepare("DELETE FROM services WHERE slug = ?").bind(slug).run();
            return json({ status: "deleted" }, 200, request, env, requestId);
          }
        }

        if (path === "/api/admin/analytics" && method === "GET") {
          const topRows = await env.DB.prepare(
            "SELECT service_name as name, COUNT(*) as count, COALESCE(SUM(amount), 0) as revenue FROM orders WHERE payment_status = 'paid' GROUP BY service_name ORDER BY revenue DESC LIMIT 5"
          ).all();
          const catRows = await env.DB.prepare(
            "SELECT s.category as category, COUNT(*) as count FROM orders o JOIN services s ON o.service_slug = s.slug GROUP BY s.category"
          ).all();
          const leadsTotal = await env.DB.prepare("SELECT COUNT(*) as c FROM consultations").first<{ c: number }>();
          const leadsNew = await env.DB.prepare("SELECT COUNT(*) as c FROM consultations WHERE status = 'new'").first<{ c: number }>();
          return json(
            {
              revenue_7d: [],
              top_services: topRows.results || [],
              by_category: catRows.results || [],
              leads_total: leadsTotal?.c || 0,
              leads_new: leadsNew?.c || 0,
            },
            200,
            request,
            env,
            requestId
          );
        }
      }

      throw new HttpError(404, "Endpoint not found");
    } catch (err) {
      if (err instanceof HttpError) {
        return json({ detail: err.message }, err.status, request, env, requestId);
      }
      return json({ detail: "Internal server error" }, 500, request, env, requestId);
    }
  },
};
