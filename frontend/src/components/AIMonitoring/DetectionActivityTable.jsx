import React, { useState, useEffect, useMemo } from 'react';
import { Activity, ChevronLeft, ChevronRight } from 'lucide-react';
import { MONITORING_CONFIG } from './monitoringConfig';

function authBadge(status) {
  const s = String(status || '').toLowerCase();
  if (s === 'authorized' || s === 'checked-in' || s === 'completed' || s === 'booked') {
    return 'badge-success';
  }
  if (s === 'unauthorized' || s === 'cancelled') return 'badge-danger';
  return 'badge-warning';
}

export default function DetectionActivityTable({
  activity,
  facilities,
  selectedFacilityId,
  isDemo
}) {
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setFacilityFilter(selectedFacilityId);
    setPage(1);
  }, [selectedFacilityId]);

  const statusOptions = useMemo(() => {
    const set = new Set(activity.map((a) => a.authorizationStatus).filter(Boolean));
    return ['ALL', ...Array.from(set)];
  }, [activity]);

  const filteredRows = useMemo(() => {
    const now = Date.now();
    const query = search.trim().toLowerCase();

    return activity.filter((row) => {
      if (facilityFilter !== 'ALL' && row.facilityId !== facilityFilter) return false;
      if (statusFilter !== 'ALL' && row.authorizationStatus !== statusFilter) return false;

      if (dateFilter !== 'ALL' && row.timestamp) {
        const ts = new Date(row.timestamp).getTime();
        if (dateFilter === 'LAST_HOUR' && now - ts > 60 * 60 * 1000) return false;
        if (dateFilter === 'TODAY') {
          const today = new Date().toDateString();
          if (new Date(ts).toDateString() !== today) return false;
        }
      }

      if (query) {
        const haystack = `${row.vehicleNumber} ${row.vehicleType} ${row.facilityName} ${row.cameraName}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [activity, facilityFilter, statusFilter, dateFilter, search]);

  const pageSize = MONITORING_CONFIG.activityPageSize;
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <section className="glass-card">
      <div className="aim-section-header">
        <div>
          <h3 className="aim-section-title">
            <Activity size={19} color="var(--primary)" /> Recent Vehicle Detection Activity
          </h3>
          <p className="text-muted text-xs">
            {isDemo
              ? 'Simulated entry/exit detections and plate verification statuses.'
              : 'Actual entry, exit, and booking activity recorded in PostgreSQL.'}
          </p>
        </div>
        <span className="text-xs text-muted">
          Showing {filteredRows.length} record{filteredRows.length === 1 ? '' : 's'}
        </span>
      </div>

      <div className="aim-table-toolbar">
        <input
          type="text"
          placeholder="Search vehicle number, facility, camera..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          value={facilityFilter}
          onChange={(e) => {
            setFacilityFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="ALL">All Facilities</option>
          {facilities.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
        <select
          value={dateFilter}
          onChange={(e) => {
            setDateFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="ALL">All Dates</option>
          <option value="LAST_HOUR">Last 1 Hour</option>
          <option value="TODAY">Today</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          {statusOptions.map((st) => (
            <option key={st} value={st}>
              {st === 'ALL' ? 'All Statuses' : st}
            </option>
          ))}
        </select>
      </div>

      {pageRows.length === 0 ? (
        <div className="aim-empty-state">
          <p className="text-sm">No vehicle detection or entry/exit activity matches your filters.</p>
        </div>
      ) : (
        <>
          <div className="aim-table-wrap">
            <table className="sp-table">
              <thead>
                <tr>
                  <th>Vehicle Number</th>
                  <th>Vehicle Type</th>
                  <th>Facility</th>
                  <th>Camera</th>
                  <th>Detection Time</th>
                  <th>Recognition Status</th>
                  <th>Authorization Status</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="aim-plate-badge">{row.vehicleNumber}</span>
                    </td>
                    <td>{row.vehicleType}</td>
                    <td>{row.facilityName}</td>
                    <td className="text-muted">{row.cameraName}</td>
                    <td className="font-mono text-xs">
                      {row.timestamp
                        ? new Date(row.timestamp).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : 'N/A'}
                    </td>
                    <td>{row.recognitionStatus}</td>
                    <td>
                      <span className={`badge ${authBadge(row.authorizationStatus)}`}>
                        {row.authorizationStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="aim-pagination">
              <span>
                Page {safePage} of {totalPages}
              </span>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
