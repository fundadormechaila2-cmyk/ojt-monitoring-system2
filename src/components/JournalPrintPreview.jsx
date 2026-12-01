import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { FileDown, X } from "lucide-react";
import {
  filterJournalEntries,
  getStudentJournalInformation,
  journalDateKey,
} from "../services/journalPrint";
import "../styles/journal-print.css";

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

function JournalPrintPreview({ student, entries = [], disabled = false, error = "" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [pdfStatus, setPdfStatus] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const invalidRange = Boolean(fromDate && toDate && fromDate > toDate);
  const sortedEntries = useMemo(
    () => filterJournalEntries(entries, fromDate, toDate),
    [entries, fromDate, toDate],
  );

  useEffect(() => {
    if (!isOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setIsOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const studentDetails = getStudentJournalInformation(student);
  const studentInformation = [
    ["Student Full Name", studentDetails.studentName],
    ["Student ID", studentDetails.studentId],
    ["Course / Department", studentDetails.course],
    ["School Year", studentDetails.schoolYear],
    ["Company / Establishment", studentDetails.company],
    ["Assigned Supervisor", studentDetails.assignedSupervisor],
  ];

  const downloadJournalPdf = async () => {
    if (disabled || error || invalidRange) return;
    setPdfError("");
    setPdfStatus("");
    setPdfLoading(true);
    try {
      const { downloadJournalPdf: downloadPdf } = await import("../services/journalPdf.js");
      downloadPdf(student, sortedEntries, fromDate, toDate);
      setPdfStatus("Journal PDF downloaded. Open it from your downloads to view or print.");
    } catch (downloadError) {
      console.error("Unable to generate the journal PDF:", downloadError);
      setPdfError("Unable to generate the journal PDF. Please try again.");
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="journal-print-trigger"
        onClick={() => setIsOpen(true)}
        disabled={disabled}
      >
        <FileDown size={15} aria-hidden="true" />
        Download Journal PDF
      </button>
      {isOpen && createPortal(
        <div
          className="journal-print-overlay"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsOpen(false);
          }}
        >
          <section
            className="journal-print-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="journal-print-title"
          >
            <header className="journal-print-controls">
              <div>
                <p>PDF preview</p>
                <h2 id="journal-print-title">OJT Student Journal</h2>
              </div>
              <button
                type="button"
                className="journal-print-close"
                onClick={() => setIsOpen(false)}
                aria-label="Close PDF preview"
              >
                <X size={18} />
              </button>
              <div className="journal-print-options">
                <label>
                  From
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(event) => setFromDate(event.target.value)}
                    aria-label="Include journal entries from date"
                  />
                </label>
                <label>
                  To
                  <input
                    type="date"
                    value={toDate}
                    onChange={(event) => setToDate(event.target.value)}
                    aria-label="Include journal entries through date"
                  />
                </label>
                <button
                  type="button"
                  className="journal-print-clear"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                  disabled={!fromDate && !toDate}
                >
                  All entries
                </button>
                <span className="journal-print-count">
                  {sortedEntries.length} {sortedEntries.length === 1 ? "entry" : "entries"}
                </span>
                <button
                  type="button"
                  className="journal-print-action"
                  onClick={downloadJournalPdf}
                  disabled={disabled || Boolean(error) || invalidRange || pdfLoading}
                >
                  <FileDown size={15} aria-hidden="true" />
                  {pdfLoading ? "Preparing PDF..." : "Download PDF"}
                </button>
              </div>
              {invalidRange && (
                <p className="journal-print-error" role="alert">
                  The start date must be on or before the end date.
                </p>
              )}
              {error && <p className="journal-print-error" role="alert">{error}</p>}
              {pdfError && (
                <p className="journal-print-error" role="alert">{pdfError}</p>
              )}
              {pdfStatus && (
                <p className="journal-print-status" role="status">{pdfStatus}</p>
              )}
            </header>

            <article className="journal-print-document">
              <header className="journal-print-document-heading">
                <p>La Consolacion College Isabela (LCC I)</p>
                <h1>OJT Student Journal</h1>
                {(fromDate || toDate) && (
                  <span>
                    Entries: {fromDate || "All dates"} to {toDate || "Present"}
                  </span>
                )}
              </header>

              <section className="journal-print-student">
                <h2>Student Information</h2>
                <dl>
                  {studentInformation.map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="journal-print-entries">
                <h2>Journal Entries</h2>
                {sortedEntries.length === 0 ? (
                  <p className="journal-print-empty">
                    No journal entries are available for the selected dates.
                  </p>
                ) : (
                  <div className="journal-print-table-wrap">
                    <table className="journal-print-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          {journalFields.map(([label]) => (
                            <th key={label}>{label}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sortedEntries.map((entry, index) => (
                          <tr key={entry.id || `${journalDateKey(entry.date)}-${index}`}>
                            <td>{formatJournalDate(entry.date)}</td>
                            {journalFields.map(([, key]) => (
                              <td key={key}>
                                {String(entry[key] || "").trim() || "No response provided."}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </article>
          </section>
        </div>,
        document.body,
      )}
    </>
  );
}

export default JournalPrintPreview;
