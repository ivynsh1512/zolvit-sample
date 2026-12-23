import type { Env } from "./types";

export function extractFirstName(fullName?: string | null): string {
  if (!fullName || typeof fullName !== "string") return "there";
  const cleaned = fullName.replace(/\s+/g, " ").trim();
  if (!cleaned) return "there";
  const first = cleaned.split(" ")[0]?.replace(/[,.;:-]+$/g, "") || "";
  return first || "there";
}

function esc(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapHtml(title: string, greeting: string, lines: string[]): string {
  const body = lines
    .map((p) => `<p style="margin:0 0 14px;color:#27272a;font-size:15px;line-height:1.6">${p}</p>`)
    .join("");
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,Segoe UI,sans-serif">
  <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden">
    <div style="padding:18px 24px;background:#09090b;color:#fff;font-weight:800;font-size:18px">Wadhwani LegalPro</div>
    <div style="padding:24px">
      <h2 style="margin:0 0 14px;color:#09090b">${esc(title)}</h2>
      <p style="margin:0 0 14px;font-weight:600;color:#09090b">${esc(greeting)}</p>
      ${body}
    </div>
  </div>
</body></html>`;
}

export async function sendTransactionalEmail(
  env: Env,
  params: {
    templateKey: string;
    toEmail: string;
    recipientName?: string | null;
    businessEventId: string;
    subject: string;
    title: string;
    lines: string[];
  }
): Promise<{ status: string; id: string; providerMessageId?: string | null }> {
  const to = params.toEmail.trim().toLowerCase();
  const idempotencyKey = `${params.templateKey}:${params.businessEventId}:${to}`;
  const existing = await env.DB.prepare(
    "SELECT id, status, provider_message_id FROM email_jobs WHERE idempotency_key = ?"
  )
    .bind(idempotencyKey)
    .first<{ id: string; status: string; provider_message_id: string | null }>();

  if (existing) {
    return { status: existing.status, id: existing.id, providerMessageId: existing.provider_message_id };
  }

  const jobId = crypto.randomUUID();
  const now = new Date().toISOString();
  const fromEmail = env.RESEND_FROM || "Wadhwani LegalPro <onboarding@resend.dev>";
  const greeting = `Hi ${extractFirstName(params.recipientName)},`;
  const html = wrapHtml(params.title, greeting, params.lines);
  const text = [greeting, "", ...params.lines.map((l) => l.replace(/<[^>]+>/g, ""))].join("\n");

  await env.DB.prepare(
    `INSERT INTO email_jobs (id, idempotency_key, template_key, business_event_id, to_email, from_email, subject, status, attempts, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 1, ?, ?)`
  )
    .bind(jobId, idempotencyKey, params.templateKey, params.businessEventId, to, fromEmail, params.subject, now, now)
    .run();

  if (!env.RESEND_API_KEY) {
    await env.DB.prepare(
      "UPDATE email_jobs SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?"
    )
      .bind("RESEND_API_KEY not configured", new Date().toISOString(), jobId)
      .run();
    return { status: "failed", id: jobId };
  }

  try {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [to],
        subject: params.subject,
        html,
        text,
        reply_to: env.RESEND_REPLY_TO || undefined,
      }),
    });
    const data = (await resp.json()) as { id?: string; message?: string };
    if (!resp.ok) {
      throw new Error(data.message || `Resend HTTP ${resp.status}`);
    }
    await env.DB.prepare(
      "UPDATE email_jobs SET status = 'accepted', provider_message_id = ?, updated_at = ? WHERE id = ?"
    )
      .bind(data.id || null, new Date().toISOString(), jobId)
      .run();
    return { status: "accepted", id: jobId, providerMessageId: data.id || null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown Resend error";
    await env.DB.prepare(
      "UPDATE email_jobs SET status = 'failed', last_error = ?, updated_at = ? WHERE id = ?"
    )
      .bind(msg, new Date().toISOString(), jobId)
      .run();
    return { status: "failed", id: jobId };
  }
}
