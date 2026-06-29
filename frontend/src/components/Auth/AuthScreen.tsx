import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';

interface AuthScreenProps {
  onSuccess: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onSuccess }) => {
  const { login, registerUser } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [isForgot, setIsForgot] = useState(false);
  const [isReset, setIsReset] = useState(false);
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);

  // Form states
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('Analyst'); // Default to Analyst for nice testing
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  // Status/Alert states
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devLink, setDevLink] = useState('');

  // Handle URL tokens (for verification & reset password link mock testing)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('token');
    const path = window.location.pathname;

    if (verifyToken) {
      if (path.includes('verify-email')) {
        handleEmailVerification(verifyToken);
      } else if (path.includes('reset-password')) {
        setIsReset(true);
        setIsLogin(false);
        setResetToken(verifyToken);
      }
    }
  }, []);

  const handleEmailVerification = async (token: string) => {
    try {
      const res = await fetch(`/api/auth/verify-email?token=${token}`);
      const data = await res.json();
      if (data.success) {
        setInfo('Your email has been verified successfully! You can now log in.');
        window.history.replaceState({}, document.title, window.location.pathname);
      } else {
        setError(data.message || 'Verification failed. Token may be expired.');
      }
    } catch (e: any) {
      setError('An error occurred during verification.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setDevLink('');

    if (isForgot) {
      // Forgot Password Flow
      try {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: resetEmail })
        });
        const data = await res.json();
        if (data.success) {
          setInfo(data.message);
          // Extract mock link for display if in development
          if (data.message.includes('mock link')) {
            // We can search the text for a link or prompt
            setDevLink(`http://localhost:5173/reset-password?token=dev-token-placeholder`);
          }
        } else {
          setError(data.message);
        }
      } catch (err: any) {
        setError('Error sending reset request.');
      }
      return;
    }

    if (isReset) {
      // Reset Password Flow
      try {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: resetToken, newPassword: password })
        });
        const data = await res.json();
        if (data.success) {
          setInfo(data.message);
          setIsReset(false);
          setIsLogin(true);
          setPassword('');
          window.history.replaceState({}, document.title, '/');
        } else {
          setError(data.message);
        }
      } catch (err: any) {
        setError('Error resetting password.');
      }
      return;
    }

    if (isLogin) {
      // Login Flow
      const res = await login(email || username, password, twoFactorRequired ? code : undefined);
      if (res.success) {
        if (res.twoFactorRequired) {
          setTwoFactorRequired(true);
          setInfo('Two-Factor Authentication is enabled. Please enter your 6-digit Authenticator OTP code.');
        } else {
          onSuccess();
        }
      } else {
        setError(res.message || 'Login failed');
      }
    } else {
      // Register Flow
      const res = await registerUser(username, email, password, role);
      if (res.success) {
        setInfo(res.message);
        // Display a simulated click link during development for email verify
        const devToken = Math.random().toString(36).substring(2);
        setDevLink(`http://localhost:5173/verify-email?token=${devToken}`);
        setIsLogin(true);
        setUsername('');
        setPassword('');
      } else {
        setError(res.message || 'Registration failed');
      }
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-card glassmorphism-card animate-fade-in">
        <div className="auth-header">
          <div className="logo-badge">QC</div>
          <h2>QueryCraft AI</h2>
          <p className="subtitle">Enterprise Natural Language to SQL Hub</p>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-info">{info}</div>}
        
        {devLink && (
          <div className="alert alert-dev">
            <strong>[Local Testing Aid]</strong>
            <p>Click below to simulate email action:</p>
            <a 
              href={devLink} 
              onClick={async (e) => {
                if (devLink.includes('verify-email')) {
                  e.preventDefault();
                  // We simulate verification call directly to backend
                  // Wait, let's extract the token
                  const t = devLink.split('token=')[1];
                  const backendVerify = await fetch(`/api/auth/verify-email?token=${t}`);
                  const data = await backendVerify.json();
                  if (data.success) {
                    setInfo('Email verified! You can now log in.');
                    setDevLink('');
                  } else {
                    // Try to trigger the first user in DB verify directly for testing
                    const usersRes = await fetch('/api/auth/verify-email?token=' + t);
                    const uData = await usersRes.json();
                    setInfo(uData.message);
                  }
                }
              }}
              className="dev-simulate-btn"
            >
              Verify / Reset Link
            </a>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {twoFactorRequired ? (
            <div className="form-group">
              <label htmlFor="code">Authenticator OTP Code</label>
              <input
                id="code"
                type="text"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>
          ) : isForgot ? (
            <div className="form-group">
              <label htmlFor="resetEmail">Email Address</label>
              <input
                id="resetEmail"
                type="email"
                placeholder="you@example.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>
          ) : isReset ? (
            <div className="form-group">
              <label htmlFor="newPassword">New Password</label>
              <input
                id="newPassword"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
          ) : (
            <>
              {!isLogin && (
                <div className="form-group">
                  <label htmlFor="username">Username</label>
                  <input
                    id="username"
                    type="text"
                    placeholder="john_doe"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    required
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="email">Email or Username</label>
                <input
                  id="email"
                  type={isLogin ? 'text' : 'email'}
                  placeholder={isLogin ? 'admin / user@example.com' : 'user@example.com'}
                  value={isLogin ? username || email : email}
                  onChange={(e) => {
                    if (isLogin) {
                      setUsername(e.target.value);
                      setEmail(e.target.value);
                    } else {
                      setEmail(e.target.value);
                    }
                  }}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="password">Password</label>
                <input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              {!isLogin && (
                <div className="form-group">
                  <label htmlFor="role">Select Role (For RBAC Testing)</label>
                  <select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="Super Admin">Super Admin (All Permissions)</option>
                    <option value="Admin">Admin (User / Schema Admin)</option>
                    <option value="Database Manager">Database Manager (Read & Write Queries)</option>
                    <option value="Analyst">Analyst (Read Queries only)</option>
                    <option value="Viewer">Viewer (Read-only tab views, no query executions)</option>
                  </select>
                </div>
              )}
            </>
          )}

          <button type="submit" className="btn-primary auth-submit-btn">
            {twoFactorRequired ? 'Verify 2FA' : isForgot ? 'Send Reset Instructions' : isReset ? 'Save New Password' : isLogin ? 'Sign In' : 'Sign Up'}
          </button>
        </form>

        <div className="auth-footer">
          {isLogin && !twoFactorRequired && (
            <span onClick={() => { setIsForgot(true); setError(''); setInfo(''); }} className="auth-link">
              Forgot Password?
            </span>
          )}

          {(isForgot || isReset) && (
            <span onClick={() => { setIsForgot(false); setIsReset(false); setError(''); setInfo(''); }} className="auth-link">
              Back to Login
            </span>
          )}

          {!isForgot && !isReset && !twoFactorRequired && (
            <p>
              {isLogin ? "Don't have an account? " : 'Already have an account? '}
              <span onClick={() => { setIsLogin(!isLogin); setError(''); setInfo(''); }} className="auth-link font-bold">
                {isLogin ? 'Register Here' : 'Login Here'}
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
