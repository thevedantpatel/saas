import 'dotenv/config';
import express, { Request } from 'express';
import cors from 'cors';
import { whatsappRouter } from './routes/whatsapp';
import { ordersRouter } from './routes/orders';
import { returnsRouter } from './routes/returns';
import { exportsRouter } from './routes/exports';
import { stockRouter } from './routes/stock';
import { onboardingRouter } from './routes/onboarding';
import { settingsRouter } from './routes/settings';
import { accountsRouter } from './routes/accounts';
import { gstRouter } from './routes/gst';
import { khataRouter } from './routes/khata';
import { quotationsRouter } from './routes/quotations';
import { parties360Router } from './routes/parties360';
import { aiRouter } from './routes/ai';
import { reconcileRouter } from './routes/reconcile';
import { phase4Router } from './routes/phase4';
import { resolveGroqModel } from './services/aiParser';

const app = express();
const port = Number(process.env.PORT || 4000);

const allowedOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const clean = origin.replace(/\/$/, '');
      if (
        allowedOrigins.length === 0 ||
        allowedOrigins.includes('*') ||
        allowedOrigins.includes(clean) ||
        clean === 'https://counterslate.in' ||
        clean.endsWith('.counterslate.in') ||
        clean === 'capacitor://localhost' ||
        clean === 'https://localhost' ||
        clean.endsWith('.vercel.app') ||
        clean.startsWith('http://localhost:')
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);
app.use(
  express.json({
    limit: '5mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'counterslate-api',
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    whatsappConfigured: Boolean(
      process.env.META_WA_VERIFY_TOKEN &&
        process.env.META_WA_ACCESS_TOKEN &&
        process.env.META_WA_PHONE_NUMBER_ID
    ),
    llmProvider: process.env.LLM_PROVIDER || 'groq',
    aiKeyConfigured: Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.get('/health/ai', async (_req, res) => {
  const provider = (process.env.LLM_PROVIDER || 'groq').toLowerCase();
  const started = Date.now();

  if (provider === 'groq') {
    const key = process.env.GROQ_API_KEY;
    if (!key) {
      res.status(503).json({ ok: false, provider, error: 'GROQ_API_KEY is not set in Railway Variables' });
      return;
    }
    try {
      const model = await resolveGroqModel(key);
      const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          max_tokens: 8,
          messages: [{ role: 'user', content: 'Reply with OK' }],
        }),
      });
      if (!r.ok) {
        const errText = await r.text();
        res.status(502).json({
          ok: false,
          provider,
          status: r.status,
          error: errText.slice(0, 200),
        });
        return;
      }
      res.json({ ok: true, provider, model, latencyMs: Date.now() - started });
      return;
    } catch (err) {
      res.status(502).json({
        ok: false,
        provider,
        error: err instanceof Error ? err.message : 'Groq request failed',
      });
      return;
    }
  }

  res.json({ ok: Boolean(process.env.GEMINI_API_KEY), provider, latencyMs: Date.now() - started });
});

app.use('/onboarding', onboardingRouter);
app.use('/settings', settingsRouter);
app.use('/stock', stockRouter);
app.use('/whatsapp', whatsappRouter);
app.use('/orders', ordersRouter);
app.use('/returns', returnsRouter);
app.use('/exports', exportsRouter);
app.use('/accounts', accountsRouter);
app.use('/gst', gstRouter);
app.use('/khata', khataRouter);
app.use('/quotations', quotationsRouter);
app.use('/parties', parties360Router);
app.use('/ai', aiRouter);
app.use('/reconcile', reconcileRouter);
app.use('/ops', phase4Router);

app.listen(port, () => {
  console.log(`API running on port ${port}`);
});
