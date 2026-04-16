import { Router } from 'express';
import { getVapidPublicKey, subscribePush, unsubscribePush } from '../controllers/push.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

router.get('/vapid-public-key', getVapidPublicKey);
router.use(authenticate);
router.post('/subscribe', subscribePush);
router.post('/unsubscribe', unsubscribePush);

export default router;
