import { useMemo, useState } from "react";
import { FileDown } from "lucide-react";
import {
  filterAttendanceRecordsByMonth,
  formatAttendanceDate,
  formatAttendanceMonth,
} from "../services/attendanceRecord";

function AttendanceRecord({
  studentName,
  studentId,
  course,
  company,
  academicYear,
  records,
  loading,
  error,
  studentRecordError,
}) {
  const [monthFilter, setMonthFilter] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [pdfStatus, setPdfStatus] = useState("");
  const [pdfLoading, setPdfLoading] = useState(false);
  const visibleRecords = useMemo(
    () => filterAttendanceRecordsByMonth(records, monthFilter),
    [records, monthFilter],
  );
  const selectedMonth = formatAttendanceMonth(monthFilter);
  const downloadAttendanceRecordPdf = async () => {
    setPdfError("");
    setPdfStatus("");
    setPdfLoading(true);
    try {
      const { downloadAttendancePdf } = await import("../services/attendancePdf.js");
      downloadAttendancePdf(
        { studentName, studentId, course, company, academicYear },
        visibleRecords,
        records,
        selectedMonth,
      );
      setPdfStatus("Attendance record PDF downloaded. Open it from your downloads to print.");
    } catch (downloadError) {
      console.error("Unable to generate the attendance record PDF:", downloadError);
      setPdfError("Unable to generate the attendance record PDF. Please try again.");
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <section className="student-attendance-history">
      <div className="attendance-record-toolbar">
        <div className="attendance-record-toolbar-heading">
          <h2>Attendance History</h2>
          <p>{selectedMonth ? `Only ${selectedMonth} will be included in the PDF.` : "View and download your OJT attendance record as a PDF."}</p>
        </div>
        <div className="attendance-record-toolbar-actions">
          <label>
            Filter by month
            <input
              type="month"
              value={monthFilter}
              onChange={(event) => setMonthFilter(event.target.value)}
            />
          </label>
          {monthFilter && (
            <button type="button" onClick={() => setMonthFilter("")}>
              Clear filter
            </button>
          )}
          <button
            type="button"
            className="attendance-record-download"
            onClick={downloadAttendanceRecordPdf}
            disabled={pdfLoading || loading || Boolean(error)}
          >
            <FileDown size={16} aria-hidden="true" />
            {pdfLoading ? "Preparing PDF..." : "Download Attendance Record (PDF)"}
          </button>
        </div>
      </div>

      {pdfError && (
        <p className="attendance-record-print-error" role="alert">
          {pdfError}
        </p>
      )}
      {pdfStatus && (
        <p className="attendance-record-pdf-status" role="status">{pdfStatus}</p>
      )}

      <div className="attendance-record-paper">
        <header className="attendance-record-heading">
          <h2>OJT STUDENT ATTENDANCE RECORD</h2>
          <div className="attendance-record-student-details">
            <div><span>Student Name</span><strong>{studentName}</strong></div>
            <div><span>Student ID Number</span><strong>{studentId}</strong></div>
            <div><span>Academic Year</span><strong>{academicYear}</strong></div>
          </div>
        </header>

        {studentRecordError && (
          <p className="attendance-record-error" role="alert">{studentRecordError}</p>
        )}
        {error && (
          <p className="attendance-record-error" role="alert">{error}</p>
        )}
        <div
          className="attendance-record-table-wrap"
          role="region"
          aria-label="Attendance record table"
          tabIndex={0}
        >
          <table className="attendance-record-table">
            <colgroup>
              <col className="attendance-record-date-column" />
              <col span={6} />
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2}>Date</th>
                <th colSpan={2}>AM</th>
                <th colSpan={2}>PM</th>
                <th colSpan={2}>Overtime</th>
              </tr>
              <tr>
                {["Time In", "Time Out", "Time In", "Time Out", "Time In", "Time Out"].map((label, index) => (
                  <th key={index}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}>Loading attendance records...</td></tr>
              ) : error ? (
                <tr><td colSpan={7}>Attendance records are unavailable.</td></tr>
              ) : visibleRecords.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {records.length
                      ? "No attendance records found for this month."
                      : "No attendance records have been recorded yet."}
                  </td>
                </tr>
              ) : (
                visibleRecords.map((record) => (
                  <tr key={record.id}>
                    <td>{formatAttendanceDate(record.date)}</td>
                    <td>{record.amIn || "—"}</td>
                    <td>{record.amOut || "—"}</td>
                    <td>{record.pmIn || "—"}</td>
                    <td>{record.pmOut || "—"}</td>
                    <td>{record.overtimeIn || "—"}</td>
                    <td>{record.overtimeOut || "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default AttendanceRecord;
