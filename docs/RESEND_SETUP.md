# Resend Email Automation Setup

- **Sending Domain:** `wadhwaniassociates.in`
- **Sender Identities:**
  - `Zolvit <no-reply@wadhwaniassociates.in>`
  - `Support <support@wadhwaniassociates.in>`
  - `Notifications <notifications@wadhwaniassociates.in>`
  - `Accounts <accounts@wadhwaniassociates.in>`

## Required Steps Before Production Sending
1. Add `wadhwaniassociates.in` in Resend Dashboard and add the provided **SPF**, **DKIM**, and **DMARC** DNS records in Cloudflare DNS (ensure only one SPF TXT record exists and preserve existing MX records).
2. Confirm domain status shows **Verified** in Resend before switching `ENVIRONMENT=production`.
3. Configure `RESEND_API_KEY` and `RESEND_WEBHOOK_SECRET` in backend environment secrets.
4. Point Resend webhook endpoint to `https://api.wadhwaniassociates.in/api/webhooks/resend` for `email.sent`, `email.delivered`, `email.delivery_delayed`, `email.bounced`, and `email.complained`.
