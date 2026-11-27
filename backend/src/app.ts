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

// Mỗi route tự gọi sync cần thiết 1 lần (tránh double-fetch làm chậm phản hồi trên Vercel)
app.use('/api/v1', apiRouter);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'RECxchange API v2.2 (Vercel + Supabase)',
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
  });
});

app.get('/', (_req, res) => {
  res.json({
    service: 'RECxchange Backend API v2.2',
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
  });
});
