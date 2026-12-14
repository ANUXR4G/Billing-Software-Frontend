# Billing Software — Frontend

Next.js 15 UI for GST invoices, quotations, GST returns, and reports.

## Quick start

```bash
cp .env.example .env.local
npm install
npm run dev
```

App: `http://localhost:3000`  
Requires the backend running (see `Billing-Software-Backend`).

## Env vars

| Variable | Purpose |
|---|---|
| `API_ORIGIN` | Backend base URL for `/api/*` rewrites (server-side) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Optional Razorpay key |
| `NEXT_PUBLIC_API_URL` | Optional direct browser API base (advanced) |

## Production

1. Deploy the backend and set its `CORS_ORIGINS` to this frontend URL.
2. Set `API_ORIGIN` (or your host’s rewrite) to the backend URL.
3. `npm run build && npm start` (or deploy to Vercel).

```bash
API_ORIGIN=https://your-api.example.com npm run build
```
