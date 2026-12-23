"""Personalized, responsive HTML and plain-text email templates for all 25 Zolvit events."""
from __future__ import annotations

import html
import re
from dataclasses import dataclass
from typing import Any, Dict, Optional

from config import settings


@dataclass
class RenderedEmail:
    subject: str
    html: str
    text: str
    sender: str


def extract_first_name(full_name: Optional[str]) -> str:
    """Extract the first meaningful name component safely; never invent names."""
    if not full_name or not isinstance(full_name, str):
        return "there"
    cleaned = re.sub(r"\s+", " ", full_name).strip()
    if not cleaned:
        return "there"
    first = cleaned.split(" ", 1)[0]
    # Strip trailing punctuation if any
    first = first.strip(",.;:-")
    return first if first else "there"


def _esc(val: Any) -> str:
    return html.escape(str(val if val is not None else ""))


def _wrap_html(title: str, greeting: str, paragraphs: list[str], cta_label: str = "", cta_url: str = "") -> str:
    body_parts = "".join(
        f"<p style='margin:0 0 14px;color:#27272a;font-size:15px;line-height:1.6'>{p}</p>"
        for p in paragraphs
    )
    cta_html = ""
    if cta_label and cta_url:
        cta_html = (
            f"<div style='margin:24px 0'>"
            f"<a href='{_esc(cta_url)}' style='display:inline-block;background:#059669;color:#ffffff;"
            f"text-decoration:none;font-weight:700;font-size:14px;padding:12px 22px;border-radius:8px'>"
            f"{_esc(cta_label)}</a></div>"
        )
    return f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden">
        <tr>
          <td style="padding:20px 24px;background:#09090b;color:#ffffff">
            <span style="font-size:18px;font-weight:800;letter-spacing:-0.3px">Zolvit</span>
            <span style="font-size:12px;color:#a1a1aa;margin-left:8px">Wadhwani Associates</span>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 24px">
            <h1 style="margin:0 0 16px;font-size:20px;color:#09090b">{_esc(title)}</h1>
            <p style="margin:0 0 14px;color:#09090b;font-size:15px;font-weight:600">{_esc(greeting)}</p>
            {body_parts}
            {cta_html}
            <hr style="border:none;border-top:1px solid #e4e4e7;margin:24px 0 16px">
            <p style="margin:0;font-size:12px;color:#71717a">
              Need help? Reply to <a href="mailto:{_esc(settings.RESEND_REPLY_TO)}" style="color:#059669">{_esc(settings.RESEND_REPLY_TO)}</a>
              or visit <a href="{_esc(settings.FRONTEND_URL)}" style="color:#059669">{_esc(settings.FRONTEND_URL)}</a>.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>"""


def _wrap_text(greeting: str, paragraphs: list[str], cta_label: str = "", cta_url: str = "") -> str:
    lines = [greeting, ""]
    lines.extend(paragraphs)
    if cta_label and cta_url:
        lines.extend(["", f"{cta_label}: {cta_url}"])
    lines.extend(["", f"Support: {settings.RESEND_REPLY_TO}", f"— Zolvit ({settings.COMPANY_NAME})"])
    return "\n".join(lines)


TEMPLATE_SPECS: Dict[str, Dict[str, Any]] = {
    "welcome": {
        "sender": "default",
        "subject": "Welcome to Zolvit",
        "title": "Welcome to Zolvit",
        "lines": lambda d: [
            "Your account is ready. You can now browse tax, GST, incorporation, and compliance services.",
            f"Your personal referral code is <strong>{_esc(d.get('referral_code', '—'))}</strong>. Share it with friends to earn wallet credits.",
        ],
        "text_lines": lambda d: [
            "Your account is ready. You can now browse tax, GST, incorporation, and compliance services.",
            f"Your personal referral code is {d.get('referral_code', '—')}. Share it with friends to earn wallet credits.",
        ],
        "cta": ("Open Zolvit", lambda d: settings.FRONTEND_URL),
    },
    "registration": {
        "sender": "accounts",
        "subject": "Your Zolvit account has been created",
        "title": "Account Created",
        "lines": lambda d: [
            "Thank you for registering with Zolvit.",
            "Please verify your email address so you can receive order updates, invoices, and secure document alerts.",
        ],
        "text_lines": lambda d: [
            "Thank you for registering with Zolvit.",
            "Please verify your email address to receive order updates and invoices.",
        ],
        "cta": ("Go to Dashboard", lambda d: settings.FRONTEND_URL),
    },
    "email_verification": {
        "sender": "accounts",
        "subject": "Verify your email address for Zolvit",
        "title": "Verify Your Email",
        "lines": lambda d: [
            "Click the button below to verify your email address and activate full access to your Zolvit account.",
            "If you did not create this account, you can safely ignore this email.",
        ],
        "text_lines": lambda d: [
            "Use the link below to verify your email address for Zolvit.",
            "If you did not create this account, you can safely ignore this email.",
        ],
        "cta": ("Verify Email", lambda d: str(d.get("action_url", settings.FRONTEND_URL))),
    },
    "password_reset": {
        "sender": "accounts",
        "subject": "Reset your Zolvit password",
        "title": "Password Reset Request",
        "lines": lambda d: [
            "We received a request to reset the password for your Zolvit account.",
            "Click the button below to choose a new password. If you did not request this, no changes were made.",
        ],
        "text_lines": lambda d: [
            "We received a request to reset your Zolvit password.",
            "Use the link below to choose a new password.",
        ],
        "cta": ("Reset Password", lambda d: str(d.get("action_url", settings.FRONTEND_URL))),
    },
    "new_service_request": {
        "sender": "notifications",
        "subject": "Service request received: {service_name}",
        "title": "Service Request Received",
        "lines": lambda d: [
            f"We received your request for <strong>{_esc(d.get('service_name'))}</strong> (Ref: #{_esc(d.get('order_ref'))}).",
            f"Next step: {_esc(d.get('next_action', 'Upload required documents and complete payment to begin processing.'))}",
        ],
        "text_lines": lambda d: [
            f"We received your request for {d.get('service_name')} (Ref: #{d.get('order_ref')}).",
            f"Next step: {d.get('next_action', 'Upload required documents and complete payment to begin processing.')}",
        ],
        "cta": ("View Request", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "application_received": {
        "sender": "notifications",
        "subject": "Application received: #{order_ref}",
        "title": "Application Received",
        "lines": lambda d: [
            f"Your application for <strong>{_esc(d.get('service_name'))}</strong> has been received.",
            f"Current status: <strong>{_esc(d.get('status', 'Order Placed'))}</strong>.",
        ],
        "text_lines": lambda d: [
            f"Your application for {d.get('service_name')} has been received.",
            f"Current status: {d.get('status', 'Order Placed')}.",
        ],
        "cta": ("Track Application", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "order_created": {
        "sender": "notifications",
        "subject": "Order created: {service_name} (#{order_ref})",
        "title": "Order Created",
        "lines": lambda d: [
            f"Order <strong>#{_esc(d.get('order_ref'))}</strong> for <strong>{_esc(d.get('service_name'))}</strong> has been created.",
            f"Amount payable: <strong>INR {_esc(d.get('amount', 0))}</strong>.",
        ],
        "text_lines": lambda d: [
            f"Order #{d.get('order_ref')} for {d.get('service_name')} has been created.",
            f"Amount payable: INR {d.get('amount', 0)}.",
        ],
        "cta": ("Complete Order", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "payment_initiated": {
        "sender": "accounts",
        "subject": "Payment initiated for Order #{order_ref}",
        "title": "Payment Initiated",
        "lines": lambda d: [
            f"A payment of <strong>INR {_esc(d.get('amount', 0))}</strong> was initiated for <strong>{_esc(d.get('service_name'))}</strong> (#{_esc(d.get('order_ref'))}).",
            "If you did not complete checkout, you can resume payment anytime from your order screen.",
        ],
        "text_lines": lambda d: [
            f"A payment of INR {d.get('amount', 0)} was initiated for {d.get('service_name')} (#{d.get('order_ref')}).",
        ],
        "cta": ("View Order", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "payment_successful": {
        "sender": "accounts",
        "subject": "Payment confirmed: {service_name} (#{order_ref})",
        "title": "Payment Successful",
        "lines": lambda d: [
            f"We received your payment of <strong>INR {_esc(d.get('amount', 0))}</strong> for <strong>{_esc(d.get('service_name'))}</strong>.",
            f"Order reference: <strong>#{_esc(d.get('order_ref'))}</strong><br>Payment reference: <strong>{_esc(d.get('payment_id', '—'))}</strong>",
        ],
        "text_lines": lambda d: [
            f"Payment of INR {d.get('amount', 0)} confirmed for {d.get('service_name')}.",
            f"Order reference: #{d.get('order_ref')} | Payment ID: {d.get('payment_id', '—')}",
        ],
        "cta": ("View Order & Invoice", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "payment_failed": {
        "sender": "accounts",
        "subject": "Payment failed for Order #{order_ref}",
        "title": "Payment Failed",
        "lines": lambda d: [
            f"Your payment attempt of <strong>INR {_esc(d.get('amount', 0))}</strong> for <strong>{_esc(d.get('service_name'))}</strong> did not complete.",
            f"Reason: {_esc(d.get('reason', 'The payment was declined or cancelled.'))}",
        ],
        "text_lines": lambda d: [
            f"Your payment attempt of INR {d.get('amount', 0)} for {d.get('service_name')} did not complete.",
            f"Reason: {d.get('reason', 'The payment was declined or cancelled.')}",
        ],
        "cta": ("Retry Payment", lambda d: f"{settings.FRONTEND_URL}/checkout/{d.get('order_id', '')}"),
    },
    "invoice_generated": {
        "sender": "accounts",
        "subject": "Invoice {invoice_no} for {service_name}",
        "title": "Invoice Ready",
        "lines": lambda d: [
            f"Your invoice <strong>{_esc(d.get('invoice_no'))}</strong> for <strong>{_esc(d.get('service_name'))}</strong> (INR {_esc(d.get('amount', 0))}) is ready.",
        ],
        "text_lines": lambda d: [
            f"Your invoice {d.get('invoice_no')} for {d.get('service_name')} (INR {d.get('amount', 0)}) is ready.",
        ],
        "cta": ("View Invoice", lambda d: f"{settings.FRONTEND_URL}/invoice/{d.get('order_id', '')}"),
    },
    "expert_assigned": {
        "sender": "notifications",
        "subject": "Expert assigned to Order #{order_ref}",
        "title": "Dedicated Expert Assigned",
        "lines": lambda d: [
            f"<strong>{_esc(d.get('expert_name'))}</strong> ({_esc(d.get('expert_role', 'Specialist'))}) has been assigned to your <strong>{_esc(d.get('service_name'))}</strong> order (#{_esc(d.get('order_ref'))}).",
            "You can message your expert directly inside the order chat.",
        ],
        "text_lines": lambda d: [
            f"{d.get('expert_name')} ({d.get('expert_role', 'Specialist')}) has been assigned to {d.get('service_name')} (#{d.get('order_ref')}).",
        ],
        "cta": ("Open Order Chat", lambda d: f"{settings.FRONTEND_URL}/chat/{d.get('order_id', '')}"),
    },
    "processing_started": {
        "sender": "notifications",
        "subject": "Processing started: #{order_ref}",
        "title": "Processing Started",
        "lines": lambda d: [
            f"Our team has started processing your <strong>{_esc(d.get('service_name'))}</strong> application (#{_esc(d.get('order_ref'))}).",
        ],
        "text_lines": lambda d: [
            f"Processing has started for your {d.get('service_name')} application (#{d.get('order_ref')}).",
        ],
        "cta": ("Track Progress", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "documents_required": {
        "sender": "notifications",
        "subject": "Action required: Upload documents for #{order_ref}",
        "title": "Documents Required",
        "lines": lambda d: [
            f"Additional documents are required for <strong>{_esc(d.get('service_name'))}</strong> (#{_esc(d.get('order_ref'))}).",
            f"Details: {_esc(d.get('note', 'Please upload the pending documents in your order screen.'))}",
        ],
        "text_lines": lambda d: [
            f"Additional documents are required for {d.get('service_name')} (#{d.get('order_ref')}).",
            f"Details: {d.get('note', 'Please upload the pending documents in your order screen.')}",
        ],
        "cta": ("Upload Documents", lambda d: f"{settings.FRONTEND_URL}/upload/{d.get('order_id', '')}"),
    },
    "documents_uploaded": {
        "sender": "notifications",
        "subject": "Documents uploaded for Order #{order_ref}",
        "title": "Documents Uploaded",
        "lines": lambda d: [
            f"We received <strong>{_esc(d.get('document_count', 1))}</strong> document(s) for <strong>{_esc(d.get('service_name'))}</strong> (#{_esc(d.get('order_ref'))}).",
            "Our team will review them shortly.",
        ],
        "text_lines": lambda d: [
            f"We received {d.get('document_count', 1)} document(s) for {d.get('service_name')} (#{d.get('order_ref')}).",
        ],
        "cta": ("View Order", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "status_changed": {
        "sender": "notifications",
        "subject": "Order #{order_ref} update: {status}",
        "title": "Application Status Updated",
        "lines": lambda d: [
            f"Your <strong>{_esc(d.get('service_name'))}</strong> order (#{_esc(d.get('order_ref'))}) moved to <strong>{_esc(d.get('status'))}</strong>.",
            f"Note: {_esc(d.get('note', 'No additional notes.'))}" if d.get("note") else "Open your order to view the updated timeline.",
        ],
        "text_lines": lambda d: [
            f"Your {d.get('service_name')} order (#{d.get('order_ref')}) moved to: {d.get('status')}.",
            f"Note: {d.get('note', '')}" if d.get("note") else "Open your order to view the updated timeline.",
        ],
        "cta": ("View Timeline", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "application_completed": {
        "sender": "notifications",
        "subject": "Completed: {service_name} (#{order_ref})",
        "title": "Application Completed",
        "lines": lambda d: [
            f"Great news! Your <strong>{_esc(d.get('service_name'))}</strong> application (#{_esc(d.get('order_ref'))}) is now <strong>Completed</strong>.",
            "Thank you for choosing Zolvit.",
        ],
        "text_lines": lambda d: [
            f"Your {d.get('service_name')} application (#{d.get('order_ref')}) is now Completed.",
        ],
        "cta": ("View Order", lambda d: f"{settings.FRONTEND_URL}/order/{d.get('order_id', '')}"),
    },
    "consultation_booked": {
        "sender": "support",
        "subject": "Consultation request received",
        "title": "Consultation Request Confirmed",
        "lines": lambda d: [
            f"We received your consultation request regarding <strong>{_esc(d.get('service_interest') or 'Tax & Legal Services')}</strong>.",
            "One of our specialists will contact you shortly.",
        ],
        "text_lines": lambda d: [
            f"We received your consultation request regarding {d.get('service_interest') or 'Tax & Legal Services'}.",
            "One of our specialists will contact you shortly.",
        ],
        "cta": ("Open Zolvit", lambda d: settings.FRONTEND_URL),
    },
    "consultation_reminder": {
        "sender": "support",
        "subject": "Reminder: Your Zolvit consultation",
        "title": "Consultation Reminder",
        "lines": lambda d: [
            f"This is a reminder for your upcoming consultation regarding <strong>{_esc(d.get('service_interest') or 'your inquiry')}</strong>.",
        ],
        "text_lines": lambda d: [
            f"Reminder for your upcoming consultation regarding {d.get('service_interest') or 'your inquiry'}.",
        ],
        "cta": ("View Details", lambda d: settings.FRONTEND_URL),
    },
    "support_received": {
        "sender": "support",
        "subject": "Support ticket #{ticket_ref} received",
        "title": "Support Request Received",
        "lines": lambda d: [
            f"We received your support request (Ticket <strong>#{_esc(d.get('ticket_ref'))}</strong>).",
            "Our support team will respond as soon as possible.",
        ],
        "text_lines": lambda d: [
            f"We received your support request (Ticket #{d.get('ticket_ref')}).",
        ],
        "cta": ("Contact Support", lambda d: f"{settings.FRONTEND_URL}/support"),
    },
    "support_updated": {
        "sender": "support",
        "subject": "Update on support ticket #{ticket_ref}",
        "title": "Support Ticket Updated",
        "lines": lambda d: [
            f"Your support ticket <strong>#{_esc(d.get('ticket_ref'))}</strong> has been updated to <strong>{_esc(d.get('status', 'Updated'))}</strong>.",
            f"Message: {_esc(d.get('note', ''))}" if d.get("note") else "",
        ],
        "text_lines": lambda d: [
            f"Your support ticket #{d.get('ticket_ref')} has been updated to {d.get('status', 'Updated')}.",
        ],
        "cta": ("View Support", lambda d: f"{settings.FRONTEND_URL}/support"),
    },
    "referral_reward": {
        "sender": "accounts",
        "subject": "You earned INR {amount} referral reward",
        "title": "Referral Reward Credited",
        "lines": lambda d: [
            f"<strong>INR {_esc(d.get('amount', 100))}</strong> has been credited to your Zolvit wallet because {_esc(d.get('referee_name', 'your referral'))} completed their first paid order.",
        ],
        "text_lines": lambda d: [
            f"INR {d.get('amount', 100)} has been credited to your Zolvit wallet.",
        ],
        "cta": ("View Wallet", lambda d: f"{settings.FRONTEND_URL}/refer"),
    },
    "wallet_credit": {
        "sender": "accounts",
        "subject": "Wallet credited: INR {amount}",
        "title": "Wallet Credit Added",
        "lines": lambda d: [
            f"<strong>INR {_esc(d.get('amount', 0))}</strong> was added to your Zolvit wallet.",
            f"Reason: {_esc(d.get('reason', 'Account credit'))}",
        ],
        "text_lines": lambda d: [
            f"INR {d.get('amount', 0)} was added to your Zolvit wallet. Reason: {d.get('reason', 'Account credit')}",
        ],
        "cta": ("Open Wallet", lambda d: f"{settings.FRONTEND_URL}/refer"),
    },
    "security_alert": {
        "sender": "accounts",
        "subject": "Security alert for your Zolvit account",
        "title": "Security Alert",
        "lines": lambda d: [
            f"Activity detected on your Zolvit account: <strong>{_esc(d.get('event_summary', 'Account security change'))}</strong>.",
            "If you did not authorize this action, contact support immediately.",
        ],
        "text_lines": lambda d: [
            f"Security activity detected: {d.get('event_summary', 'Account security change')}.",
            "If you did not authorize this action, contact support immediately.",
        ],
        "cta": ("Contact Support", lambda d: f"{settings.FRONTEND_URL}/support"),
    },
    "account_deleted": {
        "sender": "accounts",
        "subject": "Your Zolvit account deletion confirmation",
        "title": "Account Deleted",
        "lines": lambda d: [
            "Your Zolvit account has been deactivated and your active app access has been revoked.",
            "Required legal and tax invoice records are retained only as mandated by applicable law.",
        ],
        "text_lines": lambda d: [
            "Your Zolvit account has been deactivated and active app access revoked.",
        ],
        "cta": ("", lambda d: ""),
    },
}


def _sender_address(kind: str) -> str:
    mapping = {
        "default": settings.RESEND_FROM,
        "support": settings.RESEND_SUPPORT_FROM,
        "notifications": settings.RESEND_NOTIFICATIONS_FROM,
        "accounts": settings.RESEND_ACCOUNTS_FROM,
    }
    return mapping.get(kind, settings.RESEND_FROM)


def render_email(template_key: str, recipient_name: Optional[str], data: Optional[Dict[str, Any]] = None) -> RenderedEmail:
    """Render a personalized HTML + plain-text email for a known template key."""
    if template_key not in TEMPLATE_SPECS:
        raise ValueError(f"Unknown email template: {template_key}")

    spec = TEMPLATE_SPECS[template_key]
    ctx = dict(data or {})
    first_name = extract_first_name(recipient_name)
    greeting = f"Hi {first_name},"

    class _SafeDict(dict):
        def __missing__(self, key: str) -> str:
            return ""

    subject = spec["subject"].format_map(_SafeDict({k: str(v) for k, v in ctx.items()}))
    html_lines = [line for line in spec["lines"](ctx) if line]
    text_lines = [line for line in spec["text_lines"](ctx) if line]
    cta_label, cta_fn = spec["cta"]
    cta_url = cta_fn(ctx) if cta_label else ""

    return RenderedEmail(
        subject=subject,
        html=_wrap_html(spec["title"], greeting, html_lines, cta_label, cta_url),
        text=_wrap_text(greeting, text_lines, cta_label, cta_url),
        sender=_sender_address(spec["sender"]),
    )
