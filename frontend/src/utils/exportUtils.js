import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { formatMinutes } from './attendanceUtils';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportCompanyReportPDF(reportData) {
  const { year, month, department, totals, rows } = reportData;
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
  const doc = new jsPDF({ orientation: 'landscape' });

  doc.setFontSize(18);
  doc.setTextColor(20, 36, 71);
  doc.text('PATHUMI GARMENT', 14, 16);

  doc.setFontSize(12);
  doc.setTextColor(60, 70, 90);
  doc.text(`Monthly Attendance Report — ${monthLabel}`, 14, 23);

  doc.setFontSize(9);
  doc.text(
    `Department: ${department || 'ALL'}  |  Generated: ${new Date().toLocaleString()}`,
    14,
    29
  );

  autoTable(doc, {
    startY: 34,
    head: [[
      'Emp ID',
      'Employee Name',
      'Designation',
      'Dept',
      'Working Days',
      'Present',
      'Absent',
      'Half Day',
      'Leave',
      'Missing',
      'Working Hrs',
      'OT Hrs',
    ]],
    body: rows.map((r) => [
      r.employeeId,
      r.fullName,
      r.designation,
      r.department,
      r.totalWorkingDays,
      r.presentDays,
      r.absentDays,
      r.halfDays,
      r.leaveDays,
      r.missingDays,
      formatMinutes(r.totalWorkingMinutes),
      formatMinutes(r.totalOvertimeMinutes),
    ]),
    foot: [[
      'TOTAL',
      `${totals.totalEmployees} Employees`,
      '',
      '',
      totals.totalWorkingDays,
      totals.totalPresentDays,
      totals.totalAbsentDays,
      totals.totalHalfDays,
      totals.totalLeaveDays,
      totals.totalMissingRecords,
      formatMinutes(totals.totalWorkingMinutes),
      formatMinutes(totals.totalOvertimeMinutes),
    ]],
    headStyles: { fillColor: [24, 53, 28], textColor: 255, fontSize: 8.5 },
    footStyles: { fillColor: [242, 247, 242], textColor: [24, 53, 28], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
  });

  doc.save(`Pathumi_Company_Attendance_${year}_${String(month).padStart(2, '0')}.pdf`);
}

export async function exportCompanyReportExcel(reportData) {
  const { year, month, department, totals, rows } = reportData;
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Monthly Report');

  sheet.mergeCells('A1:K1');
  sheet.getCell('A1').value = 'Pathumi Garment — Monthly Attendance Report';
  sheet.getCell('A1').font = { size: 14, bold: true, color: { argb: 'FF142447' } };

  sheet.mergeCells('A2:K2');
  sheet.getCell('A2').value = `Period: ${monthLabel} | Department: ${department || 'ALL'} | Generated: ${new Date().toLocaleString()}`;
  sheet.getCell('A2').font = { size: 10, color: { argb: 'FF475569' } };

  sheet.addRow([]);
  const headerRow = sheet.addRow([
    'Employee ID',
    'Full Name',
    'Designation',
    'Department',
    'Working Days',
    'Present Days',
    'Absent Days',
    'Half Days',
    'Leave Days',
    'Missing Records',
    'Working Hours',
    'OT Hours',
  ]);

  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18351C' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  for (const r of rows) {
    sheet.addRow([
      r.employeeId,
      r.fullName,
      r.designation,
      r.department,
      r.totalWorkingDays,
      r.presentDays,
      r.absentDays,
      r.halfDays,
      r.leaveDays,
      r.missingDays,
      formatMinutes(r.totalWorkingMinutes),
      formatMinutes(r.totalOvertimeMinutes),
    ]);
  }

  const totalRow = sheet.addRow([
    'TOTAL',
    `${totals.totalEmployees} Employees`,
    '',
    '',
    totals.totalWorkingDays,
    totals.totalPresentDays,
    totals.totalAbsentDays,
    totals.totalHalfDays,
    totals.totalLeaveDays,
    totals.totalMissingRecords,
    formatMinutes(totals.totalWorkingMinutes),
    formatMinutes(totals.totalOvertimeMinutes),
  ]);
  totalRow.font = { bold: true };

  sheet.columns.forEach((col) => {
    col.width = 16;
  });
  sheet.getColumn(2).width = 26;
  sheet.getColumn(3).width = 24;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `Pathumi_Company_Attendance_${year}_${String(month).padStart(2, '0')}.xlsx`);
}

