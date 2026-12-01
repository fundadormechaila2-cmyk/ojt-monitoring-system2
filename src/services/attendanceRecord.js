import { getRecordPeriods, summarizeAttendance } from "./manualAttendanceService";

export { formatAttendanceDate } from "./attendanceDate.js";

export function withAttendanceTimes(record) {
  const periods = getRecordPeriods(record);
  const summary = summarizeAttendance(periods);
  return {
    ...record,
    ...periods,
    totalHours: summary.totalHours,
    status: record.status === "Absent" ? "Absent" : summary.status,
  };
}

export function sortAttendanceRecords(records) {
  return [...records].sort((left, right) =>
    `${right.date || ""} ${right.updatedAt?.seconds || ""}`.localeCompare(
      `${left.date || ""} ${left.updatedAt?.seconds || ""}`,
    ),
  );
}
