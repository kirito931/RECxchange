import { app } from './app.js';
import { env } from './config/env.js';
import { mqttWorker } from './ingestion/mqttWorker.js';
import { store } from './storage/store.js';

const server = app.listen(env.PORT, () => {
  console.log(`[RECxchange API] Đang chạy tại http://localhost:${env.PORT}`);
  console.log(`[RECxchange API] Chế độ lưu trữ: ${store.getStorageMode()}`);
  mqttWorker.start();
});

process.on('SIGINT', () => {
  mqttWorker.stop();
  server.close(() => process.exit(0));
});
