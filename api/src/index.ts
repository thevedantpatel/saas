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
    service: 'nagpur-interior-saas-api',
    supabaseConfigured: Boolean(
      process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
    ),
    llmProvider: process.env.LLM_PROVIDER || 'groq',
    timestamp: new Date().toISOString(),
  });
});

app.use('/onboarding', onboardingRouter);
app.use('/settings', settingsRouter);
app.use('/stock', stockRouter);
app.use('/whatsapp', whatsappRouter);
app.use('/orders', ordersRouter);
app.use('/returns', returnsRouter);
app.use('/exports', exportsRouter);

app.listen(port, () => {
  console.log(`API running on port ${port}`);
});
