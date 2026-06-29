import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ApprovalRequestsPanel } from './ApprovalRequestsPanel';

interface AuditLog {
  id: number;
  user_id: number | null;
  username: string | null;
  role: string | null;
  action: string;
  generated_sql: string | null;
  executed_sql: string | null;
  execution_status: string;
  rows_affected: number;
  execution_time_ms: number;
  ip_address: string;
  device_info: string;
  risk_level: string;
  created_at: string;
}

interface SecurityStats {
  activeUsers: number;
  failedLogins: number;
  highRiskQueries: number;
  totalExecutes: number;
  recentEvents: AuditLog[];
  dailyActivity: Array<{ date: string; count: number }>;
  dbMetrics: {
    systemHealth: string;
    storageUsedMb: number;
    connectionPoolSize: number;
    activeConnections: number;
  };
}

interface UserProfile {
  id: number;
  username: string;
  email: string;
  role: string;
  is_verified: number;
  created_at: string;
}

export const SecurityDashboard: React.FC = () => {
  const { authFetch, user } = useAuth();
  const [stats, setStats] = useState<SecurityStats | null>(null);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters for audit log search
  const [search, setSearch] = useState('');
  const [filterAction, setFilterAction] = useState('');
  const [filterRisk, setFilterRisk] = useState('');
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'audit' | 'users' | 'approvals'>('overview');

  // Load dashboard stats
  const fetchStats = async () => {
    try {
      const res = await authFetch('/api/audit-logs/stats');
      const data = await res.json();
      if (data.success) {
        setStats(data.stats);
      }
    } catch (e) {
      console.error('Failed to load security statistics', e);
    }
  };

  // Load audit logs list
  const fetchLogs = async () => {
    try {
      let query = '/api/audit-logs?';
      if (search) query += `search=${encodeURIComponent(search)}&`;
      if (filterAction) query += `action=${filterAction}&`;
      if (filterRisk) query += `riskLevel=${filterRisk}&`;

      const res = await authFetch(query);
      const data = await res.json();
      if (data.success) {
        setLogs(data.logs);
      }
    } catch (e) {
      console.error('Failed to load audit logs', e);
    }
  };

  // Load users list for Admin role updates
  const fetchUsers = async () => {
    try {
      const res = await authFetch('/api/users');
      const data = await res.json();
      if (data.success) {
        setUsers(data.users);
      }
    } catch (e) {
      console.error('Failed to load users list', e);
    }
  };

  const loadAllData = async () => {
    setLoading(true);
    await Promise.all([fetchStats(), fetchLogs(), fetchUsers()]);
    setLoading(false);
  };

  useEffect(() => {
    loadAllData();
  }, [search, filterAction, filterRisk]);

  // Update user role
  const handleUpdateRole = async (userId: number, newRole: string) => {
    try {
      const res = await authFetch(`/api/users/${userId}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole })
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message);
        fetchUsers();
        fetchStats(); // Update active admins count if any
      } else {
        alert(data.message);
      }
    } catch (e) {
      alert('Error updating user role');
    }
  };

  // Securely export file log attachment (PDF or CSV)
  const handleExport = async (format: 'pdf' | 'csv') => {
    try {
      const url = format === 'pdf' ? '/api/audit-logs/export-pdf' : '/api/audit-logs/export-csv';
      const response = await authFetch(url);
      if (!response.ok) throw new Error('Export failed');

      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `querycraft_security_audit.${format}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (error) {
      alert('Failed to export report');
    }
  };

  if (loading && !stats) {
    return <div className="loading-container">Loading Security Dashboard...</div>;
  }

  return (
    <div className="security-dashboard-container animate-fade-in">
      <div className="security-dashboard-header">
        <div className="title-desc">
          <h2>Security & Auditing Dashboard</h2>
          <p>Real-time enterprise access controls, brute force monitoring, and SQL audit trail</p>
        </div>
        <div className="export-buttons">
          <button className="btn-secondary" onClick={() => handleExport('csv')}>
            Export CSV
          </button>
          <button className="btn-primary" onClick={() => handleExport('pdf')}>
            Export PDF Report
          </button>
        </div>
      </div>

      {/* Sub Tabs */}
      <div className="dashboard-subtabs">
        <button 
          className={`subtab-btn ${activeSubTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('overview')}
        >
          System Overview
        </button>
        <button 
          className={`subtab-btn ${activeSubTab === 'audit' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('audit')}
        >
          Security Audit Logs ({logs.length})
        </button>
        <button 
          className={`subtab-btn ${activeSubTab === 'users' ? 'active' : ''}`}
          onClick={() => setActiveSubTab('users')}
        >
          User Permissions (RBAC)
        </button>
        {user?.role === 'Super Admin' && (
          <button 
            className={`subtab-btn ${activeSubTab === 'approvals' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('approvals')}
          >
            Pending Requests
          </button>
        )}
      </div>

      {activeSubTab === 'overview' && stats && (
        <div className="overview-tab-content">
          {/* Stats Summary Cards */}
          <div className="stats-grid">
            <div className="stat-card border-left-info">
              <div className="stat-label">Active Users (15m)</div>
              <div className="stat-value">{stats.activeUsers}</div>
              <span className="stat-footer-text">Current active user sessions</span>
            </div>
            <div className="stat-card border-left-danger">
              <div className="stat-label">Failed Login / Lockouts</div>
              <div className="stat-value">{stats.failedLogins}</div>
              <span className="stat-footer-text text-danger">Total authentication locks</span>
            </div>
            <div className="stat-card border-left-warning">
              <div className="stat-label">High Risk Operations</div>
              <div className="stat-value">{stats.highRiskQueries}</div>
              <span className="stat-footer-text text-warning">DML write/truncate statements</span>
            </div>
            <div className="stat-card border-left-success">
              <div className="stat-label">Total Queries Run</div>
              <div className="stat-value">{stats.totalExecutes}</div>
              <span className="stat-footer-text text-success">Aggregated query logs</span>
            </div>
          </div>

          <div className="grid-2-col">
            {/* Custom CSS Chart for Activity */}
            <div className="dashboard-card">
              <h3>Database Security Metrics</h3>
              <div className="metrics-list">
                <div className="metric-row">
                  <span>System Health Status</span>
                  <span className="badge badge-success">{stats.dbMetrics.systemHealth}</span>
                </div>
                <div className="metric-row">
                  <span>Storage Utilization</span>
                  <span>{stats.dbMetrics.storageUsedMb} MB / 100 MB</span>
                </div>
                <div className="metric-row">
                  <span>Max Pool Size</span>
                  <span>{stats.dbMetrics.connectionPoolSize} connections</span>
                </div>
                <div className="metric-row">
                  <span>Active Connections</span>
                  <div className="progress-bar-container">
                    <div 
                      className="progress-bar-fill" 
                      style={{ width: `${(stats.dbMetrics.activeConnections / stats.dbMetrics.connectionPoolSize) * 100}%` }}
                    ></div>
                  </div>
                  <span>{stats.dbMetrics.activeConnections} active</span>
                </div>
              </div>
            </div>

            {/* Recent Critical Events */}
            <div className="dashboard-card">
              <h3>Recent Security Flags</h3>
              <div className="events-list">
                {stats.recentEvents.length === 0 ? (
                  <div className="empty-text">No critical security events flagged recently.</div>
                ) : (
                  stats.recentEvents.map(evt => (
                    <div className="event-item" key={evt.id}>
                      <span className={`risk-indicator risk-${evt.risk_level?.toLowerCase()}`}></span>
                      <div className="event-details">
                        <strong>{evt.action} - {evt.username} ({evt.role})</strong>
                        <p className="event-time">{new Date(evt.created_at).toLocaleString()}</p>
                        {evt.executed_sql && <code className="event-sql">{evt.executed_sql}</code>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'audit' && (
        <div className="audit-tab-content">
          {/* Search and filter controls */}
          <div className="filters-card glassmorphism-card">
            <div className="filter-group-row">
              <input
                type="text"
                placeholder="Search SQL query or username..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="search-input"
              />
              <select value={filterAction} onChange={(e) => setFilterAction(e.target.value)}>
                <option value="">All Actions</option>
                <option value="LOGIN">LOGIN</option>
                <option value="LOGOUT">LOGOUT</option>
                <option value="EXECUTE">EXECUTE</option>
                <option value="LOCKOUT">LOCKOUT</option>
              </select>
              <select value={filterRisk} onChange={(e) => setFilterRisk(e.target.value)}>
                <option value="">All Risk Levels</option>
                <option value="LOW">LOW Risk</option>
                <option value="MEDIUM">MEDIUM Risk</option>
                <option value="HIGH">HIGH Risk</option>
                <option value="CRITICAL">CRITICAL Risk</option>
              </select>
            </div>
          </div>

          {/* Logs Table */}
          <div className="logs-table-container">
            <table className="logs-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>User (Role)</th>
                  <th>IP Address</th>
                  <th>Action</th>
                  <th>SQL Statement</th>
                  <th>Status</th>
                  <th>Risk</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="no-records">No audit logs match the filters.</td>
                  </tr>
                ) : (
                  logs.map(log => (
                    <tr key={log.id} className="log-row">
                      <td className="log-timestamp">{new Date(log.created_at).toLocaleTimeString()}</td>
                      <td>
                        <span className="log-user">{log.username || 'System'}</span>
                        <span className="log-user-role">{log.role || 'System'}</span>
                      </td>
                      <td className="log-ip">{log.ip_address}</td>
                      <td><span className={`action-badge action-${log.action?.toLowerCase()}`}>{log.action}</span></td>
                      <td className="log-sql">
                        {log.executed_sql ? (
                          <code title={log.executed_sql}>
                            {log.executed_sql.substring(0, 80)}
                            {log.executed_sql.length > 80 ? '...' : ''}
                          </code>
                        ) : (
                          <span className="text-muted">-</span>
                        )}
                      </td>
                      <td>
                        <span className={`status-badge status-${log.execution_status?.toLowerCase()}`}>
                          {log.execution_status}
                        </span>
                      </td>
                      <td>
                        <span className={`risk-badge risk-${log.risk_level?.toLowerCase()}`}>
                          {log.risk_level || 'LOW'}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeSubTab === 'users' && (
        <div className="users-tab-content">
          <div className="dashboard-card glassmorphism-card">
            <h3>Enterprise User Access List</h3>
            <p>Admin control to promote, demote, or assign specific roles and database access privileges</p>
            
            <div className="users-table-container">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Username</th>
                    <th>Email Address</th>
                    <th>Current Role</th>
                    <th>Registered At</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td>{u.id}</td>
                      <td className="font-bold">{u.username}</td>
                      <td>{u.email}</td>
                      <td>
                        <span className={`role-tag role-${u.role.replace(' ', '-').toLowerCase()}`}>
                          {u.role}
                        </span>
                      </td>
                      <td>{new Date(u.created_at).toLocaleDateString()}</td>
                      <td>
                        {/* Lock role changes to Super Admin or ensure Admins cannot change Super Admins */}
                        {u.role === 'Super Admin' && user?.role !== 'Super Admin' ? (
                          <span className="text-muted">Unmodifiable</span>
                        ) : (
                          <select 
                            value={u.role} 
                            onChange={(e) => handleUpdateRole(u.id, e.target.value)}
                            className="role-selector"
                          >
                            <option value="Super Admin">Super Admin</option>
                            <option value="Admin">Admin</option>
                            <option value="Database Manager">Database Manager</option>
                            <option value="Analyst">Analyst</option>
                            <option value="Viewer">Viewer</option>
                          </select>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'approvals' && user?.role === 'Super Admin' && (
        <ApprovalRequestsPanel />
      )}
    </div>
  );
};
