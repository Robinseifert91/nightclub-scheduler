import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import availabilityRoutes from './routes/availability.routes';
import scheduleRoutes from './routes/schedule.routes';
import swapRoutes from './routes/swap.routes';
import plan089Routes from './routes/plan089.routes';
import plan089SwapRoutes from './routes/plan089swap.routes';
import pushRoutes from './routes/push.routes';
import notificationsRoutes from './routes/notifications.routes';
import vacationRoutes from './routes/vacation.routes';

const app = express();
const PORT = process.env.PORT || 4000;

// Security middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(',').map(s => s.trim())
      : ['http://localhost:3000', 'http://192.168.2.85:3000'],
    credentials: true,
  })
);

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500,
  message: { error: 'Zu viele Anfragen, bitte versuche es später erneut.' },
});
app.use('/api', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Zu viele Anmeldeversuche, bitte versuche es in 15 Minuten erneut.' },
});
app.use('/api/auth/login', authLimiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Logging
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Health check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/schedules', scheduleRoutes);
app.use('/api/swaps', swapRoutes);
app.use('/api/plan089', plan089Routes);
app.use('/api/plan089-swaps', plan089SwapRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/vacations', vacationRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Route nicht gefunden' });
});

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Interner Server-Fehler' });
});

app.listen(PORT, () => {
  console.log(`\n🌙 Nightclub Scheduler Backend`);
  console.log(`   Port: ${PORT}`);
  console.log(`   Env:  ${process.env.NODE_ENV || 'development'}`);
  console.log(`   URL:  http://localhost:${PORT}\n`);
});

export default app;
