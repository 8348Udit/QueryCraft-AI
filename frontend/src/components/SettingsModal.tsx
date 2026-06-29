import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
  useAi: boolean;
  onSave: (apiKey: string, useAi: boolean) => void;
}

interface UserSession {
  id: number;
  device_info: string;
  ip_address: string;
  last_active: number;
  created_at: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  apiKey,
  useAi,
  onSave
}) => {
  const { user, enable2FA, verify2FA, disable2FA, authFetch, logout } = useAuth();
  
  // Settings Tab states
  const [activeTab, setActiveTab] = useState<'ai' | 'password' | 'sessions'>('ai');
  const [localKey, setLocalKey] = useState(apiKey);
  const [localUseAi, setLocalUseAi] = useState(useAi);
  const [showKey, setShowKey] = useState(false);

  // Change Password states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState({ error: '', success: '' });

  // 2FA Setup states
  const [qrCode, setQrCode] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [enrollSecret, setEnrollSecret] = useState('');
  const [isEnrolling2FA, setIsEnrolling2FA] = useState(false);
  const [mfaStatus, setMfaStatus] = useState({ error: '', success: '' });

  // Sessions list states
  const [sessions, setSessions] = useState<UserSession[]>([]);

  useEffect(() => {
    if (isOpen && activeTab === 'sessions') {
      fetchSessions();
    }
  }, [isOpen, activeTab]);

  const fetchSessions = async () => {
    try {
      const res = await authFetch('/api/auth/sessions');
      const data = await res.json();
      if (data.success) {
        setSessions(data.sessions);
      }
    } catch (e) {
      console.error('Failed to fetch sessions', e);
    }
  };

  if (!isOpen) return null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(localKey.trim(), localUseAi);
    onClose();
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus({ error: '', success: '' });

    if (newPassword !== confirmPassword) {
      setPasswordStatus({ error: 'Passwords do not match', success: '' });
      return;
    }

    try {
      const changeRes = await authFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await changeRes.json();
      if (data.success) {
        setPasswordStatus({ error: '', success: 'Password updated successfully!' });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordStatus({ error: data.message || 'Change failed', success: '' });
      }
    } catch (err: any) {
      setPasswordStatus({ error: 'Failed to connect to authentication server', success: '' });
    }
  };

  const handleStart2FA = async () => {
    setMfaStatus({ error: '', success: '' });
    const res = await enable2FA();
    if (res.success) {
      setQrCode(res.qrCodeUrl || '');
      setEnrollSecret(res.secret || '');
      setIsEnrolling2FA(true);
    } else {
      setMfaStatus({ error: res.message || 'Failed to setup 2FA', success: '' });
    }
  };

  const handleVerify2FA = async () => {
    setMfaStatus({ error: '', success: '' });
    const res = await verify2FA(otpCode);
    if (res.success) {
      setMfaStatus({ error: '', success: '2FA enabled successfully!' });
      setIsEnrolling2FA(false);
      setQrCode('');
      setOtpCode('');
    } else {
      setMfaStatus({ error: res.message || 'Invalid code. Try again.', success: '' });
    }
  };

  const handleDisable2FA = async () => {
    if (confirm('Are you sure you want to disable Two-Factor Authentication? This decreases account security.')) {
      setMfaStatus({ error: '', success: '' });
      const res = await disable2FA();
      if (res.success) {
        setMfaStatus({ error: '', success: '2FA disabled successfully.' });
      } else {
        setMfaStatus({ error: res.message || 'Failed to disable 2FA', success: '' });
      }
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    try {
      const res = await authFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        fetchSessions();
      }
    } catch (e) {
      console.error('Failed to revoke session', e);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (confirm('Log out from all other device sessions?')) {
      try {
        await authFetch('/api/auth/logout-all', { method: 'POST' });
        fetchSessions();
        alert('All other active sessions have been terminated.');
      } catch (e) {
        console.error(e);
      }
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-content settings-modal-content glass-card animate-zoom">
        <div className="modal-header">
          <div className="header-info">
            <h3>Account Settings & Profile</h3>
            <span className="user-role-badge">Role: {user?.role}</span>
          </div>
          <button className="close-modal-btn" onClick={onClose}>×</button>
        </div>

        <div className="settings-layout">
          {/* Modal Sidebar Tab Toggles */}
          <div className="settings-sidebar">
            <button 
              className={`sidebar-tab-btn ${activeTab === 'ai' ? 'active' : ''}`}
              onClick={() => setActiveTab('ai')}
            >
              ⚙️ Gemini AI API
            </button>
            <button 
              className={`sidebar-tab-btn ${activeTab === 'password' ? 'active' : ''}`}
              onClick={() => setActiveTab('password')}
            >
              🔒 Security & 2FA
            </button>
            <button 
              className={`sidebar-tab-btn ${activeTab === 'sessions' ? 'active' : ''}`}
              onClick={() => setActiveTab('sessions')}
            >
              📱 Active Sessions
            </button>
            <div className="sidebar-footer">
              <button className="logout-btn" onClick={logout}>
                🚪 Log Out
              </button>
            </div>
          </div>

          {/* Modal Main Form Content */}
          <div className="settings-main-content">
            {activeTab === 'ai' && (
              <form onSubmit={handleSaveSettings} className="settings-form">
                <h4>Gemini AI Compilation Setup</h4>
                
                <div className="form-group-checkbox">
                  <label className="checkbox-toggle-label">
                    <input
                      type="checkbox"
                      checked={localUseAi}
                      onChange={(e) => setLocalUseAi(e.target.checked)}
                    />
                    <span className="toggle-slider"></span>
                    <span className="toggle-text">Enable Gemini AI Model Translation</span>
                  </label>
                  <p className="field-desc">
                    If enabled, the app forwards natural language queries to Gemini for translation. Otherwise, the local rule-based parsing compiler executes.
                  </p>
                </div>

                <div className="form-group" style={{ opacity: localUseAi ? 1 : 0.6 }}>
                  <label htmlFor="api-key-input">Gemini API Key</label>
                  <div className="api-input-wrapper">
                    <input
                      id="api-key-input"
                      type={showKey ? 'text' : 'password'}
                      placeholder="Enter Gemini API key (AIzaSy...)"
                      value={localKey}
                      onChange={(e) => setLocalKey(e.target.value)}
                      disabled={!localUseAi}
                      className="form-input"
                    />
                    <button
                      type="button"
                      className="show-key-btn"
                      onClick={() => setShowKey(!showKey)}
                      disabled={!localUseAi}
                    >
                      {showKey ? '👁️' : '🔒'}
                    </button>
                  </div>
                  <p className="field-desc">
                    Your key remains private in the local client's web browser storage and is sent only to Google's API endpoints.
                  </p>
                </div>

                <div className="modal-footer">
                  <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
                  <button type="submit" className="btn-primary glow-button">Save Settings</button>
                </div>
              </form>
            )}

            {activeTab === 'password' && (
              <div className="password-mfa-container">
                {/* 1. Change Password Section */}
                <form onSubmit={handleChangePassword} className="settings-sub-section">
                  <h4>Change Account Password</h4>
                  {passwordStatus.error && <div className="alert alert-error">{passwordStatus.error}</div>}
                  {passwordStatus.success && <div className="alert alert-info">{passwordStatus.success}</div>}

                  <div className="form-group">
                    <label>Current Password</label>
                    <input 
                      type="password" 
                      placeholder="••••••••" 
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>New Password</label>
                    <input 
                      type="password" 
                      placeholder="••••••••" 
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Confirm New Password</label>
                    <input 
                      type="password" 
                      placeholder="••••••••" 
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                  <button type="submit" className="btn-primary">Update Password</button>
                </form>

                {/* 2. Two-Factor Authentication Section */}
                <div className="settings-sub-section border-top">
                  <h4>Two-Factor Authentication (2FA)</h4>
                  {mfaStatus.error && <div className="alert alert-error">{mfaStatus.error}</div>}
                  {mfaStatus.success && <div className="alert alert-info">{mfaStatus.success}</div>}

                  {user?.twoFactorEnabled ? (
                    <div className="mfa-status-active">
                      <span className="badge badge-success">Active</span>
                      <p>Your account is protected by authenticator codes.</p>
                      <button className="btn-danger" onClick={handleDisable2FA}>
                        Disable 2FA Shield
                      </button>
                    </div>
                  ) : isEnrolling2FA ? (
                    <div className="mfa-enrollment-card">
                      <p>Scan this QR code with Google Authenticator, Authy, or Microsoft Authenticator:</p>
                      <div className="qr-code-wrapper">
                        {qrCode && <img src={qrCode} alt="2FA QR Code" />}
                      </div>
                      <div className="enroll-manual-secret">
                        <span>Secret: <code>{enrollSecret}</code></span>
                      </div>
                      <div className="form-group">
                        <label>Enter 6-digit OTP Code to Verify:</label>
                        <input
                          type="text"
                          maxLength={6}
                          placeholder="000000"
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                        />
                      </div>
                      <div className="flex-row-gap">
                        <button className="btn-primary" onClick={handleVerify2FA}>Verify & Activate</button>
                        <button className="btn-secondary" onClick={() => { setIsEnrolling2FA(false); setQrCode(''); }}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="mfa-status-inactive">
                      <span className="badge badge-error">Inactive</span>
                      <p>Secure your account with multi-factor OTP verification shields.</p>
                      <button className="btn-primary" onClick={handleStart2FA}>
                        Setup Authenticator App
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'sessions' && (
              <div className="sessions-settings-container">
                <div className="sessions-header-row">
                  <h4>Active Login Sessions</h4>
                  <button className="btn-danger-outline" onClick={handleRevokeAllSessions}>
                    Logout Other Devices
                  </button>
                </div>
                <p className="field-desc">List of all web clients currently authorized to access your account.</p>

                <div className="sessions-list">
                  {sessions.map(s => {
                    const isActive = Date.now() - s.last_active < 15000;
                    return (
                      <div className="session-card" key={s.id}>
                        <div className="session-info">
                          <span className="session-icon">💻</span>
                          <div className="session-meta">
                            <strong>{s.device_info.split(' ')[0] || 'Browser Client'}</strong>
                            <span>IP: {s.ip_address} | Last Active: {new Date(s.last_active).toLocaleTimeString()}</span>
                            {isActive && <span className="current-badge">Current Device</span>}
                          </div>
                        </div>
                        {!isActive && (
                          <button className="btn-revoke" onClick={() => handleRevokeSession(s.id)}>
                            Revoke
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
