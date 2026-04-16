export type UserRole = 'ADMIN' | 'EMPLOYEE';
export type AvailabilityStatus = 'AVAILABLE' | 'UNAVAILABLE' | 'PREFERRED';
export type ScheduleStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type AssignmentStatus = 'ASSIGNED' | 'CONFIRMED' | 'DECLINED' | 'SWAPPED';
export type SwapStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type ConflictType =
  | 'UNDERSTAFFED'
  | 'OVERSTAFFED'
  | 'DUPLICATE'
  | 'RULE_VIOLATION'
  | 'WEEKLY_CAP_EXCEEDED'
  | 'FEST_UNDERASSIGNED';
export type EmploymentType = 'MINIJOB' | 'FEST';
export type WeekendPreference = 'NONE' | 'MAX_ONE' | 'PREFER_SAT' | 'PREFER_SUN';

export interface Position {
  id: string;
  name: string;
  color: string;
  minPerShift: number;
  maxPerShift: number;
  requiredStaffNormal: number;
  requiredStaffHoliday: number;
  excludeOnHoliday: boolean;
}

export interface FairnessStats {
  id: string;
  userId: string;
  totalShifts: number;
  weekendShifts: number;
  lastShiftDate: string | null;
  avgShiftsPerMonth: number;
}

export interface User {
  id: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  status: 'Aktiv' | 'Krank' | 'Urlaub' | 'Inaktiv';
  statusFrom?: string | null;
  statusUntil?: string | null;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  positions: Position[];
  fairnessStats?: FairnessStats | null;
  employmentType: EmploymentType;
  minShiftsPerWeek?: number | null;
  maxShiftsPerWeek?: number | null;
  weekendPreference: WeekendPreference;
  pairWith: string[];
}

export interface Availability {
  id: string;
  userId: string;
  date: string;
  status: AvailabilityStatus;
  preferredPositionId?: string | null;
  preferredPartnerId?: string | null;
  notes?: string | null;
  preferredBar?: string | null;
  shiftPreference?: string | null;
}

export interface ShiftSlot {
  id: string;
  shiftId: string;
  positionId: string;
  position: Position;
  required: number;
  assignments?: Assignment[];
}

export interface Assignment {
  id: string;
  userId: string;
  user: Pick<User, 'id' | 'name' | 'positions'>;
  shiftId: string;
  slotId: string;
  slot: ShiftSlot;
  status: AssignmentStatus;
  score?: number | null;
  isManual: boolean;
  notes?: string | null;
}

export interface Shift {
  id: string;
  scheduleId: string;
  date: string;
  startTime: string;
  endTime: string;
  name: string;
  slots: ShiftSlot[];
  assignments: Assignment[];
}

export interface Conflict {
  type: ConflictType;
  shiftId: string;
  slotId?: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface WeeklySchedule {
  id: string;
  weekStart: string;
  weekEnd: string;
  status: ScheduleStatus;
  score?: number | null;
  notes?: string | null;
  shifts: Shift[];
  publishedAt?: string | null;
  conflicts?: Conflict[];
}

export interface SwapRequest {
  id: string;
  fromUserId: string;
  fromUser: Pick<User, 'id' | 'name'>;
  toUserId?: string | null;
  toUser?: Pick<User, 'id' | 'name'> | null;
  assignmentId: string;
  assignment: Assignment;
  status: SwapStatus;
  reason?: string | null;
  adminNote?: string | null;
  createdAt: string;
}

export interface DashboardStats {
  totalEmployees: number;
  publishedSchedules: number;
  pendingSwaps: number;
  currentWeek: {
    id: string;
    status: ScheduleStatus;
    score: number | null;
    conflicts: number;
    understaffedDays: number;
    overstaffedDays: number;
  } | null;
  fairnessStats: (FairnessStats & { user: { name: string } })[];
}

export interface GenerateResult {
  assignmentsCreated: number;
  conflicts: Conflict[];
  score: number;
  suggestions: string[];
}

export interface Holiday {
  id: string;
  date: string;
  name: string;
  state?: string | null;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
}

export interface Plan089Assignment {
  id: string;
  planId: string;
  rowKey: string;
  dayIndex: number;
  userId: string | null;
  user: { id: string; name: string; employmentType: EmploymentType } | null;
  customName?: string | null;
}

export interface Weekly089Plan {
  id: string;
  weekStart: string;
  weekEnd: string;
  status: ScheduleStatus;
  notes?: string | null;
  specialsText?: string | null;
  infosText?: string | null;
  vaText?: string | null;
  birthdayText?: string | null;
  startTimesText?: string | null;
  changedStartTimesText?: string | null;
  dayNotes?: Record<string, string> | null;
  assignments: Plan089Assignment[];
  publishedAt?: string | null;
}

export interface Plan089PreviewAssignment {
  rowKey: string;
  dayIndex: number;
  userId: string;
  user: { id: string; name: string; employmentType: EmploymentType };
}
