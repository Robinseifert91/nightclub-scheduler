'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { api, downloadBlob } from '@/lib/api';
import { WeeklySchedule, Shift, Conflict, User, Position, GenerateResult } from '@/types';
import {
  getMondayOfWeek,
  getWeekDates,
  toDateString,
  formatDate,
  getWeekNumber,
  getScoreColor,
  getScheduleStatusColor,
  getScheduleStatusLabel,
} from '@/lib/utils';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import ConflictPanel from '@/components/schedule/ConflictPanel';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

const DEFAULT_SHIFTS = [
  {
    name: 'Freitag Nacht',
    dayOffset: 4, // Friday
    startTime: '21:00',
    endTime: '05:00',
    slots: [
      { positionName: 'Bar 1', required: 2 },
      { positionName: 'Bar 2', required: 2 },
      { positionName: 'Security', required: 3 },
      { positionName: 'Floor', required: 1 },
      { positionName: 'Kasse', required: 1 },
    ],
  },
  {
    name: 'Samstag Nacht',
    dayOffset: 5, // Saturday
    startTime: '21:00',
    endTime: '06:00',
    slots: [
      { positionName: 'Bar 1', required: 3 },
      { positionName: 'Bar 2', required: 2 },
      { positionName: 'Bar 3', required: 2 },
      { positionName: 'Security', required: 4 },
      { positionName: 'Floor', required: 2 },
      { positionName: 'Kasse', required: 1 },
    ],
  },
];

