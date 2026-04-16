import { Router } from 'express';
import {
  listSwapRequests,
  getEligiblePartners,
  createSwapRequest,
  acceptSwapRequest,
  approveSwapRequest,
  rejectSwapRequest,
  cancelSwapRequest,
} from '../controllers/plan089swap.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

const router = Router();
router.use(authenticate);

router.get('/',          listSwapRequests);
router.get('/eligible',  getEligiblePartners);
router.post('/',         createSwapRequest);
router.put('/:id/accept', acceptSwapRequest);
router.put('/:id/approve', requireAdmin, approveSwapRequest);
router.put('/:id/reject',  requireAdmin, rejectSwapRequest);
router.delete('/:id',    cancelSwapRequest);

export default router;
