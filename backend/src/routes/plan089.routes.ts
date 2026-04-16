import { Router } from 'express';
import {
  listPlans089,
  getOrCreatePlan089,
  assignEmployee,
  removeAssignment,
  updateNotes,
  publishPlan089,
  generatePlan089Preview,
  applyPreview,
  getUserUpcomingAssignments,
  getUserMonthlyAssignments,
} from '../controllers/plan089.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

const router = Router();

router.use(authenticate);

router.get('/list', listPlans089);
router.get('/', getOrCreatePlan089);
router.get('/user/:userId/upcoming', getUserUpcomingAssignments);
router.get('/user/:userId/monthly', getUserMonthlyAssignments);
router.put('/:id/assign', requireAdmin, assignEmployee);
router.delete('/:id/assign', requireAdmin, removeAssignment);
router.put('/:id/notes', requireAdmin, updateNotes);
router.put('/:id/publish', requireAdmin, publishPlan089);
router.get('/:id/generate', requireAdmin, generatePlan089Preview);
router.post('/:id/apply-preview', requireAdmin, applyPreview);

export default router;