export function exportEmployeeReportPDF(reportData) {
  const { employee, year, month, summary, dailyBreakdown } = reportData;
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
  const doc = new jsPDF();

  doc.setFontSize(16);
  doc.setTextColor(20, 36, 71);
  doc.text('PATHUMI GARMENT', 14, 15);

  doc.setFontSize(11);
  doc.text(`Employee Monthly Attendance Report — ${monthLabel}`, 14, 22);

  doc.setFontSize(9.5);
  doc.setTextColor(50, 60, 75);
  doc.text(`Employee: ${employee.employeeId} - ${employee.fullName}`, 14, 29);
  doc.text(`Designation: ${employee.designation}  |  Department: ${employee.department}`, 14, 34);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 39);

  autoTable(doc, {
    startY: 44,
    head: [['Date', 'Schedule', 'Get-In', 'Get-Out', 'Break', 'Working Hrs', 'OT Hrs', 'Status', 'Remarks']],
    body: dailyBreakdown.map((d) => [
      d.isAllocatedFromOtherMonth ? `${d.date} (Allocated)` : d.date,
      d.scheduleName || '-',
      d.getIn || '-',
      d.getOut || '-',
      d.breakMinutes ? `${d.breakMinutes}m` : '-',
      formatMinutes(d.workingMinutes),
      formatMinutes(d.overtimeMinutes),
      d.status.replace(/_/g, ' '),
      d.remarks || '',
    ]),
    headStyles: { fillColor: [24, 53, 28], textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 2 },
  });

  const finalY = doc.lastAutoTable.finalY + 8;
  doc.setFontSize(9.5);
  doc.setTextColor(20, 36, 71);
  doc.text(
    `Summary: Present: ${summary.presentDays} | Absent: ${summary.absentDays} | Half Days: ${summary.halfDays} | Leave: ${summary.leaveDays} | Working: ${formatMinutes(summary.totalWorkingMinutes)} | OT: ${formatMinutes(summary.totalOvertimeMinutes)}`,
    14,
    Math.min(finalY, 282)
  );

  doc.save(`Pathumi_${employee.employeeId}_Attendance_${year}_${String(month).padStart(2, '0')}.pdf`);
}

export async function exportEmployeeReportExcel(reportData) {
  const { employee, year, month, summary, dailyBreakdown } = reportData;
  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(`${employee.employeeId} Attendance`);

  sheet.mergeCells('A1:H1');
  sheet.getCell('A1').value = `Pathumi Garment — ${employee.employeeId} (${employee.fullName})`;
  sheet.getCell('A1').font = { size: 13, bold: true, color: { argb: 'FF142447' } };

  sheet.mergeCells('A2:H2');
  sheet.getCell('A2').value = `Period: ${monthLabel} | Designation: ${employee.designation} | Department: ${employee.department}`;
  sheet.getCell('A2').font = { size: 10 };

  sheet.addRow([]);
  const headerRow = sheet.addRow([
    'Date',
    'Schedule',
    'Get-In',
    'Get-Out',
    'Break (min)',
    'Working Hours',
    'OT Hours',
    'Status',
    'Remarks',
  ]);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18351C' } };
  });

  for (const d of dailyBreakdown) {
    sheet.addRow([
      d.isAllocatedFromOtherMonth ? `${d.date} (Allocated)` : d.date,
      d.scheduleName || '-',
      d.getIn || '-',
      d.getOut || '-',
      d.breakMinutes || 0,
      formatMinutes(d.workingMinutes),
      formatMinutes(d.overtimeMinutes),
      d.status.replace(/_/g, ' '),
      d.remarks || '',
    ]);
  }

  sheet.addRow([]);
  const summaryRow = sheet.addRow([
    'SUMMARY',
    `Present: ${summary.presentDays}`,
    `Absent: ${summary.absentDays}`,
    `Half Day: ${summary.halfDays}`,
    `Working: ${formatMinutes(summary.totalWorkingMinutes)}`,
    `OT: ${formatMinutes(summary.totalOvertimeMinutes)}`,
    `Leave: ${summary.leaveDays}`,
    `Missing: ${summary.missingDays}`,
  ]);
  summaryRow.font = { bold: true };

  sheet.columns.forEach((c) => {
    c.width = 16;
  });
  sheet.getColumn(8).width = 28;

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  downloadBlob(blob, `Pathumi_${employee.employeeId}_Attendance_${year}_${String(month).padStart(2, '0')}.xlsx`);
}
