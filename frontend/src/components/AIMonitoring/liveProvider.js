import { api } from '../../api';

export async function fetchLiveMonitoringData() {
  const res = await api.getOwnerAiMonitoring();
  return res.data;
}
