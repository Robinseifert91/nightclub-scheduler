import { Router } from 'express';
import {
  getSwapRequests,
  createSwapRequest,
  approveSwapRequest,
  rejectSwapRequest,
  cancelSwapRequest,
} from '../controllers/swap.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

const router = Router();

router.use(authenticate);

router.get('/', getSwapRequests);
router.post('/', createSwapRequest);
router.put('/:id/approve', requireAdmin, approveSwapRequest);
router.put('/:id/reject', requireAdmin, rejectSwapRequest);
router.delete('/:id', cancelSwapRequest);

export default router;
