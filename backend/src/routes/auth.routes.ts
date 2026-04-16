import { Router } from 'express';
import { login, getMe, changePassword, updateMyStatus } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.post('/login', login);
router.get('/me', authenticate, getMe);
router.put('/change-password', authenticate, changePassword);
router.put('/status', authenticate, updateMyStatus);

export default router;
