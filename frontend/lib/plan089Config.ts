// Shared plan-089 row definitions used by multiple pages

export type RowDef =
  | { type: 'header'; key: string; label: string }
  | { type: 'row'; key: string; label: string; startTimes: (string | null)[]; bauchladenOnly?: true };

// Indices: 0=Mo, 1=Di, 2=Mi, 3=Do, 4=Fr, 5=Sa, 6=So
export const PLAN_ROWS: RowDef[] = [
  { type: 'header', key: 'H_MBAR',    label: 'M-Bar' },
  { type: 'row',    key: 'M1_FR',     label: 'M1 (fr)',         startTimes: ['20:30','20:30','20:30','20:30','20:30','20:30',null] },
  { type: 'row',    key: 'M1_SP',     label: 'M1 (sp)',         startTimes: ['23:30','23:30','23:30','23:30','23:00','23:00',null] },
  { type: 'row',    key: 'M2_FR',     label: 'M2 (fr)',         startTimes: ['20:30','20:30','20:30','20:30','20:30','20:30',null] },
  { type: 'row',    key: 'M2_SP',     label: 'M2 (sp)',         startTimes: ['23:30','23:30','23:30','23:30','23:00','23:00',null] },
  { type: 'header', key: 'H_BAR5',    label: 'Bar 5' },
  { type: 'row',    key: 'BAR5_1',    label: 'Bar 5',           startTimes: ['23:30','23:30','23:30','23:30','22:30','22:30',null] },
  { type: 'header', key: 'H_BAR4',    label: 'Bar 4' },
  { type: 'row',    key: 'BAR4_FR',   label: 'Bar 4 (fr)',      startTimes: ['23:00','23:00','23:00','22:30','22:30','22:30',null] },
  { type: 'row',    key: 'BAR4_SP',   label: 'Bar 4 (sp)',      startTimes: ['23:30','23:30','23:30','23:30','23:00','23:00',null] },
  { type: 'row',    key: 'BAR4_SRV',  label: 'Bar 4 (Service)', startTimes: [null,null,null,null,null,null,null] },
  { type: 'header', key: 'H_DJ',      label: 'DJ' },
  { type: 'row',    key: 'DJ_FR',     label: 'DJ (fr)',         startTimes: ['22:00','22:00','22:00','22:00','22:00','22:00',null] },
  { type: 'row',    key: 'DJ_SP',     label: 'DJ (sp)',         startTimes: ['23:30','23:30','23:30','23:30','23:00','23:00',null] },
  { type: 'header', key: 'H_BAR1',    label: 'Bar 1' },
  { type: 'row',    key: 'BAR1_1',    label: 'Bar 1',           startTimes: ['23:00','23:00','23:00','22:30','22:30','22:30',null] },
  { type: 'header', key: 'H_BAUCH',   label: 'Bauchladen' },
  { type: 'row',    key: 'BAUCH',     label: 'Bauchladen',      startTimes: [null,null,null,null,'23:00','23:00',null], bauchladenOnly: true },
  { type: 'header', key: 'H_GARTEN',  label: 'Garten' },
  { type: 'row',    key: 'GARTEN1',   label: 'Garten 1',        startTimes: ['22:00','22:00','22:00','22:00','22:00','22:00',null] },
  { type: 'header', key: 'H_SCHNAPS', label: 'Schnaps' },
  { type: 'row',    key: 'SCHNAPS',   label: 'Schnaps Bar',     startTimes: ['23:00','23:00','23:00','22:30','22:30','22:30',null] },
  { type: 'header', key: 'H_SRV',     label: 'Service' },
  { type: 'row',    key: 'SRV1',      label: 'Service I',       startTimes: ['22:00','22:00','22:00','22:00','22:00','22:00',null] },
  { type: 'row',    key: 'SRV2',      label: 'Service II',      startTimes: ['23:00','23:00','23:00','22:30','22:30','22:30',null] },
  { type: 'row',    key: 'SRV3',      label: 'Service III',     startTimes: ['23:30','23:30','23:30','23:30','23:00','23:00',null] },
  { type: 'header', key: 'H_BL',      label: 'Betriebsleitung' },
  { type: 'row',    key: 'BL_FR',     label: 'BL (fr)',         startTimes: ['18:00','18:00','18:00','18:00','18:00','18:00',null] },
  { type: 'row',    key: 'BL_SP',     label: 'BL (sp)',         startTimes: ['24:00','24:00','24:00','24:00','24:00','24:00',null] },
];

export const DAY_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export const BAR_GROUPS = [
  { key: 'MBAR',    label: 'M-Bar'      },
  { key: 'BAR5',    label: 'Bar 5'      },
  { key: 'BAR4',    label: 'Bar 4'      },
  { key: 'DJ',      label: 'DJ'         },
  { key: 'BAR1',    label: 'Bar 1'      },
  { key: 'BAUCH',   label: 'Bauchladen' },
  { key: 'GARTEN',  label: 'Garten'     },
  { key: 'SCHNAPS', label: 'Schnaps'    },
  { key: 'SRV',     label: 'Service'    },
  { key: 'BL',      label: 'BL'         },
];

export function getRowMeta(rowKey: string) {
  const row = PLAN_ROWS.find(r => r.type === 'row' && r.key === rowKey);
  return row?.type === 'row' ? row : null;
}

// Verbindliche Aktivierungsregeln nach Wochentag (0=Mo…5=Sa) – spiegelt Backend
export const ACTIVE_BY_DAY: Record<number, string[]> = {
  0: ['M1_FR','M2_SP','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','SRV1','BL_FR','BL_SP'],
  1: ['M1_FR','M1_SP','M2_SP','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','SRV1','SCHNAPS','BL_FR','BL_SP'],
  2: ['M1_FR','M1_SP','M2_SP','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','SRV1','SCHNAPS','GARTEN1','BL_FR','BL_SP'],
  3: ['M1_FR','M1_SP','M2_SP','BAR5_1','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','BAR1_1','BAUCH','GARTEN1','SCHNAPS','SRV1','SRV2','BL_FR','BL_SP'],
  4: ['M1_FR','M1_SP','M2_FR','M2_SP','BAR5_1','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','DJ_SP','BAR1_1','BAUCH','GARTEN1','SCHNAPS','SRV1','SRV2','BL_FR','BL_SP'],
  5: ['M1_FR','M1_SP','M2_FR','M2_SP','BAR5_1','BAR4_FR','BAR4_SP','BAR4_SRV','DJ_FR','DJ_SP','BAR1_1','BAUCH','GARTEN1','SCHNAPS','SRV1','SRV2','BL_FR','BL_SP'],
};

/** Ist diese Zeile an diesem Wochentag im Standard-Betrieb aktiv?
 *  SRV3 ist niemals aktiv. Sonntag (dayIndex=6) immer false. */
export function isActiveOnDay(rowKey: string, dayIndex: number): boolean {
  if (rowKey === 'SRV3') return false;
  if (dayIndex >= 6) return false;
  return (ACTIVE_BY_DAY[dayIndex] ?? []).includes(rowKey);
}

export function getBarGroupLabel(rowKey: string): string {
  let lastHeader = '';
  for (const row of PLAN_ROWS) {
    if (row.type === 'header') lastHeader = row.label;
    if (row.type === 'row' && row.key === rowKey) return lastHeader;
  }
  return '';
}
