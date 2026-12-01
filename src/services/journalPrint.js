export function journalDateKey(value) {
  if (typeof value === "string") {
    const match = value.match(/^\d{4}-\d{2}-\d{2}/);
    return match?.[0] || "";
  }

  const date = value?.toDate?.() || value;
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function sortJournalEntries(entries) {
  return [...entries].sort((left, right) => {
    const leftDate = journalDateKey(left.date);
    const rightDate = journalDateKey(right.date);
    if (!leftDate) return rightDate ? 1 : 0;
    if (!rightDate) return -1;
    return leftDate.localeCompare(rightDate);
  });
}

export function filterJournalEntries(entries, fromDate = "", toDate = "") {
  const chronologicalEntries = sortJournalEntries(entries);
  if (!fromDate && !toDate) return chronologicalEntries;
  return chronologicalEntries.filter((entry) => {
    const date = journalDateKey(entry.date);
    return Boolean(date) && (!fromDate || date >= fromDate) && (!toDate || date <= toDate);
  });
}

function firstValue(record, keys, fallback = "") {
  for (const key of keys) {
    const value = record?.[key];
    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value).trim();
    }
  }
  return fallback;
}

export function getStudentJournalInformation(student) {
  const studentName =
    firstValue(student, ["fullName", "name", "studentName", "displayName"]) ||
    `${student?.firstName || ""} ${student?.lastName || ""}`.trim() ||
    student?.email ||
    "Not provided";
  const assignedSupervisor =
    firstValue(student, [
      "supervisorName",
      "assignedSupervisorName",
      "companySupervisor",
    ]) ||
    firstValue(
      student?.assignedSupervisor || student?.supervisor,
      ["fullName", "name", "displayName"],
      "Not assigned",
    );

  return {
    studentName,
    studentId: firstValue(student, ["studentId", "studentID", "idNumber"]),
    course: firstValue(student, [
      "course",
      "program",
      "department",
      "departmentId",
    ]),
    schoolYear: firstValue(student, ["schoolYear", "academicYear"]),
    company: firstValue(student, [
      "company",
      "companyName",
      "partnerCompany",
      "partnerCompanyName",
    ]),
    assignedSupervisor,
  };
}
