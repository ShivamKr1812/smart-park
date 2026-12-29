// Centralized configuration for AI Monitoring.
// Flip DEMO_MODE to false (or set REACT_APP_AI_MONITORING_DEMO_MODE=false)
// to switch the dashboard from demo data to live PostgreSQL backend data.
const envOverride = process.env.REACT_APP_AI_MONITORING_DEMO_MODE;

export const DEMO_MODE = envOverride !== undefined ? envOverride !== 'false' : true;

export const MONITORING_CONFIG = {
  demoMode: DEMO_MODE,
  // Future WebSocket endpoint placeholder (no connection opened until WS is enabled on backend)
  websocketUrl: process.env.REACT_APP_WS_URL || '',
  enableRealtimeSocket: false,
  activityPageSize: 6
};
