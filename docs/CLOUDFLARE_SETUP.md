# Cloudflare Setup Guide

## Worker (`zolvit-api-gateway`)
Location: `cloudflare/worker/`
- `wrangler.toml` defines `development`, `staging`, and `production` (`api.wadhwaniassociates.in/*`) environments.
- Create KV namespace for distributed rate limiting:
  `wrangler kv namespace create ZOLVIT_CACHE`
- Update `wrangler.toml` with the returned namespace ID and deploy:
  `npm run deploy:staging` / `npm run deploy:production`

## R2 Private Document Storage
- Create private bucket: `wrangler r2 bucket create zolvit-private-docs`
- Generate R2 S3 API credentials and set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT` in backend secrets.
- Bucket remains completely private; all uploads/downloads use backend-authorized presigned URLs (300s TTL).
