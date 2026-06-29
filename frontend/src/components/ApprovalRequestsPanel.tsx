import React, { useEffect, useMemo, useState } from 'react';
import { explainSql, analyzeImpact } from '../utils/sqlExplainer';
import { SCHEMA_TEMPLATES } from '../db/schemaTemplates';
import { useAuth } from '../context/AuthContext';

interface ApprovalRequest {
  request_id: string;
  username: string;
  email: string;
  role: string;
  prompt: string;
  generated_sql: string;
  database_name: string;
  affected_tables: string;
  estimated_rows: number;
  risk_level: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  approved_by?: string;
  approved_at?: string;
  rejected_by?: string;
  rejected_at?: string;
  rejection_reason?: string;
  created_at: string;
  client_ip: string;
  device_info: string;
  execution_result?: string;
  execution_time?: number;
  rows_modified?: number;
}

const statusLabels: Record<string, string> = {
  Pending: 'Pending',
  Approved: 'Approved',
  Rejected: 'Rejected',
  Cancelled: 'Cancelled'
};

export const ApprovalRequestsPanel: React.FC = () => {
  const { authFetch } = useAuth();
  const [requests, setRequests] = useState<ApprovalRequest[]>([]);
  const [selected, setSelected] = useState<ApprovalRequest | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState<'ASC' | 'DESC'>('DESC');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [rejectReason, setRejectReason] = useState('');

  const loadRequests = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (status) params.set('status', status);
      params.set('sortBy', sortBy);
      params.set('sortDir', sortDir);
      const res = await authFetch(`/api/approval-requests?${params.toString()}`);
      const data = await res.json();
      if (data.success) {
        setRequests(data.requests);
        setSelected(current => current || data.requests[0] || null);
      } else {
        setToast(data.message || 'Failed to load approval requests.');
      }
    } catch {
      setToast('Network error loading approval requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequests();
  }, [search, status, sortBy, sortDir]);

  const selectedSchema = useMemo(() => {
    if (!selected?.database_name) return SCHEMA_TEMPLATES[0];
    return SCHEMA_TEMPLATES.find(s => selected.database_name.includes(s.id)) || SCHEMA_TEMPLATES[0];
  }, [selected]);

  const explanation = selected ? explainSql(selected.generated_sql, selectedSchema) : null;
  const impact = selected ? analyzeImpact(selected.generated_sql, {}, selectedSchema) : null;

  const handleApprove = async (requestId: string) => {
    if (!confirm(`Approve and execute request ${requestId}?`)) return;
    setLoading(true);
    try {
      const res = await authFetch(`/api/approval-requests/${requestId}/approve`, { method: 'POST' });
      const data = await res.json();
      setToast(data.message || (data.success ? 'Request approved.' : 'Approval failed.'));
      await loadRequests();
      setSelected(null);
    } catch {
      setToast('Network error approving request.');
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (requestId: string) => {
    if (!rejectReason.trim()) {
      setToast('Enter a rejection reason first.');
      return;
    }
    setLoading(true);
    try {
      const res = await authFetch(`/api/approval-requests/${requestId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason.trim() })
      });
      const data = await res.json();
      setToast(data.message || (data.success ? 'Request rejected.' : 'Rejection failed.'));
      setRejectReason('');
      await loadRequests();
      setSelected(null);
    } catch {
      setToast('Network error rejecting request.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="approval-panel">
      {toast && (
        <div className="toast-banner" onClick={() => setToast('')}>
          {toast}
        </div>
      )}

      <div className="filters-card glassmorphism-card">
        <div className="filter-group-row">
          <input
            type="text"
            placeholder="Search request ID, user, prompt, or SQL..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="search-input"
          />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="created_at">Created</option>
            <option value="updated_at">Updated</option>
            <option value="risk_level">Risk</option>
            <option value="estimated_rows">Estimated Rows</option>
            <option value="username">Requester</option>
            <option value="status">Status</option>
          </select>
          <button className="btn-secondary" onClick={() => setSortDir(sortDir === 'DESC' ? 'ASC' : 'DESC')}>
            {sortDir === 'DESC' ? 'Newest First' : 'Oldest First'}
          </button>
        </div>
      </div>

      <div className="approval-layout">
        <div className="approval-list-card dashboard-card">
          <h3>Pending Requests</h3>
          {loading && <div className="inline-loader">Loading approval workflow...</div>}
          {requests.length === 0 ? (
            <div className="empty-text">No approval requests match the current filters.</div>
          ) : (
            <div className="approval-request-list">
              {requests.map(req => (
                <button
                  key={req.request_id}
                  className={`approval-request-row ${selected?.request_id === req.request_id ? 'active' : ''}`}
                  onClick={() => setSelected(req)}
                >
                  <div>
                    <strong>{req.request_id}</strong>
                    <span>{req.username} ({req.role})</span>
                  </div>
                  <span className={`approval-status status-${req.status.toLowerCase()}`}>
                    {statusLabels[req.status] || req.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="approval-detail-card dashboard-card">
          {!selected ? (
            <div className="empty-text">Select a request to review SQL, explanation, impact, and history.</div>
          ) : (
            <>
              <div className="approval-detail-header">
                <div>
                  <h3>{selected.request_id}</h3>
                  <p>{selected.username} - {selected.email} - {new Date(selected.created_at).toLocaleString()}</p>
                </div>
                <span className={`approval-status status-${selected.status.toLowerCase()}`}>{selected.status}</span>
              </div>

              <div className="approval-meta-grid">
                <span>Database: <strong>{selected.database_name || 'mock_execution'}</strong></span>
                <span>Tables: <strong>{selected.affected_tables || 'Unknown'}</strong></span>
                <span>Estimated Rows: <strong>{selected.estimated_rows || 0}</strong></span>
                <span>Risk: <strong>{selected.risk_level || 'LOW'}</strong></span>
                <span>IP: <strong>{selected.client_ip}</strong></span>
                <span>Rows Modified: <strong>{selected.rows_modified || 0}</strong></span>
              </div>

              <h4>Natural Language Prompt</h4>
              <p className="approval-prompt">{selected.prompt || 'Manual SQL execution'}</p>

              <h4>Generated SQL</h4>
              <pre className="approval-sql"><code>{selected.generated_sql}</code></pre>

              <h4>Explanation</h4>
              <p>{explanation?.summary}</p>
              <div className="approval-explain-list">
                {explanation?.steps.map((step, index) => (
                  <div key={index}>
                    <strong>{step.title}</strong>
                    <span>{step.detail}</span>
                  </div>
                ))}
              </div>

              <h4>Impact Analysis</h4>
              <div className="approval-meta-grid">
                <span>Operation: <strong>{impact?.operationType}</strong></span>
                <span>Tables: <strong>{impact?.affectedTables.join(', ') || selected.affected_tables}</strong></span>
                <span>Estimated Rows: <strong>{impact?.estimatedRowsAffected || selected.estimated_rows}</strong></span>
                <span>Warnings: <strong>{impact?.warnings.length || 0}</strong></span>
              </div>

              {selected.execution_result && (
                <>
                  <h4>Execution History</h4>
                  <p className="approval-prompt">{selected.execution_result}</p>
                </>
              )}

              {selected.status === 'Pending' && (
                <div className="approval-actions">
                  <button className="btn-primary" disabled={loading} onClick={() => handleApprove(selected.request_id)}>
                    Approve & Execute
                  </button>
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Rejection reason"
                    className="search-input"
                  />
                  <button className="btn-danger" disabled={loading} onClick={() => handleReject(selected.request_id)}>
                    Reject
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
