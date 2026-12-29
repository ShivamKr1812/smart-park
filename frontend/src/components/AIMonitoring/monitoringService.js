import { DEMO_MODE, MONITORING_CONFIG } from './monitoringConfig';
import { fetchDemoMonitoringData } from './demoProvider';
import { fetchLiveMonitoringData } from './liveProvider';

/**
 * Centralized AI Monitoring repository service.
 * UI components consume only this service and never branch on DEMO_MODE themselves.
 */
export const monitoringService = {
  isDemoMode() {
    return DEMO_MODE;
  },

  async getSnapshot() {
    if (DEMO_MODE) {
      return fetchDemoMonitoringData();
    }
    return fetchLiveMonitoringData();
  },

  /**
   * Real-time update subscription abstraction.
   * Ready for future WebSocket integration without opening duplicate connections today.
   */
  subscribeToUpdates(onUpdate) {
    if (
      DEMO_MODE ||
      !MONITORING_CONFIG.enableRealtimeSocket ||
      !MONITORING_CONFIG.websocketUrl
    ) {
      return () => {};
    }

    // Future WebSocket integration point:
    // const ws = new WebSocket(MONITORING_CONFIG.websocketUrl);
    // ws.onmessage = (event) => onUpdate(JSON.parse(event.data));
    // return () => ws.close();
    void onUpdate;
    return () => {};
  }
};
