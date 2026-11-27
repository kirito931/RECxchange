import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { mqttWorker } from './ingestion/mqttWorker.js';
import { apiRouter } from './routes/api.js';
import { store } from './storage/store.js';

export const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

// Đồng bộ trạng thái từ Supabase PostgreSQL (nếu đã cấu hình SUPABASE_URL) trước mỗi request
app.use('/api/v1', async (_req, _res, next) => {
  try {
    await store.ensureInitialized();
    next();
  } catch (err) {
    console.error('[Store] Lỗi đồng bộ Supabase:', err);
    next();
  }
});

app.use('/api/v1', apiRouter);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'RECxchange API v2.0 (Vercel + Supabase)',
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    service: 'RECxchange Backend API v2.0',
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
  });
});