export default function SchedulePage() {
  const [schedules, setSchedules] = useState<WeeklySchedule[]>([]);
  const [selectedSchedule, setSelectedSchedule] = useState<WeeklySchedule | null>(null);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [generateResult, setGenerateResult] = useState<GenerateResult | null>(null);
  const [showConflicts, setShowConflicts] = useState(true);

  // Drag & Drop state
  const [draggedAssignment, setDraggedAssignment] = useState<{
    id: string;
    userId: string;
    userName: string;
    slotId: string;
  } | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);

  // Create form
  const [createWeekStart, setCreateWeekStart] = useState(toDateString(getMondayOfWeek(new Date())));

  function showMsg(text: string, type: 'success' | 'error' = 'success') {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  }

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [sched, emps, pos] = await Promise.all([
        api.schedules.list(),
        api.users.list(),
        api.users.positions(),
      ]);
      setSchedules(sched);
      setEmployees(emps);
      setPositions(pos);

      if (sched.length > 0) {
        const detail = await api.schedules.get(sched[0].id);
        setSelectedSchedule(detail);
        setConflicts(detail.conflicts || []);
      }
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function selectSchedule(id: string) {
    try {
      const detail = await api.schedules.get(id);
      setSelectedSchedule(detail);
      setConflicts(detail.conflicts || []);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }

  async function createSchedule() {
    try {
      const weekStart = new Date(createWeekStart);
      const shiftPayload = DEFAULT_SHIFTS.map((tmpl) => {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + tmpl.dayOffset);
        return {
          date: toDateString(date),
          startTime: tmpl.startTime,
          endTime: tmpl.endTime,
          name: tmpl.name,
          slots: tmpl.slots.map((sl) => ({
            positionId: positions.find((p) => p.name === sl.positionName)?.id || '',
            required: sl.required,
          })).filter((sl) => sl.positionId),
        };
      });

      const created = await api.schedules.create({ weekStart: createWeekStart, shifts: shiftPayload });
      setShowCreateModal(false);
      showMsg('Dienstplan erstellt!');
      await loadData();
      await selectSchedule(created.id);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }

  async function generateSchedule() {
    if (!selectedSchedule) return;
    setIsGenerating(true);
    try {
      const result = await api.schedules.generate(selectedSchedule.id);
      setGenerateResult(result);
      setShowGenerateModal(true);
      const detail = await api.schedules.get(selectedSchedule.id);
      setSelectedSchedule(detail);
      setConflicts(result.conflicts || []);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    } finally {
      setIsGenerating(false);
    }
  }

  async function publishSchedule() {
    if (!selectedSchedule) return;
    try {
      await api.schedules.publish(selectedSchedule.id);
      showMsg('Dienstplan veröffentlicht!');
      await loadData();
      setSelectedSchedule((prev) => prev ? { ...prev, status: 'PUBLISHED' } : prev);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }

  async function deleteAssignment(assignmentId: string) {
    try {
      await api.assignments.delete(assignmentId);
      const detail = await api.schedules.get(selectedSchedule!.id);
      setSelectedSchedule(detail);
      setConflicts(detail.conflicts || []);
    } catch (err: any) {
      showMsg('Fehler: ' + err.message, 'error');
    }
  }

  // Drag & Drop handlers
  function handleDragStart(assignment: { id: string; userId: string; userName: string; slotId: string }) {
    setDraggedAssignment(assignment);
  }

  function handleDragEnd() {
    setDraggedAssignment(null);
    setDragOverSlot(null);
  }

  async function handleDrop(targetSlotId: string, targetShiftId: string) {
    if (!draggedAssignment) return;
    if (draggedAssignment.slotId === targetSlotId) return;

    try {
      await api.assignments.move({
        assignmentId: draggedAssignment.id,
        newSlotId: targetSlotId,
        newShiftId: targetShiftId,
      });
      const detail = await api.schedules.get(selectedSchedule!.id);
      setSelectedSchedule(detail);
      setConflicts(detail.conflicts || []);
      showMsg('Zuweisung verschoben');
    } catch (err: any) {
      showMsg(err.message, 'error');
    } finally {
      setDraggedAssignment(null);
      setDragOverSlot(null);
    }
  }

  async function exportExcel() {
    if (!selectedSchedule) return;
    setIsExporting(true);
    try {
      const blob = await api.schedules.exportExcel(selectedSchedule.id);
      downloadBlob(blob as Blob, `dienstplan-kw${getWeekNumber(new Date(selectedSchedule.weekStart))}.xlsx`);
    } catch (err: any) {
      showMsg('Export fehlgeschlagen: ' + err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  }

  async function exportPDF() {
    if (!selectedSchedule) return;
    setIsExporting(true);
    try {
      const blob = await api.schedules.exportPDF(selectedSchedule.id);
      downloadBlob(blob as Blob, `dienstplan-kw${getWeekNumber(new Date(selectedSchedule.weekStart))}.pdf`);
    } catch (err: any) {
      showMsg('Export fehlgeschlagen: ' + err.message, 'error');
    } finally {
      setIsExporting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center min-h-[60vh]">
        <LoadingSpinner size="lg" text="Lade Dienstpläne..." />
      </div>
    );
  }

  return (
    <div className="px-4 py-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dienstplan</h1>
          <p className="text-sm text-gray-500 mt-0.5">Excel-ähnliche Wochenansicht mit Drag & Drop</p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setShowCreateModal(true)}>
            + Neue Woche
          </Button>
          {selectedSchedule && (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={generateSchedule}
                isLoading={isGenerating}
              >
                Auto-Generieren
              </Button>
              {selectedSchedule.status === 'DRAFT' && (
                <Button size="sm" onClick={publishSchedule}>
                  Veröffentlichen
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={exportExcel}
                isLoading={isExporting}
              >
                Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportPDF}
                isLoading={isExporting}
              >
                PDF
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Message */}
      {message && (
        <div className={`mb-4 p-3 rounded-xl text-sm font-medium fade-in ${
          message.type === 'error' ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-green-50 text-green-700 border border-green-200'
        }`}>
          {message.text}
        </div>
      )}

      {/* Schedule selector */}
      {schedules.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2 mb-6">
          {schedules.map((s) => (
            <button
              key={s.id}
              onClick={() => selectSchedule(s.id)}
              className={`flex-shrink-0 px-4 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                selectedSchedule?.id === s.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300'
              }`}
            >
              <span className="block">KW {getWeekNumber(new Date(s.weekStart))}</span>
              <span className={`text-xs ${selectedSchedule?.id === s.id ? 'text-indigo-200' : 'text-gray-400'}`}>
                {getScheduleStatusLabel(s.status)}
              </span>
            </button>
          ))}
        </div>
      )}

      {!selectedSchedule ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <p className="text-gray-500 font-medium">Noch kein Dienstplan</p>
          <Button className="mt-4" onClick={() => setShowCreateModal(true)}>
            Ersten Plan erstellen
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Schedule info bar */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-3 flex items-center gap-4 flex-wrap">
            <div>
              <span className="text-sm font-semibold text-gray-900">
                KW {getWeekNumber(new Date(selectedSchedule.weekStart))} ·{' '}
                {formatDate(selectedSchedule.weekStart)} – {formatDate(selectedSchedule.weekEnd)}
              </span>
            </div>
            <Badge variant={
              selectedSchedule.status === 'PUBLISHED' ? 'green' :
              selectedSchedule.status === 'DRAFT' ? 'yellow' : 'gray'
            }>
              {getScheduleStatusLabel(selectedSchedule.status)}
            </Badge>
            {selectedSchedule.score != null && (
              <div className={`text-sm font-semibold ${getScoreColor(selectedSchedule.score)}`}>
                Score: {selectedSchedule.score}%
              </div>
            )}
            <button
              onClick={() => setShowConflicts(!showConflicts)}
              className="ml-auto text-xs text-gray-500 hover:text-gray-800 transition-colors"
            >
              {showConflicts ? 'Konflikte ausblenden' : `Konflikte anzeigen (${conflicts.length})`}
            </button>
          </div>

          {/* Conflicts */}
          {showConflicts && conflicts.length > 0 && (
            <ConflictPanel conflicts={conflicts} onClose={() => setShowConflicts(false)} />
          )}

          {/* Week Grid - Desktop */}
          <div className="hidden md:block">
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-night-900 text-white">
                    <th className="px-4 py-3 text-left font-semibold w-32">Position</th>
                    {selectedSchedule.shifts.map((shift) => (
                      <th key={shift.id} className="px-3 py-3 text-center font-medium min-w-[160px]">
                        <div>{shift.name}</div>
                        <div className="text-xs text-white/60 font-normal mt-0.5">
                          {new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(shift.date))}
                        </div>
                        <div className="text-xs text-white/60 font-normal">
                          {shift.startTime}–{shift.endTime}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {positions.map((position) => {
                    const hasSlots = selectedSchedule.shifts.some((s) =>
                      s.slots.some((sl) => sl.positionId === position.id)
                    );
                    if (!hasSlots) return null;

                    return (
                      <tr key={position.id} className="border-t border-gray-50 hover:bg-gray-50/50 transition-colors">
                        <td className="px-4 py-3 font-medium text-gray-700 w-32">
                          <div className="flex items-center gap-2">
                            <div
                              className="w-3 h-3 rounded-full flex-shrink-0"
                              style={{ backgroundColor: position.color }}
                            />
                            {position.name}
                          </div>
                        </td>

                        {selectedSchedule.shifts.map((shift) => {
                          const slot = shift.slots.find((s) => s.positionId === position.id);
                          if (!slot) {
                            return <td key={shift.id} className="px-3 py-2 text-center text-gray-200">—</td>;
                          }

                          const slotAssignments = shift.assignments.filter((a) => a.slotId === slot.id);
                          const filled = slotAssignments.length;
                          const required = slot.required;
                          const isDragOver = dragOverSlot === slot.id;

                          return (
                            <td
                              key={shift.id}
                              className={`px-2 py-2 align-top transition-all ${isDragOver ? 'bg-indigo-50 ring-1 ring-inset ring-indigo-400' : ''}`}
                              onDragOver={(e) => { e.preventDefault(); setDragOverSlot(slot.id); }}
                              onDragLeave={() => setDragOverSlot(null)}
                              onDrop={() => handleDrop(slot.id, shift.id)}
                            >
                              <div className="min-h-[60px]">
                                {/* Fill indicator */}
                                <div className={`text-[10px] font-medium mb-1.5 flex items-center gap-1 ${
                                  filled >= required ? 'text-green-600' : 'text-red-500'
                                }`}>
                                  <div className={`w-1.5 h-1.5 rounded-full ${filled >= required ? 'bg-green-500' : 'bg-red-500'}`} />
                                  {filled}/{required}
                                </div>

                                {/* Employee chips */}
                                <div className="flex flex-col gap-1">
                                  {slotAssignments.map((a) => (
                                    <div
                                      key={a.id}
                                      draggable
                                      onDragStart={() => handleDragStart({
                                        id: a.id,
                                        userId: a.userId,
                                        userName: a.user.name,
                                        slotId: slot.id,
                                      })}
                                      onDragEnd={handleDragEnd}
                                      className={`shift-chip text-white text-[11px] ${a.isManual ? 'ring-1 ring-white/40' : ''}`}
                                      style={{ backgroundColor: position.color }}
                                      title={`${a.user.name}${a.isManual ? ' (manuell)' : ''} — Score: ${a.score?.toFixed(0) ?? '—'}`}
                                    >
                                      <span className="flex-1 truncate">{a.user.name}</span>
                                      <button
                                        onClick={(e) => { e.stopPropagation(); deleteAssignment(a.id); }}
                                        className="flex-shrink-0 opacity-60 hover:opacity-100 ml-1"
                                        title="Entfernen"
                                      >
                                        ×
                                      </button>
                                    </div>
                                  ))}
                                </div>

                                {/* Add employee button */}
                                {selectedSchedule.status === 'DRAFT' && (
                                  <AddEmployeeButton
                                    shift={shift}
                                    slot={slot}
                                    employees={employees}
                                    existingAssignments={shift.assignments}
                                    onAdd={async (userId) => {
                                      await api.assignments.create({ userId, shiftId: shift.id, slotId: slot.id });
                                      const detail = await api.schedules.get(selectedSchedule.id);
                                      setSelectedSchedule(detail);
                                      setConflicts(detail.conflicts || []);
                                    }}
                                  />
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile view - card layout */}
          <div className="md:hidden space-y-4">
            {selectedSchedule.shifts.map((shift) => (
              <div key={shift.id} className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="bg-night-900 text-white px-4 py-3">
                  <p className="font-semibold">{shift.name}</p>
                  <p className="text-xs text-white/60">
                    {new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(shift.date))}
                    {' · '}{shift.startTime}–{shift.endTime} Uhr
                  </p>
                </div>

                <div className="divide-y divide-gray-50">
                  {shift.slots.map((slot) => {
                    const slotAssignments = shift.assignments.filter((a) => a.slotId === slot.id);
                    const filled = slotAssignments.length;

                    return (
                      <div key={slot.id} className="px-4 py-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: slot.position.color }} />
                            <span className="text-sm font-medium text-gray-700">{slot.position.name}</span>
                          </div>
                          <span className={`text-xs font-medium ${filled >= slot.required ? 'text-green-600' : 'text-red-500'}`}>
                            {filled}/{slot.required}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {slotAssignments.map((a) => (
                            <div
                              key={a.id}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-white text-xs font-medium"
                              style={{ backgroundColor: slot.position.color }}
                            >
                              {a.user.name}
                              {selectedSchedule.status === 'DRAFT' && (
                                <button onClick={() => deleteAssignment(a.id)} className="opacity-70 hover:opacity-100">×</button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create schedule modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Neue Woche erstellen"
        footer={
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setShowCreateModal(false)}>
              Abbrechen
            </Button>
            <Button className="flex-1" onClick={createSchedule} disabled={!positions.length}>
              Erstellen
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 mb-1.5 block">
              Wochenbeginn (Montag)
            </label>
            <input
              type="date"
              value={createWeekStart}
              onChange={(e) => setCreateWeekStart(e.target.value)}
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-700">
            Es werden automatisch <strong>Freitag Nacht</strong> und <strong>Samstag Nacht</strong> Schichten mit Standard-Positionen erstellt. Du kannst diese danach manuell anpassen.
          </div>
        </div>
      </Modal>

      {/* Generate result modal */}
      <Modal
        isOpen={showGenerateModal}
        onClose={() => setShowGenerateModal(false)}
        title="Automatische Planung abgeschlossen"
        footer={
          <Button className="w-full" onClick={() => setShowGenerateModal(false)}>
            Schließen
          </Button>
        }
      >
        {generateResult && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-green-50 rounded-xl p-3 text-center">
                <p className="text-2xl font-bold text-green-700">{generateResult.assignmentsCreated}</p>
                <p className="text-xs text-green-600">Zuweisungen erstellt</p>
              </div>
              <div className={`rounded-xl p-3 text-center ${
                generateResult.score >= 80 ? 'bg-green-50' : generateResult.score >= 60 ? 'bg-yellow-50' : 'bg-red-50'
              }`}>
                <p className={`text-2xl font-bold ${
                  generateResult.score >= 80 ? 'text-green-700' : generateResult.score >= 60 ? 'text-yellow-700' : 'text-red-700'
                }`}>{generateResult.score}%</p>
                <p className="text-xs text-gray-600">Plan-Score</p>
              </div>
            </div>

            {generateResult.conflicts.length > 0 && (
              <ConflictPanel conflicts={generateResult.conflicts} />
            )}

            {generateResult.suggestions.length > 0 && (
              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">Empfehlungen:</p>
                <ul className="space-y-1">
                  {generateResult.suggestions.map((s, i) => (
                    <li key={i} className="text-xs text-gray-600 flex items-start gap-2">
                      <span className="text-indigo-500 mt-0.5">•</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

// Inline AddEmployee component
function AddEmployeeButton({
  shift, slot, employees, existingAssignments, onAdd,
}: {
  shift: Shift;
  slot: any;
  employees: User[];
  existingAssignments: any[];
  onAdd: (userId: string) => Promise<void>;
}) {
  const [show, setShow] = useState(false);
  const [isAdding, setIsAdding] = useState(false);

  const assignedUserIds = new Set(existingAssignments.map((a) => a.userId));
  const eligible = employees.filter(
    (e) => !assignedUserIds.has(e.id) && e.positions.some((p) => p.id === slot.positionId)
  );

  if (eligible.length === 0) return null;

  return (
    <div className="relative mt-1">
      <button
        onClick={() => setShow(!show)}
        className="w-full text-[11px] text-gray-400 hover:text-indigo-600 py-1 rounded-lg hover:bg-indigo-50 transition-colors border border-dashed border-gray-200 hover:border-indigo-300"
      >
        + Hinzufügen
      </button>
      {show && (
        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg z-10 min-w-[160px] py-1">
          {eligible.slice(0, 8).map((emp) => (
            <button
              key={emp.id}
              disabled={isAdding}
              onClick={async () => {
                setIsAdding(true);
                await onAdd(emp.id);
                setIsAdding(false);
                setShow(false);
              }}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
            >
              {emp.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
