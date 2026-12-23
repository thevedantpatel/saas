import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { whatsappRouter } from './routes/whatsapp';
import { ordersRouter } from './routes/orders';
import { returnsRouter } from './routes/returns';
import { exportsRouter } from './routes/exports';

const app = express();
const port = Number(process.env.PORT || 4000);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : '*',
  })
);
app.use(express.json({ limit: '5mb' }));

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

app.use('/whatsapp', whatsappRouter);
app.use('/orders', ordersRouter);
app.use('/returns', returnsRouter);
app.use('/exports', exportsRouter);

app.listen(port, () => {
  console.log(`API running on port ${port}`);
});
