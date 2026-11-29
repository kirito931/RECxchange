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
    service: 'RECxchange Backend API v3.7',
    storage_mode: store.getStorageMode(),
    mqtt: mqttWorker.getStatus(),
  });
});

// Middleware xử lý lỗi toàn cục (chặn treo request hoặc lộ stack trace khi Supabase quá tải tạm thời)
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const msg = err instanceof Error ? err.message : 'Lỗi kết nối cơ sở dữ liệu tạm thời.';
    console.error('[API Error]', msg);
    if (!res.headersSent) {
      res.status(503).json({
        error: msg.startsWith('[Supabase:')
          ? 'Hệ thống cơ sở dữ liệu đang bận tạm thời. Vui lòng thử lại sau ít giây.'
          : msg,
      });
    }
  }
);
