import { Router } from 'express';
import {
  getAllSchedules,
  getScheduleById,
  createSchedule,
  generateSchedule,
  generateWeekPlan,
  generateDay,
  publishSchedule,
  archiveSchedule,
  updateSchedule,
  deleteSchedule,
  createAssignment,
  deleteAssignment,
  moveAssignment,
  getScheduleConflicts,
  exportScheduleExcel,
  exportSchedulePDF,
  getDashboardStats,
} from '../controllers/schedule.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

const router = Router();

router.use(authenticate);

// Dashboard
router.get('/dashboard', requireAdmin, getDashboardStats);

// Schedules
router.get('/', getAllSchedules);
router.post('/', requireAdmin, createSchedule);
router.get('/:id', getScheduleById);
router.put('/:id', requireAdmin, updateSchedule);
router.delete('/:id', requireAdmin, deleteSchedule);
router.post('/:id/generate', requireAdmin, generateSchedule);
router.post('/:id/generate-week', requireAdmin, generateWeekPlan);
router.post('/:id/generate-day', requireAdmin, generateDay);
router.put('/:id/publish', requireAdmin, publishSchedule);
router.put('/:id/archive', requireAdmin, archiveSchedule);
router.get('/:id/conflicts', getScheduleConflicts);
router.get('/:id/export/excel', requireAdmin, exportScheduleExcel);
router.get('/:id/export/pdf', exportSchedulePDF);

// Assignments
router.post('/assignments/create', requireAdmin, createAssignment);
router.delete('/assignments/:id', requireAdmin, deleteAssignment);
router.post('/assignments/move', requireAdmin, moveAssignment);

export default router;
