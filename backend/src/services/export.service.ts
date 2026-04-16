import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { prisma } from '../lib/prisma';

async function loadScheduleData(scheduleId: string) {
  return prisma.weeklySchedule.findUnique({
    where: { id: scheduleId },
    include: {
      shifts: {
        include: {
          slots: { include: { position: true } },
          assignments: {
            include: {
              user: { select: { name: true } },
              slot: { include: { position: true } },
            },
          },
        },
        orderBy: { date: 'asc' },
      },
    },
  });
}

export async function exportToExcel(scheduleId: string, res: Response): Promise<void> {
  const schedule = await loadScheduleData(scheduleId);
  if (!schedule) throw new Error('Dienstplan nicht gefunden');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Nightclub Scheduler';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Dienstplan', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true },
  });

  const headerStyle: Partial<ExcelJS.Style> = {
    font: { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1a1a2e' } },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
    border: {
      top: { style: 'thin', color: { argb: 'FF333355' } },
      left: { style: 'thin', color: { argb: 'FF333355' } },
      bottom: { style: 'thin', color: { argb: 'FF333355' } },
      right: { style: 'thin', color: { argb: 'FF333355' } },
    },
  };

  const weekStr = `${formatDate(schedule.weekStart)} – ${formatDate(schedule.weekEnd)}`;
  sheet.mergeCells(1, 1, 1, 8);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = `Dienstplan KW ${getWeekNumber(schedule.weekStart)} · ${weekStr}`;
  titleCell.style = {
    ...headerStyle,
    font: { bold: true, color: { argb: 'FFFFFFFF' }, size: 14 },
  };
  sheet.getRow(1).height = 30;

  // Score row
  sheet.mergeCells(2, 1, 2, 8);
  const scoreCell = sheet.getCell(2, 1);
  scoreCell.value = `Plan-Qualität: ${schedule.score ?? 0}% · Status: ${schedule.status}`;
  scoreCell.style = {
    font: { italic: true, color: { argb: 'FF666688' }, size: 10 },
    alignment: { horizontal: 'center' },
  };
  sheet.getRow(2).height = 18;

  // Column headers
  const headers = ['Datum', 'Uhrzeit', 'Position', 'Mitarbeiter 1', 'Mitarbeiter 2', 'Mitarbeiter 3', 'Mitarbeiter 4', 'Notizen'];
  const headerRow = sheet.getRow(3);
  headers.forEach((h, i) => {
    headerRow.getCell(i + 1).value = h;
    headerRow.getCell(i + 1).style = headerStyle;
  });
  headerRow.height = 25;

  sheet.columns = [
    { key: 'date', width: 16 },
    { key: 'time', width: 14 },
    { key: 'position', width: 14 },
    { key: 'emp1', width: 18 },
    { key: 'emp2', width: 18 },
    { key: 'emp3', width: 18 },
    { key: 'emp4', width: 18 },
    { key: 'notes', width: 20 },
  ];

  let rowIdx = 4;
  const posColors: Record<string, string> = {
    'Bar 1': 'FFdbeafe',
    'Bar 2': 'FFede9fe',
    'Bar 3': 'FFcffafe',
    Security: 'FFfee2e2',
    Floor: 'FFfef3c7',
    Kasse: 'FFd1fae5',
  };

  for (const shift of schedule.shifts) {
    const dateLabel = new Intl.DateTimeFormat('de-DE', {
      weekday: 'long', day: '2-digit', month: '2-digit',
    }).format(new Date(shift.date));
    const timeLabel = `${shift.startTime} – ${shift.endTime}`;

    for (const slot of shift.slots) {
      const slotAssignments = shift.assignments.filter((a) => a.slotId === slot.id);
      const row = sheet.getRow(rowIdx);

      row.getCell(1).value = dateLabel;
      row.getCell(2).value = timeLabel;
      row.getCell(3).value = slot.position.name;

      slotAssignments.forEach((a, i) => {
        if (i < 4) row.getCell(4 + i).value = a.user.name;
      });

      const bgColor = posColors[slot.position.name] || 'FFF5F5F5';
      [1, 2, 3, 4, 5, 6, 7, 8].forEach((col) => {
        const cell = row.getCell(col);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFDDDDDD' } },
          bottom: { style: 'thin', color: { argb: 'FFDDDDDD' } },
          left: { style: 'thin', color: { argb: 'FFDDDDDD' } },
          right: { style: 'thin', color: { argb: 'FFDDDDDD' } },
        };
        cell.alignment = { vertical: 'middle', wrapText: true };
      });

      row.height = 22;
      rowIdx++;
    }

    // Empty separator row between shifts
    sheet.getRow(rowIdx).height = 6;
    rowIdx++;
  }

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="dienstplan-kw${getWeekNumber(schedule.weekStart)}.xlsx"`);

  await workbook.xlsx.write(res);
}

export async function exportToPDF(scheduleId: string, res: Response): Promise<void> {
  const schedule = await loadScheduleData(scheduleId);
  if (!schedule) throw new Error('Dienstplan nicht gefunden');

  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="dienstplan-kw${getWeekNumber(schedule.weekStart)}.pdf"`
  );

  doc.pipe(res);

  const weekStr = `${formatDate(schedule.weekStart)} – ${formatDate(schedule.weekEnd)}`;
  const pageWidth = doc.page.width - 60;

  // Title
  doc
    .rect(30, 30, pageWidth, 36)
    .fill('#1a1a2e')
    .fillColor('white')
    .fontSize(16)
    .font('Helvetica-Bold')
    .text(`Dienstplan KW ${getWeekNumber(schedule.weekStart)} · ${weekStr}`, 40, 40, {
      width: pageWidth - 20,
    });

  doc.fillColor('#555577').fontSize(9).text(
    `Plan-Qualität: ${schedule.score ?? 0}% | Status: ${schedule.status} | Erstellt: ${new Date().toLocaleDateString('de-DE')}`,
    40,
    72
  );

  let y = 90;
  const posColors: Record<string, string> = {
    'Bar 1': '#dbeafe',
    'Bar 2': '#ede9fe',
    'Bar 3': '#cffafe',
    Security: '#fee2e2',
    Floor: '#fef3c7',
    Kasse: '#d1fae5',
  };

  const colWidths = [110, 80, 70, 120, 120, 120, 120];
  const cols = ['Datum', 'Uhrzeit', 'Position', 'Mitarbeiter 1', 'Mitarbeiter 2', 'Mitarbeiter 3', 'Mitarbeiter 4'];

  // Table header
  doc.rect(30, y, pageWidth, 18).fill('#16213e');
  let x = 30;
  doc.fillColor('white').fontSize(8).font('Helvetica-Bold');
  cols.forEach((col, i) => {
    doc.text(col, x + 3, y + 5, { width: colWidths[i] - 3, ellipsis: true });
    x += colWidths[i];
  });
  y += 20;

  for (const shift of schedule.shifts) {
    const dateLabel = new Intl.DateTimeFormat('de-DE', {
      weekday: 'short', day: '2-digit', month: '2-digit',
    }).format(new Date(shift.date));

    for (const slot of shift.slots) {
      if (y > doc.page.height - 60) {
        doc.addPage({ layout: 'landscape', margin: 30 });
        y = 40;
      }

      const bg = posColors[slot.position.name] ?? '#f5f5f5';
      const slotEmps = shift.assignments.filter((a) => a.slotId === slot.id);

      doc.rect(30, y, pageWidth, 16).fill(bg).stroke('#dddddd');

      x = 30;
      doc.fillColor('#111111').fontSize(7.5).font('Helvetica');
      const rowData = [
        dateLabel,
        `${shift.startTime}–${shift.endTime}`,
        slot.position.name,
        slotEmps[0]?.user.name ?? '—',
        slotEmps[1]?.user.name ?? '—',
        slotEmps[2]?.user.name ?? '—',
        slotEmps[3]?.user.name ?? '—',
      ];
      rowData.forEach((val, i) => {
        doc.text(val, x + 3, y + 4, { width: colWidths[i] - 5, ellipsis: true });
        x += colWidths[i];
      });
      y += 17;
    }
    y += 5;
  }

  // Footer
  doc
    .fillColor('#999999')
    .fontSize(8)
    .text(
      `Nightclub Scheduler · Seite 1 · Gedruckt am ${new Date().toLocaleDateString('de-DE')}`,
      30,
      doc.page.height - 25,
      { width: pageWidth, align: 'center' }
    );

  doc.end();
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
    new Date(date)
  );
}

function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(new Date(date).getFullYear(), new Date(date).getMonth(), new Date(date).getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
