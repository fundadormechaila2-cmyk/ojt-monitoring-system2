import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterJournalEntries,
  journalDateKey,
  sortJournalEntries,
} from "../src/services/journalPrint.js";

const entries = [
  { id: "later", date: "2026-03-03", taskPerformed: "Later entry" },
  { id: "timestamp", date: { toDate: () => new Date("2026-03-02T04:00:00.000Z") } },
  { id: "earlier", date: "2026-03-01", taskPerformed: "Earlier entry" },
  { id: "undated", date: "" },
];

test("sorts every journal entry chronologically and leaves undated entries last", () => {
  assert.deepEqual(
    sortJournalEntries(entries).map((entry) => entry.id),
    ["earlier", "timestamp", "later", "undated"],
  );
});

test("filters by inclusive date range without mutating journal records", () => {
  const filtered = filterJournalEntries(entries, "2026-03-02", "2026-03-03");

  assert.deepEqual(filtered.map((entry) => entry.id), ["timestamp", "later"]);
  assert.deepEqual(entries.map((entry) => entry.id), ["later", "timestamp", "earlier", "undated"]);
});

test("keeps all entries when no date range is selected and recognizes Firestore timestamps", () => {
  assert.deepEqual(
    filterJournalEntries(entries).map((entry) => entry.id),
    ["earlier", "timestamp", "later", "undated"],
  );
  assert.equal(journalDateKey(entries[1].date), "2026-03-02");
});
