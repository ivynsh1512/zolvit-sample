"""Centralized, validated environment configuration for Zolvit backend."""
from __future__ import annotations

import os
from pathlib import Path
from typing import List
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")


def _parse_csv(val: str) -> List[str]:
    return [item.strip() for item in val.split(",") if item.strip()]


class Settings:
    """Application settings loaded from environment variables."""

    def __init__(self) -> None:
        self.ENVIRONMENT: str = os.environ.get("ENVIRONMENT", "development").lower()
        self.IS_PRODUCTION: bool = self.ENVIRONMENT == "production"

        # MongoDB
        self.MONGO_URL: str = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
        self.DB_NAME: str = os.environ.get("DB_NAME", "zolvit_db")
        self.MONGO_MAX_POOL_SIZE: int = int(os.environ.get("MONGO_MAX_POOL_SIZE", "50"))
        self.MONGO_MIN_POOL_SIZE: int = int(os.environ.get("MONGO_MIN_POOL_SIZE", "5"))
        self.MONGO_SERVER_SELECTION_TIMEOUT_MS: int = int(
            os.environ.get("MONGO_SERVER_SELECTION_TIMEOUT_MS", "5000")
        )
        self.MONGO_CONNECT_TIMEOUT_MS: int = int(
            os.environ.get("MONGO_CONNECT_TIMEOUT_MS", "5000")
        )

        # Firebase (exact project: wadhwani-assosiates)
        self.FIREBASE_PROJECT_ID: str = os.environ.get(
            "FIREBASE_PROJECT_ID", "wadhwani-assosiates"
        )
        self.FIREBASE_SERVICE_ACCOUNT_JSON: str = os.environ.get(
            "FIREBASE_SERVICE_ACCOUNT_JSON", ""
        )
        self.ADMIN_BOOTSTRAP_UID: str = os.environ.get("ADMIN_BOOTSTRAP_UID", "")
        self.ADMIN_BOOTSTRAP_SECRET: str = os.environ.get("ADMIN_BOOTSTRAP_SECRET", "")

        # Resend Email
        self.RESEND_API_KEY: str = os.environ.get("RESEND_API_KEY", "")
        self.RESEND_FROM: str = os.environ.get(
            "RESEND_FROM", "Zolvit <no-reply@wadhwaniassociates.in>"
        )
        self.RESEND_SUPPORT_FROM: str = os.environ.get(
            "RESEND_SUPPORT_FROM", "Support <support@wadhwaniassociates.in>"
        )
        self.RESEND_NOTIFICATIONS_FROM: str = os.environ.get(
            "RESEND_NOTIFICATIONS_FROM", "Notifications <notifications@wadhwaniassociates.in>"
        )
        self.RESEND_ACCOUNTS_FROM: str = os.environ.get(
            "RESEND_ACCOUNTS_FROM", "Accounts <accounts@wadhwaniassociates.in>"
        )
        self.RESEND_REPLY_TO: str = os.environ.get(
            "RESEND_REPLY_TO", "support@wadhwaniassociates.in"
        )
        self.RESEND_WEBHOOK_SECRET: str = os.environ.get("RESEND_WEBHOOK_SECRET", "")

        # Razorpay
        self.RAZORPAY_KEY_ID: str = os.environ.get("RAZORPAY_KEY_ID", "")
        self.RAZORPAY_KEY_SECRET: str = os.environ.get("RAZORPAY_KEY_SECRET", "")
        self.RAZORPAY_WEBHOOK_SECRET: str = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "")

        # Cloudflare R2
        self.R2_ACCOUNT_ID: str = os.environ.get("R2_ACCOUNT_ID", "")
        self.R2_ACCESS_KEY_ID: str = os.environ.get("R2_ACCESS_KEY_ID", "")
        self.R2_SECRET_ACCESS_KEY: str = os.environ.get("R2_SECRET_ACCESS_KEY", "")
        self.R2_BUCKET_NAME: str = os.environ.get("R2_BUCKET_NAME", "")
        self.R2_ENDPOINT: str = os.environ.get("R2_ENDPOINT", "")

        # URLs & CORS
        self.FRONTEND_URL: str = os.environ.get(
            "FRONTEND_URL", "https://wadhwaniassociates.in"
        ).rstrip("/")
        self.API_BASE_URL: str = os.environ.get(
            "API_BASE_URL", "https://api.wadhwaniassociates.in"
        ).rstrip("/")
        default_origins = (
            "https://wadhwaniassociates.in,https://www.wadhwaniassociates.in"
            if self.IS_PRODUCTION
            else "http://localhost:8081,http://localhost:19006,http://localhost:3000,https://wadhwaniassociates.in"
        )
        self.ALLOWED_ORIGINS: List[str] = _parse_csv(
            os.environ.get("ALLOWED_ORIGINS", default_origins)
        )

        # Business / Invoice configuration (no fictional defaults)
        self.COMPANY_NAME: str = os.environ.get("COMPANY_NAME", "Wadhwani Associates")
        self.COMPANY_ADDRESS: str = os.environ.get("COMPANY_ADDRESS", "")
        self.COMPANY_GSTIN: str = os.environ.get("COMPANY_GSTIN", "")
        self.COMPANY_EMAIL: str = os.environ.get(
            "COMPANY_EMAIL", "accounts@wadhwaniassociates.in"
        )
        self.COMPANY_PHONE: str = os.environ.get("COMPANY_PHONE", "")
        self.GST_RATE_PERCENT: float = float(os.environ.get("GST_RATE_PERCENT", "0"))

        # Rate limiting
        self.RATE_LIMIT_REQUESTS: int = int(os.environ.get("RATE_LIMIT_REQUESTS", "120"))
        self.RATE_LIMIT_WINDOW_SECONDS: int = int(
            os.environ.get("RATE_LIMIT_WINDOW_SECONDS", "60")
        )

    def validate_startup(self) -> List[str]:
        """Validate mandatory configuration on startup; return warnings in non-prod."""
        warnings: List[str] = []
        if not os.environ.get("MONGO_URL"):
            if self.IS_PRODUCTION:
                raise RuntimeError("MONGO_URL must be set in production")
            warnings.append("MONGO_URL not set; using localhost fallback")

        if self.FIREBASE_PROJECT_ID != "wadhwani-assosiates":
            raise RuntimeError(
                f"FIREBASE_PROJECT_ID must be 'wadhwani-assosiates', got '{self.FIREBASE_PROJECT_ID}'"
            )

        if self.IS_PRODUCTION:
            required = {
                "FIREBASE_SERVICE_ACCOUNT_JSON": self.FIREBASE_SERVICE_ACCOUNT_JSON,
                "RESEND_API_KEY": self.RESEND_API_KEY,
                "RAZORPAY_KEY_ID": self.RAZORPAY_KEY_ID,
                "RAZORPAY_KEY_SECRET": self.RAZORPAY_KEY_SECRET,
                "RAZORPAY_WEBHOOK_SECRET": self.RAZORPAY_WEBHOOK_SECRET,
            }
            missing = [k for k, v in required.items() if not v]
            if missing:
                raise RuntimeError(
                    f"Missing required production environment variables: {', '.join(missing)}"
                )
            if "onboarding@resend.dev" in self.RESEND_FROM:
                raise RuntimeError("RESEND_FROM cannot use onboarding@resend.dev in production")
            if "*" in self.ALLOWED_ORIGINS:
                raise RuntimeError("ALLOWED_ORIGINS cannot contain '*' in production")

        return warnings


settings = Settings()
