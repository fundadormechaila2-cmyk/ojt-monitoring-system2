import { test } from "node:test";
import { Buffer } from "node:buffer";
import assert from "node:assert/strict";
import { createJournalPdf } from "../src/services/journalPdf.js";

test("creates a multipage journal PDF with student details and long entry text", () => {
  const entries = Array.from({ length: 24 }, (_, index) => ({
    id: `entry-${index}`,
    date: `2026-11-${String(index + 1).padStart(2, "0")}`,
    taskPerformed: `TASK-${index} ${"daily activity ".repeat(18)}`,
    skillsLearned: `SKILLS-${index} ${"new skill ".repeat(18)}`,
    problemsEncountered: `PROBLEM-${index} ${"problem detail ".repeat(18)}`,
    reflection: `REFLECTION-${index} ${"long reflection text ".repeat(24)}`,
  }));
  const pdf = createJournalPdf(
    {
      fullName: "Test Student",
      studentId: "LCCI-001",
      course: "BSIT",
      schoolYear: "2026-2027",
      company: "Example Company",
      supervisorName: "Assigned Supervisor",
    },
    entries,
  );
  const content = Buffer.from(pdf.output("arraybuffer")).toString("latin1");

  assert.ok(content.startsWith("%PDF-"));
  assert.ok(pdf.internal.getNumberOfPages() > 1);
  assert.match(content, /La Consolacion College Isabela/);
  assert.match(content, /QR Code-Based OJT Monitoring System/);
  assert.match(content, /Test Student/);
  assert.match(content, /Example Company/);
  assert.match(content, /Assigned Supervisor/);
  assert.match(content, /REFLECTION-23/);
});

test("exports only journal entries inside the selected date range", () => {
  const entries = [
    { date: "2026-11-01", taskPerformed: "OUTSIDE-RANGE" },
    { date: "2026-11-12", taskPerformed: "IN-RANGE" },
    { date: "2026-11-30", taskPerformed: "AFTER-RANGE" },
  ];
  const pdf = createJournalPdf(
    { fullName: "Test Student" },
    entries,
    "2026-11-10",
    "2026-11-20",
  );
  const content = Buffer.from(pdf.output("arraybuffer")).toString("latin1");

  assert.match(content, /IN-RANGE/);
  assert.doesNotMatch(content, /OUTSIDE-RANGE/);
  assert.doesNotMatch(content, /AFTER-RANGE/);
});
