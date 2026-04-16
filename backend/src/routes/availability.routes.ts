import { Router } from 'express';
import {
  getMyAvailability,
  getAllAvailability,
  setAvailability,
  setBulkAvailability,
  deleteAvailability,
} from '../controllers/availability.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

const router = Router();

router.use(authenticate);

router.get('/', getMyAvailability);
router.post('/', setAvailability);
router.post('/bulk', setBulkAvailability);
router.delete('/:id', deleteAvailability);
router.get('/week/:weekStart', requireAdmin, getAllAvailability);

export default router;
