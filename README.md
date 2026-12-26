# Nagpur Building Material Distribution SaaS (v3.0 MVP)

Vertical B2B operations SaaS for interior & building material distributors (tiles, plywood, doors, laminates, glue, tapes).

## Monorepo Structure

```text
/supabase   Complete 12-table PostgreSQL schema, RLS policies, atomic RPCs & Nagpur seed SKUs
/api        Node.js + TypeScript (Express) backend — deployed on Railway
/web        Next.js App Router mobile-first PWA — deployed on Vercel
```

## Quick Deployment

### 1. Supabase (`ap-south-1` Mumbai)
1. Open **SQL Editor** → paste and run `supabase/migrations/001_initial_schema.sql`.
2. (Optional) Paste and run `supabase/seed.sql` for 20 sample Nagpur SKUs.
3. In **Storage**, create 2 **private** buckets: `documents` and `whatsapp-media`.

### 2. Railway (`/api`)
1. **New Project → Deploy from GitHub repo** → select this repo.
2. **Settings → Root Directory**: `api`.
3. **Networking → Generate Domain**.
4. **Variables**: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LLM_PROVIDER=groq`, `GROQ_API_KEY`, `META_WA_VERIFY_TOKEN`, `META_WA_ACCESS_TOKEN`, `META_WA_PHONE_NUMBER_ID`, `META_APP_SECRET`.

### 3. Vercel (`/web`)
1. **Add New → Project** → import this repo.
2. **Root Directory**: `web`.
3. **Environment Variables**: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_API_URL`.
4. Click **Deploy**.

## Local Development

```bash
# Terminal 1 — API
cd api && npm install && npm run dev

# Terminal 2 — Web PWA
cd web && npm install && npm run dev
```
