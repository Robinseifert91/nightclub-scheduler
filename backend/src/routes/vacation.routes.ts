import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';
import {
  createVacationRequest,
  listVacationRequests,
  approveVacationRequest,
  rejectVacationRequest,
  cancelVacationRequest,
} from '../controllers/vacation.controller';

const router = Router();

router.use(authenticate);

router.get('/', listVacationRequests);
router.post('/', createVacationRequest);
router.put('/:id/approve', requireAdmin, approveVacationRequest);
router.put('/:id/reject', requireAdmin, rejectVacationRequest);
router.delete('/:id', cancelVacationRequest);

export default router;
