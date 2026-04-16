import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ error: 'E-Mail und Passwort erforderlich' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { positions: true, fairnessStats: true },
    });

    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Ungültige Anmeldedaten' });
      return;
    }

    const passwordValid = await bcrypt.compare(password, user.password);
    if (!passwordValid) {
      res.status(401).json({ error: 'Ungültige Anmeldedaten' });
      return;
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, name: user.name },
      process.env.JWT_SECRET!,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        firstName: user.firstName,
        lastName: user.lastName,
        status: user.status,
        role: user.role,
        phone: user.phone,
        positions: user.positions,
        fairnessStats: user.fairnessStats,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function getMe(req: AuthRequest, res: Response): Promise<void> {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      include: { positions: true, fairnessStats: true },
    });

    if (!user) {
      res.status(404).json({ error: 'Benutzer nicht gefunden' });
      return;
    }

    res.json({
      id: user.id,
      email: user.email,
      name: user.name,
      firstName: user.firstName,
      lastName: user.lastName,
      status: user.status,
      role: user.role,
      phone: user.phone,
      positions: user.positions,
      fairnessStats: user.fairnessStats,
    });
  } catch (error) {
    console.error('GetMe error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}

export async function changePassword(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Aktuelles und neues Passwort erforderlich' });
      return;
    }

    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Neues Passwort muss mindestens 6 Zeichen haben' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      res.status(404).json({ error: 'Benutzer nicht gefunden' });
      return;
    }

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) {
      res.status(400).json({ error: 'Aktuelles Passwort ist falsch' });
      return;
    }

    const hashed = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: req.user!.id }, data: { password: hashed } });

    res.json({ message: 'Passwort erfolgreich geändert' });
  } catch (error) {
    console.error('ChangePassword error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}


/** PUT /api/auth/status – Employee sets own Krank/Urlaub/Aktiv status */
export async function updateMyStatus(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req as any).user?.id;
    if (!userId) { res.status(401).json({ error: 'Nicht angemeldet' }); return; }

    const { status, statusFrom, statusUntil } = req.body as {
      status: string; statusFrom?: string; statusUntil?: string;
    };

    const allowed = ['Aktiv', 'Krank', 'Urlaub'];
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Ungültiger Status' });
      return;
    }
    if ((status === 'Krank' || status === 'Urlaub') && (!statusFrom || !statusUntil)) {
      res.status(400).json({ error: `Status „${status}" erfordert Von- und Bis-Datum` });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        status,
        statusFrom: statusFrom ? new Date(statusFrom) : null,
        statusUntil: statusUntil ? new Date(statusUntil) : null,
      },
      select: { id: true, status: true, statusFrom: true, statusUntil: true },
    });

    res.json(updated);
  } catch (error) {
    console.error('UpdateMyStatus error:', error);
    res.status(500).json({ error: 'Server-Fehler' });
  }
}
