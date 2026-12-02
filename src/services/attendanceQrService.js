import { httpsCallable } from "firebase/functions";
import { functions } from "./firebase";

const issueQrToken = httpsCallable(functions, "issueStudentAttendanceQrToken");
const scanQrToken = httpsCallable(functions, "scanStudentAttendanceQr");
const recordManualAttendance = httpsCallable(
  functions,
  "recordManualStudentAttendance",
);

export async function issueStudentAttendanceQrToken() {
  const result = await issueQrToken({});
  return result.data;
}

export async function scanStudentAttendanceQr(rawToken, options = {}) {
  const token = String(rawToken || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^OJTTOKEN:/i, "");
  if (!token) throw new Error("The scanned QR code is invalid.");

  const request = { token };
  if (typeof options === "string") {
    request.period = options;
  } else if (options?.period) {
    request.period = options.period;
  } else {
    request.session = options?.session || "auto";
    if (options?.schedule) request.schedule = options.schedule;
  }

  const result = await scanQrToken(request);
  return result.data;
}

export async function recordManualStudentAttendance(params) {
  const result = await recordManualAttendance(params);
  return result.data;
}
