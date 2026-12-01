import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatAttendanceDate } from "./attendanceDate.js";

function formatHoursMinutes(value) {
  const hours = Number(value);
  if (!Number.isFinite(hours) || hours <= 0) return "0h 0m";
  const totalMinutes = Math.round(hours * 60);
  return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
}

function recordHours(record) {
  const hours = Number(record.totalHours ?? record.hours ?? 0);
  return Number.isFinite(hours) && hours > 0 ? hours : 0;
}

function getAttendancePeriod(records, requestedPeriod = "") {
  if (requestedPeriod) return requestedPeriod;
  const dates = records.map((record) => record.date).filter(Boolean).sort();
  if (dates.length === 0) return "no-dates";
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  return firstDate === lastDate ? firstDate : `${firstDate}_to_${lastDate}`;
}

export function createAttendancePdf(student, records, allRecords = records, requestedPeriod = "") {
  const pdf = new jsPDF({ orientation: "landscape", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const period = getAttendancePeriod(records, requestedPeriod);
  const accumulatedHours = allRecords.reduce(
    (total, record) => total + recordHours(record),
    0,
  );
  const formatOrDefault = (value, fallback = "Not provided") =>
    String(value || fallback);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("La Consolacion College Isabela", pageWidth / 2, 13, {
    align: "center",
  });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("QR Code-Based OJT Monitoring System", pageWidth / 2, 19, {
    align: "center",
  });
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("OJT STUDENT ATTENDANCE RECORD", pageWidth / 2, 26, {
    align: "center",
  });

  autoTable(pdf, {
    startY: 31,
    margin: { left: 14, right: 14 },
    theme: "grid",
    body: [
      [
        "Student Name",
        formatOrDefault(student.studentName),
        "Student ID",
        formatOrDefault(student.studentId),
      ],
      [
        "Course / Department",
        formatOrDefault(student.course),
        "School Year",
        formatOrDefault(student.academicYear),
      ],
      [
        "Company Assigned",
        formatOrDefault(student.company, "Not assigned"),
        "Attendance Period",
        period,
      ],
    ],
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.5,
      overflow: "linebreak",
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: 33, fontStyle: "bold" },
      1: { cellWidth: 100 },
      2: { cellWidth: 33, fontStyle: "bold" },
      3: { cellWidth: 103 },
    },
    didParseCell: (data) => {
      if (data.column.index === 0 || data.column.index === 2) {
        data.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  const body = records.length
    ? records.map((record) => [
      formatAttendanceDate(record.date),
      record.amIn || "-",
      record.amOut || "-",
      record.pmIn || "-",
      record.pmOut || "-",
      record.overtimeIn || "-",
      record.overtimeOut || "-",
      formatHoursMinutes(recordHours(record)),
      record.status || "Not recorded",
    ])
    : [["No attendance records for this period", "", "", "", "", "", "", "", ""]];
  const attendanceStartY = pdf.lastAutoTable.finalY + 8;
  autoTable(pdf, {
    startY: attendanceStartY,
    margin: { left: 14, right: 14, bottom: 24 },
    theme: "grid",
    head: [
      [
        { content: "Date", rowSpan: 2 },
        { content: "AM", colSpan: 2 },
        { content: "PM", colSpan: 2 },
        { content: "Overtime", colSpan: 2 },
        { content: "Total Hours", rowSpan: 2 },
        { content: "Status", rowSpan: 2 },
      ],
      ["Time In", "Time Out", "Time In", "Time Out", "Time In", "Time Out"],
    ],
    body,
    styles: {
      font: "helvetica",
      fontSize: 7.5,
      cellPadding: 2,
      overflow: "linebreak",
      halign: "center",
      valign: "middle",
    },
    headStyles: {
      fillColor: [234, 242, 251],
      textColor: [18, 63, 117],
      fontStyle: "bold",
    },
    columnStyles: {
      0: { halign: "left", cellWidth: 33 },
      1: { cellWidth: 29 },
      2: { cellWidth: 29 },
      3: { cellWidth: 29 },
      4: { cellWidth: 29 },
      5: { cellWidth: 29 },
      6: { cellWidth: 29 },
      7: { cellWidth: 29 },
      8: { cellWidth: 33 },
    },
    didDrawPage: () => {
      const pageNumber = pdf.internal.getCurrentPageInfo().pageNumber;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text(`Page ${pageNumber}`, pageWidth - 14, pageHeight - 7, {
        align: "right",
      });
    },
  });

  const totalY = pdf.lastAutoTable.finalY + 9;
  pdf.setDrawColor(22, 75, 142);
  pdf.line(14, totalY - 4, pageWidth - 14, totalY - 4);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(9);
  pdf.text(
    `Total Accumulated OJT Hours: ${formatHoursMinutes(accumulatedHours)}`,
    14,
    totalY,
  );

  return pdf;
}

export function downloadAttendancePdf(student, records, allRecords = records, requestedPeriod = "") {
  const pdf = createAttendancePdf(student, records, allRecords, requestedPeriod);
  const period = getAttendancePeriod(records, requestedPeriod);
  const safeName = `${student.studentName || "student"}-${period}`
    .replace(/[^a-z0-9-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  pdf.save(`${safeName || "student-attendance"}-attendance-record.pdf`);
}
