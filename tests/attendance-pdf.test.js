import { test } from "node:test";
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { createAttendancePdf } from "../src/services/attendancePdf.js";

test("creates a multipage attendance PDF containing every record", () => {
  const records = Array.from({ length: 60 }, (_, index) => ({
    date: `2026-01-${String((index % 28) + 1).padStart(2, "0")}`,
    amIn: `08:${String(index % 60).padStart(2, "0")} AM`,
    amOut: "12:00 PM",
    pmIn: "01:00 PM",
    pmOut: "05:00 PM",
    totalHours: 7.5,
    status: "Present",
  }));
  const pdf = createAttendancePdf(
    {
      studentName: "Test Student",
      studentId: "LCCI-001",
      course: "BSIT",
      company: "Example Company",
      academicYear: "2026-2027",
    },
    records,
  );
  const content = Buffer.from(pdf.output("arraybuffer")).toString("latin1");

  assert.ok(content.startsWith("%PDF-"));
  assert.ok(pdf.internal.getNumberOfPages() > 1);
  assert.equal((content.match(/08:/g) || []).length, records.length);
  assert.match(content, /OJT STUDENT ATTENDANCE RECORD/);
  assert.match(content, /QR Code-Based OJT Monitoring System/);
  assert.match(content, /Student Name/);
  assert.match(content, /Student ID/);
  assert.match(content, /Example Company/);
  assert.match(content, /Company Assigned/);
  assert.match(content, /BSIT/);
  assert.match(content, /Present/);
  assert.match(content, /Total Accumulated OJT Hours: 450h 0m/);
});
