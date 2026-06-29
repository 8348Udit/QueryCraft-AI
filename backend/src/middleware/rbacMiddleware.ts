import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authMiddleware.js';

// Roles hierarchy and check utility
const ROLE_LEVELS: Record<string, number> = {
  'Viewer': 1,
  'Analyst': 2,
  'Database Manager': 3,
  'Admin': 4,
  'Super Admin': 5
};

export function requireRole(allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const userRole = req.user.role;
    if (allowedRoles.includes(userRole)) {
      return next();
    }

    return res.status(403).json({ 
      success: false, 
      message: `Access denied. Role '${userRole}' does not have permission for this action.` 
    });
  };
}

export function requireMinimumRole(minRole: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }

    const userRole = req.user.role;
    const userLevel = ROLE_LEVELS[userRole] || 0;
    const minLevel = ROLE_LEVELS[minRole] || 99;

    if (userLevel >= minLevel) {
      return next();
    }

    return res.status(403).json({ 
      success: false, 
      message: `Access denied. Action requires at least '${minRole}' role.` 
    });
  };
}
