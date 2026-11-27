import mqtt, { type MqttClient } from 'mqtt';
import { env, isMqttConfigured } from '../config/env.js';
import { processIncomingTelemetry } from './telemetryService.js';

export type MqttStatus = 'unconfigured' | 'connecting' | 'connected' | 'error';

class MqttIngestionWorker {
  private client: MqttClient | null = null;
  private status: MqttStatus = isMqttConfigured ? 'connecting' : 'unconfigured';
  private lastError: string | null = null;
  private messagesProcessed = 0;

  public start() {
    if (!isMqttConfigured) {
      this.status = 'unconfigured';
      console.log('[MQTT] Chưa cấu hình MQTT_BROKER_URL — đang dùng kênh HTTP POST & Simulator.');
      return;
    }

    this.status = 'connecting';
    this.client = mqtt.connect(env.MQTT_BROKER_URL, {
      username: env.MQTT_USERNAME || undefined,
      password: env.MQTT_PASSWORD || undefined,
      reconnectPeriod: 5000,
      keepalive: 60,
      rejectUnauthorized: true,
    });

    this.client.on('connect', () => {
      this.status = 'connected';
      this.lastError = null;
      console.log(`[MQTT] Đã kết nối TLS tới ${env.MQTT_BROKER_URL}`);
      this.client?.subscribe(env.MQTT_TOPIC_FILTER, { qos: 1 }, (err) => {
        if (err) {
          console.error('[MQTT] Lỗi subscribe topic:', err.message);
        } else {
          console.log(`[MQTT] Đang lắng nghe topic: ${env.MQTT_TOPIC_FILTER} (QoS 1)`);
        }
      });
    });

    this.client.on('message', (_topic, payloadBuf) => {
      void (async () => {
        try {
          const json = JSON.parse(payloadBuf.toString('utf8'));
          const res = await processIncomingTelemetry(json, 'mqtt_tls');
          this.messagesProcessed++;
          console.log(
            `[MQTT] Nhận gói seq=${res.log.seq} dev=${res.log.dev_id} -> ${res.accepted ? 'HỢP LỆ' : 'TỪ CHỐI: ' + res.log.reject_reason}`
          );
        } catch (err) {
          console.error('[MQTT] Lỗi parse gói tin:', err instanceof Error ? err.message : err);
        }
      })();
    });

    this.client.on('error', (err) => {
      this.status = 'error';
      this.lastError = err.message;
      console.error('[MQTT] Lỗi kết nối:', err.message);
    });
  }

  public getStatus() {
    return {
      status: this.status,
      broker_configured: isMqttConfigured,
      topic_filter: env.MQTT_TOPIC_FILTER,
      messages_processed: this.messagesProcessed,
      last_error: this.lastError,
    };
  }

  public stop() {
    this.client?.end(true);
  }
}

export const mqttWorker = new MqttIngestionWorker();
