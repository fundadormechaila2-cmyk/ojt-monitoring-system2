import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  filterJournalEntries,
  getStudentJournalInformation,
  journalDateKey,
} from "./journalPrint.js";

const journalFields = [
  ["Task Performed", "taskPerformed"],
  ["Skills Learned", "skillsLearned"],
  ["Problems Encountered", "problemsEncountered"],
  ["Reflection", "reflection"],
];

function formatJournalDate(value) {
  const date = journalDateKey(value);
  if (!date) return "Date not provided";
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

function reportPeriod(entries, fromDate, toDate) {
  if (fromDate || toDate) {
    return `${fromDate || "all-dates"}_to_${toDate || "present"}`;
  }
  const dates = entries.map((entry) => journalDateKey(entry.date)).filter(Boolean);
  if (!dates.length) return "all-dates";
  const firstDate = dates[0];
  const lastDate = dates[dates.length - 1];
  return firstDate === lastDate ? firstDate : `${firstDate}_to_${lastDate}`;
}

export function createJournalPdf(student, entries, fromDate = "", toDate = "") {
  const pdf = new jsPDF({ orientation: "portrait", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const details = getStudentJournalInformation(student);
  const selectedEntries = filterJournalEntries(entries, fromDate, toDate);
  const period = reportPeriod(selectedEntries, fromDate, toDate);
  const notProvided = (value) => value || "Not provided";

  pdf.setProperties({
    title: `OJT Student Journal - ${details.studentName}`,
    subject: "La Consolacion College Isabela student OJT journal",
  });
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(14);
  pdf.text("La Consolacion College Isabela (LCC I)", pageWidth / 2, 14, {
    align: "center",
  });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("QR Code-Based OJT Monitoring System", pageWidth / 2, 20, {
    align: "center",
  });
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(13);
  pdf.text("OJT Student Journal", pageWidth / 2, 28, { align: "center" });
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text(`Entry period: ${period.replace(/_/g, " ")}`, pageWidth / 2, 34, {
    align: "center",
  });

  autoTable(pdf, {
    startY: 39,
    margin: { left: 12, right: 12 },
    theme: "grid",
    body: [
      ["Student Full Name", notProvided(details.studentName)],
      ["Student ID", notProvided(details.studentId)],
      ["Course / Department", notProvided(details.course)],
      ["School Year", notProvided(details.schoolYear)],
      ["Company / Establishment", notProvided(details.company)],
      ["Assigned Supervisor", notProvided(details.assignedSupervisor)],
    ],
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      overflow: "linebreak",
      valign: "middle",
    },
    columnStyles: {
      0: { cellWidth: 48, fontStyle: "bold", fillColor: [241, 245, 249] },
      1: { cellWidth: 138 },
    },
  });

  const body = selectedEntries.length
    ? selectedEntries.map((entry) => [
      formatJournalDate(entry.date),
      ...journalFields.map(([, field]) =>
        String(entry[field] || "").trim() || "No response provided.",
      ),
    ])
    : [["No journal entries for the selected dates.", "", "", "", ""]];

  autoTable(pdf, {
    startY: pdf.lastAutoTable.finalY + 7,
    margin: { left: 12, right: 12, bottom: 17 },
    theme: "grid",
    head: [["Date", ...journalFields.map(([label]) => label)]],
    body,
    styles: {
      font: "helvetica",
      fontSize: 6.5,
      cellPadding: 2,
      overflow: "linebreak",
      valign: "top",
    },
    headStyles: {
      fillColor: [234, 242, 251],
      textColor: [18, 63, 117],
      fontStyle: "bold",
      halign: "left",
    },
    columnStyles: {
      0: { cellWidth: 24 },
      1: { cellWidth: 40.5 },
      2: { cellWidth: 40.5 },
      3: { cellWidth: 40.5 },
      4: { cellWidth: 40.5 },
    },
    rowPageBreak: "auto",
    didDrawPage: () => {
      const pageNumber = pdf.internal.getCurrentPageInfo().pageNumber;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text(`Page ${pageNumber}`, pageWidth - 12, pageHeight - 7, {
        align: "right",
      });
    },
  });

  return pdf;
}

export function downloadJournalPdf(student, entries, fromDate = "", toDate = "") {
  const pdf = createJournalPdf(student, entries, fromDate, toDate);
  const details = getStudentJournalInformation(student);
  const period = reportPeriod(filterJournalEntries(entries, fromDate, toDate), fromDate, toDate);
  const safeName = `${details.studentName}-${period}`
    .replace(/[^a-z0-9-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  pdf.save(`${safeName || "student-journal"}-journal.pdf`);
}
