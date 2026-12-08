import { test } from "node:test";
import assert from "node:assert/strict";
import {
  filterAttendanceRecordsByMonth,
  formatAttendanceMonth,
} from "../src/services/attendanceDate.js";

test("filters attendance records to the selected month", () => {
  const records = [
    { date: "2026-11-30" },
    { date: "2026-12-01" },
    { date: "2026-12-31" },
    { date: "2027-01-01" },
  ];

  assert.deepEqual(
    filterAttendanceRecordsByMonth(records, "2026-12"),
    [records[1], records[2]],
  );
  assert.deepEqual(filterAttendanceRecordsByMonth(records, ""), records);
});

test("formats a valid month for the PDF period label", () => {
  assert.equal(formatAttendanceMonth("2026-12"), "December 2026");
  assert.equal(formatAttendanceMonth("2026-13"), "");
});
