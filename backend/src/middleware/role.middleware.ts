import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'ADMIN') {
    res.status(403).json({ error: 'Zugriff verweigert. Admin-Rechte erforderlich.' });
    return;
  }
  next();
}

export function requireEmployee(req: AuthRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(403).json({ error: 'Zugriff verweigert.' });
    return;
  }
  next();
}
