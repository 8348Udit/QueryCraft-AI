import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { getSystemDb, runQuery, getQuery, allQuery } from '../db/dbInit.js';
import { generateTOTPSecret, verifyTOTPToken } from '../services/totpService.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/emailService.js';
import { AuthenticatedRequest, UserPayload } from '../middleware/authMiddleware.js';
import { getRequiredSecret } from '../utils/config.js';

const JWT_SECRET = getRequiredSecret('JWT_SECRET', 'querycraft_enterprise_jwt_super_secret_key_12345');
const JWT_REFRESH_SECRET = getRequiredSecret('JWT_REFRESH_SECRET', 'querycraft_enterprise_jwt_refresh_super_secret_key_67890');
const SESSION_INACTIVITY_LIMIT = parseInt(process.env.SESSION_INACTIVITY_LIMIT_MS || '900000', 10);
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN || '15m') as SignOptions['expiresIn'];
const JWT_REFRESH_EXPIRES_IN = (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as SignOptions['expiresIn'];

// Helper: Generate tokens
function generateAccessToken(userId: number, username: string, role: string) {
  return jwt.sign({ id: userId, username, role }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function generateRefreshToken(userId: number, username: string, role: string) {
  return jwt.sign({ id: userId, username, role }, JWT_REFRESH_SECRET, { expiresIn: JWT_REFRESH_EXPIRES_IN });
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function register(req: Request, res: Response) {
  const { username, email, password, role } = req.body;
  if (!username || !email || !password) {
    return res.status(400).json({ success: false, message: 'All fields are required' });
  }

  const sysDb = getSystemDb();
  try {
    // Check if user exists
    const existing = await getQuery(sysDb, 'SELECT id FROM users WHERE username = ? OR email = ?', [username, email]);
    if (existing) {
      return res.status(400).json({ success: false, message: 'Username or email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verificationToken = crypto.randomBytes(32).toString('hex');
    
    // For testing convenience, we allow selecting roles in registration
    // Normally defaults to 'Viewer'
    const finalRole = role || 'Viewer';

    await runQuery(sysDb, 
      `INSERT INTO users (username, email, password_hash, role, verification_token) VALUES (?, ?, ?, ?, ?)`,
      [username, email, passwordHash, finalRole, verificationToken]
    );

    // Trigger mock email
    await sendVerificationEmail(email, verificationToken);

    return res.status(201).json({ 
      success: true, 
      message: 'Registration successful! Please check your email to verify your account (mock link sent to server console).' 
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function login(req: Request, res: Response) {
  const { usernameOrEmail, password, code } = req.body;
  if (!usernameOrEmail || !password) {
    return res.status(400).json({ success: false, message: 'Username/Email and Password are required' });
  }

  const sysDb = getSystemDb();
  const ipAddress = req.ip || '127.0.0.1';
  const deviceInfo = req.headers['user-agent'] || 'Unknown Browser';

  try {
    // 1. Fetch user
    const user = await getQuery(sysDb, 'SELECT * FROM users WHERE username = ? OR email = ?', [usernameOrEmail, usernameOrEmail]);
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid credentials' });
    }

    // 2. Brute Force Account Lockout Checks
    const now = Date.now();
    if (user.lockout_until && user.lockout_until > now) {
      const minutesLeft = Math.ceil((user.lockout_until - now) / 60000);
      return res.status(423).json({ 
        success: false, 
        message: `Account is temporarily locked. Try again in ${minutesLeft} minutes.` 
      });
    }

    // 3. Verify Password
    const passwordMatch = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatch) {
      // Increment failed attempts
      const newAttempts = (user.failed_login_attempts || 0) + 1;
      let lockoutUntil = null;
      if (newAttempts >= 5) {
        lockoutUntil = now + 15 * 60 * 1000; // 15 mins lockout
        await runQuery(sysDb, 'UPDATE users SET failed_login_attempts = ?, lockout_until = ? WHERE id = ?', [newAttempts, lockoutUntil, user.id]);
        
        // Log Security Event in Audit
        await runQuery(sysDb, 
          `INSERT INTO audit_logs (user_id, username, role, action, execution_status, ip_address, device_info, risk_level) 
           VALUES (?, ?, ?, 'LOCKOUT', 'WARNING', ?, ?, 'HIGH')`,
          [user.id, user.username, user.role, ipAddress, deviceInfo]
        );

        return res.status(423).json({ 
          success: false, 
          message: 'Too many failed attempts. Account locked for 15 minutes.' 
        });
      } else {
        await runQuery(sysDb, 'UPDATE users SET failed_login_attempts = ? WHERE id = ?', [newAttempts, user.id]);
        return res.status(400).json({ success: false, message: 'Invalid credentials' });
      }
    }

    // Check if email verified
    if (!user.is_verified) {
      return res.status(403).json({ success: false, message: 'Please verify your email before logging in.' });
    }

    // 4. Two Factor Authentication Checks
    if (user.two_factor_enabled) {
      if (!code) {
        return res.status(200).json({ success: true, twoFactorRequired: true, userId: user.id });
      }
      const verified = verifyTOTPToken(user.two_factor_secret, code);
      if (!verified) {
        return res.status(400).json({ success: false, message: 'Invalid 2FA Authenticator code' });
      }
    }

    // Reset lockouts on successful login
    await runQuery(sysDb, 'UPDATE users SET failed_login_attempts = 0, lockout_until = NULL WHERE id = ?', [user.id]);

    // 5. Session Management & JWT Issuance
    const accessToken = generateAccessToken(user.id, user.username, user.role);
    const refreshToken = generateRefreshToken(user.id, user.username, user.role);
    const tokenHash = hashToken(refreshToken);

    // Save refresh session to database
    await runQuery(sysDb, 
      `INSERT INTO sessions (user_id, token_hash, device_info, ip_address, last_active) VALUES (?, ?, ?, ?, ?)`,
      [user.id, tokenHash, deviceInfo, ipAddress, now]
    );

    // Log Login Audit Trail
    await runQuery(sysDb, 
      `INSERT INTO audit_logs (user_id, username, role, action, execution_status, ip_address, device_info, risk_level) 
       VALUES (?, ?, ?, 'LOGIN', 'SUCCESS', ?, ?, 'LOW')`,
      [user.id, user.username, user.role, ipAddress, deviceInfo]
    );

    return res.status(200).json({
      success: true,
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        twoFactorEnabled: !!user.two_factor_enabled
      }
    });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function refresh(req: Request, res: Response) {
  const { refreshToken } = req.body;
  if (!refreshToken) {
    return res.status(400).json({ success: false, message: 'Refresh token required' });
  }

  const sysDb = getSystemDb();
  try {
    const decoded = jwt.verify(refreshToken, JWT_REFRESH_SECRET) as UserPayload;
    const tokenHash = hashToken(refreshToken);

    // Check if session exists in DB
    const session = await getQuery(sysDb, 'SELECT * FROM sessions WHERE user_id = ? AND token_hash = ?', [decoded.id, tokenHash]);
    if (!session) {
      return res.status(401).json({ success: false, message: 'Invalid session/refresh token' });
    }

    // Inactivity check
    const now = Date.now();
    if (now - session.last_active > SESSION_INACTIVITY_LIMIT) {
      // Invalidate session
      await runQuery(sysDb, 'DELETE FROM sessions WHERE id = ?', [session.id]);
      return res.status(401).json({ success: false, message: 'Session expired due to inactivity', code: 'INACTIVITY_TIMEOUT' });
    }

    // Refresh Tokens & Rotate Refresh Token
    const user = await getQuery(sysDb, 'SELECT role, username FROM users WHERE id = ?', [decoded.id]);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    const newAccessToken = generateAccessToken(decoded.id, user.username, user.role);
    const newRefreshToken = generateRefreshToken(decoded.id, user.username, user.role);
    const newHash = hashToken(newRefreshToken);

    // Update session table (rotation)
    await runQuery(sysDb, 
      'UPDATE sessions SET token_hash = ?, last_active = ? WHERE id = ?', 
      [newHash, now, session.id]
    );

    return res.status(200).json({
      success: true,
      accessToken: newAccessToken,
      refreshToken: newRefreshToken
    });
  } catch (error: any) {
    return res.status(401).json({ success: false, message: 'Expired or invalid refresh token' });
  } finally {
    sysDb.close();
  }
}

export async function logout(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    if (req.user && req.token) {
      const tokenHash = hashToken(req.token);
      // Wait, token is the access token. Let's delete the session using user_id or matching refresh tokens if passed.
      // But typically we can just clear user sessions.
      await runQuery(sysDb, 'DELETE FROM sessions WHERE user_id = ?', [req.user.id]);
      
      await runQuery(sysDb, 
        `INSERT INTO audit_logs (user_id, username, role, action, execution_status, ip_address, device_info, risk_level) 
         VALUES (?, ?, ?, 'LOGOUT', 'SUCCESS', ?, ?, 'LOW')`,
        [req.user.id, req.user.username, req.user.role, req.ip || '127.0.0.1', req.headers['user-agent'] || 'Unknown']
      );
    }
    return res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function logoutAllDevices(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const sysDb = getSystemDb();
  try {
    await runQuery(sysDb, 'DELETE FROM sessions WHERE user_id = ?', [req.user.id]);
    return res.status(200).json({ success: true, message: 'Logged out from all devices successfully' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function getSessions(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const sysDb = getSystemDb();
  try {
    const sessions = await allQuery(sysDb, 'SELECT id, device_info, ip_address, last_active, created_at FROM sessions WHERE user_id = ?', [req.user.id]);
    return res.status(200).json({ success: true, sessions });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function deleteSession(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const { sessionId } = req.params;
  const sysDb = getSystemDb();
  try {
    await runQuery(sysDb, 'DELETE FROM sessions WHERE id = ? AND user_id = ?', [sessionId, req.user.id]);
    return res.status(200).json({ success: true, message: 'Device session terminated successfully.' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function verifyEmail(req: Request, res: Response) {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ success: false, message: 'Verification token required' });
  }

  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT id FROM users WHERE verification_token = ?', [token]);
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid or expired verification token' });
    }

    await runQuery(sysDb, 'UPDATE users SET is_verified = 1, verification_token = NULL WHERE id = ?', [user.id]);
    return res.status(200).json({ success: true, message: 'Email verified successfully! You can now log in.' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function forgotPassword(req: Request, res: Response) {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT id FROM users WHERE email = ?', [email]);
    if (!user) {
      // Security practice: Don't reveal if email doesn't exist
      return res.status(200).json({ success: true, message: 'Password reset link sent (if account exists).' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetExpiry = Date.now() + 3600000; // 1 hour

    await runQuery(sysDb, 'UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE id = ?', [resetToken, resetExpiry, user.id]);

    await sendPasswordResetEmail(email, resetToken);

    return res.status(200).json({ success: true, message: 'Password reset link generated and sent (mock link in console).' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function resetPassword(req: Request, res: Response) {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(400).json({ success: false, message: 'Token and new password are required' });
  }

  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT id, reset_token_expiry FROM users WHERE reset_token = ?', [token]);
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid password reset token' });
    }

    if (user.reset_token_expiry < Date.now()) {
      return res.status(400).json({ success: false, message: 'Password reset token expired' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await runQuery(sysDb, 
      'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expiry = NULL WHERE id = ?',
      [hash, user.id]
    );

    return res.status(200).json({ success: true, message: 'Password reset successful! You can now log in.' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function enable2FA(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT email FROM users WHERE id = ?', [req.user.id]);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const { secret, qrCodeUrl } = await generateTOTPSecret(user.email);
    // Cache secret temporarily in DB (we don't activate 2FA until they verify it works!)
    await runQuery(sysDb, 'UPDATE users SET two_factor_secret = ? WHERE id = ?', [secret, req.user.id]);

    return res.status(200).json({ success: true, qrCodeUrl, secret });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function verify2FA(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const { code } = req.body;
  if (!code) return res.status(400).json({ success: false, message: '2FA code required' });

  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT two_factor_secret FROM users WHERE id = ?', [req.user.id]);
    if (!user || !user.two_factor_secret) {
      return res.status(400).json({ success: false, message: '2FA has not been set up yet' });
    }

    const verified = verifyTOTPToken(user.two_factor_secret, code);
    if (!verified) {
      return res.status(400).json({ success: false, message: 'Invalid 2FA OTP code. Verification failed.' });
    }

    await runQuery(sysDb, 'UPDATE users SET two_factor_enabled = 1 WHERE id = ?', [req.user.id]);

    return res.status(200).json({ success: true, message: 'Two-Factor Authentication activated successfully!' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function disable2FA(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const sysDb = getSystemDb();
  try {
    await runQuery(sysDb, 'UPDATE users SET two_factor_enabled = 0, two_factor_secret = NULL WHERE id = ?', [req.user.id]);
    return res.status(200).json({ success: true, message: 'Two-Factor Authentication disabled successfully.' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

// User Management Actions (Admin/Super Admin only)
export async function getUsers(req: AuthenticatedRequest, res: Response) {
  const sysDb = getSystemDb();
  try {
    const users = await allQuery(sysDb, 'SELECT id, username, email, role, is_verified, created_at FROM users');
    return res.status(200).json({ success: true, users });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function updateUserRole(req: AuthenticatedRequest, res: Response) {
  const { userId } = req.params;
  const { role } = req.body;
  
  if (!role) {
    return res.status(400).json({ success: false, message: 'Role is required' });
  }

  const sysDb = getSystemDb();
  try {
    // Restrict Admin to not alter Super Admins
    const targetUser = await getQuery(sysDb, 'SELECT role FROM users WHERE id = ?', [userId]);
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (targetUser.role === 'Super Admin' && req.user?.role !== 'Super Admin') {
      return res.status(403).json({ success: false, message: 'Only Super Admins can alter other Super Admin accounts' });
    }

    await runQuery(sysDb, 'UPDATE users SET role = ? WHERE id = ?', [role, userId]);
    return res.status(200).json({ success: true, message: `User role updated to '${role}' successfully.` });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}

export async function changePassword(req: AuthenticatedRequest, res: Response) {
  if (!req.user) return res.sendStatus(401);
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Current and new password are required' });
  }

  const sysDb = getSystemDb();
  try {
    const user = await getQuery(sysDb, 'SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const passwordMatch = await bcrypt.compare(currentPassword, user.password_hash);
    if (!passwordMatch) {
      return res.status(400).json({ success: false, message: 'Incorrect current password' });
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await runQuery(sysDb, 'UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);

    return res.status(200).json({ success: true, message: 'Password updated successfully!' });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: error.message });
  } finally {
    sysDb.close();
  }
}
