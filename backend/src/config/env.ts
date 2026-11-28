import dotenv from 'dotenv';
dotenv.config();

export const env = {
  PORT: Number(process.env.PORT || 4000),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  SUPABASE_URL: process.env.SUPABASE_URL?.trim() || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '',
  MQTT_BROKER_URL: process.env.MQTT_BROKER_URL?.trim() || '',
  MQTT_USERNAME: process.env.MQTT_USERNAME?.trim() || '',
  MQTT_PASSWORD: process.env.MQTT_PASSWORD?.trim() || '',
  MQTT_TOPIC_FILTER: process.env.MQTT_TOPIC_FILTER?.trim() || 'recxchange/+/+/telemetry',
  MISMATCH_THRESHOLD_PCT: Number(process.env.MISMATCH_THRESHOLD_PCT || 5),
  GRID_EMISSION_FACTOR: Number(process.env.GRID_EMISSION_FACTOR_TCO2_PER_MWH || 0.681),
  CLOCK_DRIFT_WARN_SEC: Number(process.env.CLOCK_DRIFT_WARN_SEC || 60),
  ENABLE_DEMO_RESET: process.env.ENABLE_DEMO_RESET !== 'false',
};

export const isSupabaseConfigured = Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
export const isMqttConfigured = Boolean(env.MQTT_BROKER_URL);
