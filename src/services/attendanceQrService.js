import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { auth, db, functions } from "./firebase";
import {
  DEFAULT_SCHEDULE,
  detectSession,
  formatCurrentTime,
  getLocalDate,
  getRecordPeriods,
  summarizeAttendance,
} from "./manualAttendanceService";

const QR_TOKEN_LIFETIME_MS = 30_000;
const QR_TOKEN_PREFIX = "OJTTOKEN:";
const PERIODS = ["amIn", "amOut", "pmIn", "pmOut", "overtimeIn", "overtimeOut"];
const PERIOD_LABELS = {
  amIn: "AM / IN",
  amOut: "AM / OUT",
  pmIn: "PM / IN",
  pmOut: "PM / OUT",
  overtimeIn: "Overtime / IN",
  overtimeOut: "Overtime / OUT",
};
const SESSION_FIELDS = {
  am: ["amIn", "amOut"],
  pm: ["pmIn", "pmOut"],
  overtime: ["overtimeIn", "overtimeOut"],
};
const recordManualAttendance = httpsCallable(
  functions,
  "recordManualStudentAttendance",
);

function createTokenId() {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function studentName(profile = {}) {
  return (
    profile.fullName ||
    profile.name ||
    `${profile.firstName || ""} ${profile.lastName || ""}`.trim() ||
    profile.displayName ||
    "Student"
  );
}

function studentNumber(profile = {}, uid) {
  return String(profile.studentId || profile.studentID || profile.idNumber || uid);
}

async function removePriorTokens(studentUid) {
  const tokens = await getDocs(query(
    collection(db, "attendanceQrTokens"),
    where("studentUid", "==", studentUid),
  ));
  await Promise.all(tokens.docs.map((token) => deleteDoc(token.ref)));
}

export async function issueStudentAttendanceQrToken(profile = {}) {
  const studentUid = auth.currentUser?.uid;
  if (!studentUid) throw new Error("Sign in again to generate your attendance QR code.");

  await removePriorTokens(studentUid);

  const tokenId = createTokenId();
  await setDoc(doc(db, "attendanceQrTokens", tokenId), {
    studentUid,
    studentRecordId: profile.studentRecordId || studentUid,
    studentId: studentNumber(profile, studentUid),
    studentName: studentName(profile),
    issuedAt: serverTimestamp(),
  });

  return {
    token: `${QR_TOKEN_PREFIX}${tokenId}`,
    studentId: studentNumber(profile, studentUid),
    expiresAt: Date.now() + QR_TOKEN_LIFETIME_MS,
  };
}

function periodFromRequest(requestedPeriod, requestedSession, schedule) {
  if (requestedPeriod) {
    const aliases = { otIn: "overtimeIn", otOut: "overtimeOut" };
    const period = aliases[requestedPeriod] || requestedPeriod;
    if (!PERIODS.includes(period)) throw new Error("Select a valid attendance period.");
    return period;
  }

  const settings = { ...DEFAULT_SCHEDULE, ...(schedule || {}) };
  const validClock = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (
    !validClock(settings.pmStart) ||
    !validClock(settings.overtimeStart) ||
    settings.pmStart >= settings.overtimeStart
  ) {
    throw new Error("Choose valid PM and overtime start times.");
  }

  const session =
    requestedSession === "auto" || !requestedSession
      ? detectSession(settings)
      : requestedSession;
  if (!Object.hasOwn(SESSION_FIELDS, session)) {
    throw new Error("Select a valid attendance session.");
  }
  const sessionNames = Object.keys(SESSION_FIELDS);
  const sessionIndex = sessionNames.indexOf(session);
  const fields = SESSION_FIELDS[session];
  return { session, sessionIndex, fields };
}

function choosePeriod(previousAttendance, requestedPeriod, requestedSession, schedule, name, date) {
  if (requestedPeriod) return periodFromRequest(requestedPeriod);

  const selection = periodFromRequest(undefined, requestedSession, schedule);
  const periods = getRecordPeriods(previousAttendance);
  if (
    requestedSession === "auto" &&
    Object.keys(SESSION_FIELDS).slice(0, selection.sessionIndex).some((session) => {
      const [inField, outField] = SESSION_FIELDS[session];
      return periods[inField] && !periods[outField];
    })
  ) {
    const earlier = Object.keys(SESSION_FIELDS)
      .slice(0, selection.sessionIndex)
      .find((session) => {
        const [inField, outField] = SESSION_FIELDS[session];
        return periods[inField] && !periods[outField];
      });
    throw new Error(
      `${name} still has no ${earlier.toUpperCase()} time-out. Select that session manually.`,
    );
  }

  const [inField, outField] = selection.fields;
  if (!periods[inField]) return inField;
  if (!periods[outField]) return outField;
  throw new Error(`${name} has already completed the ${selection.session} session on ${date}.`);
}

function parseTime(value) {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value || "");
  if (!match || Number(match[1]) < 1 || Number(match[1]) > 12 || Number(match[2]) > 59) {
    return null;
  }
  let hour = Number(match[1]) % 12;
  if (match[3].toUpperCase() === "PM") hour += 12;
  return hour * 60 + Number(match[2]);
}

function validatePeriod(periods, period, time, name) {
  if (periods[period]) {
    throw new Error(`${name} already has ${PERIOD_LABELS[period]} recorded.`);
  }
  const index = PERIODS.indexOf(period);
  const isOut = period.endsWith("Out");
  const inField = period.replace("Out", "In");
  const outField = period.replace("In", "Out");
  if (isOut && !periods[inField]) {
    throw new Error(`${PERIOD_LABELS[period]} requires a matching time-in first.`);
  }
  if (!isOut && periods[outField]) {
    throw new Error(`${PERIOD_LABELS[period]} cannot be recorded after its time-out.`);
  }
  if (period === "overtimeIn" && !periods.pmOut) {
    throw new Error("Overtime / IN requires PM / OUT first.");
  }

  const minutes = parseTime(time);
  if (minutes === null) throw new Error("The attendance time is invalid.");
  for (const [otherIndex, field] of PERIODS.entries()) {
    const otherTime = parseTime(periods[field]);
    if (periods[field] && otherTime === null) {
      throw new Error("An existing attendance time is invalid. Contact an administrator.");
    }
    if (
      otherTime !== null &&
      ((otherIndex < index && minutes < otherTime) ||
        (otherIndex > index && minutes > otherTime))
    ) {
      throw new Error("This attendance time conflicts with the order of existing times.");
    }
  }
  if (isOut && minutes <= parseTime(periods[inField])) {
    throw new Error("Time-out must be later than its matching time-in.");
  }
}

function normalizeToken(rawToken) {
  const tokenId = String(rawToken || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/^OJTTOKEN:/i, "");
  if (!/^[a-f0-9]{48}$/i.test(tokenId)) {
    throw new Error("The scanned QR code is invalid.");
  }
  return tokenId;
}

export async function scanStudentAttendanceQr(rawToken, options = {}) {
  const supervisorUid = auth.currentUser?.uid;
  if (!supervisorUid) throw new Error("Sign in as a supervisor to scan attendance.");

  const tokenId = normalizeToken(rawToken);
  const tokenRef = doc(db, "attendanceQrTokens", tokenId);
  const requestedPeriod =
    typeof options === "string" ? options : options?.period;
  const requestedSession =
    typeof options === "string" ? undefined : options?.session || "auto";
  const schedule = typeof options === "string" ? undefined : options?.schedule;
  const date = getLocalDate();
  const time = formatCurrentTime();

  return runTransaction(db, async (transaction) => {
    const tokenSnapshot = await transaction.get(tokenRef);
    if (!tokenSnapshot.exists()) {
      throw new Error("This QR code is invalid or has expired. Ask the student to refresh it.");
    }
    const token = tokenSnapshot.data();
    const issuedAt = token.issuedAt?.toMillis?.();
    if (
      !issuedAt ||
      issuedAt > Date.now() ||
      Date.now() - issuedAt >= QR_TOKEN_LIFETIME_MS
    ) {
      throw new Error("This student QR code has expired. Ask the student to refresh it.");
    }
    if (token.usedAt) {
      if (token.usedBy !== supervisorUid) {
        throw new Error("This QR code has already been used.");
      }
      return {
        alreadyRecorded: true,
        studentId: token.studentId,
        studentName: token.studentName,
        action: token.action,
        time: token.time,
        totalHours: token.totalHours,
      };
    }

    const studentUid = token.studentUid;
    if (typeof studentUid !== "string" || !studentUid) {
      throw new Error("This QR code is not linked to a student.");
    }
    const name = token.studentName || "Student";
    const studentId = token.studentId || studentUid;
    const attendanceRef = doc(db, "attendance", `${studentUid}_${date}`);
    const attendanceSnapshot = await transaction.get(attendanceRef);
    const previousAttendance = attendanceSnapshot.exists()
      ? attendanceSnapshot.data()
      : {};
    if (
      previousAttendance.studentUid &&
      previousAttendance.studentUid !== studentUid
    ) {
      throw new Error("This attendance record belongs to another student.");
    }
    if (previousAttendance.date && previousAttendance.date !== date) {
      throw new Error("This attendance record belongs to another date.");
    }

    const period = choosePeriod(
      previousAttendance,
      requestedPeriod,
      requestedSession,
      schedule,
      name,
      date,
    );
    const periods = getRecordPeriods(previousAttendance);
    validatePeriod(periods, period, time, name);
    const updatedPeriods = { ...periods, [period]: time };
    const { totalHours } = summarizeAttendance(updatedPeriods);
    const action = PERIOD_LABELS[period];
    const attendance = {
      ...previousAttendance,
      studentUid,
      studentRecordId: token.studentRecordId,
      studentId,
      studentName: name,
      date,
      ...updatedPeriods,
      timeIn: updatedPeriods.amIn || updatedPeriods.pmIn || updatedPeriods.overtimeIn || "",
      timeOut: updatedPeriods.overtimeOut || updatedPeriods.pmOut || updatedPeriods.amOut || "",
      totalHours,
      hours: totalHours,
      status: "Present",
      lastAttendanceAction: action,
      supervisorId: supervisorUid,
      attendanceQrTokenId: tokenId,
      updatedAt: serverTimestamp(),
      ...(!attendanceSnapshot.exists() ? { createdAt: serverTimestamp() } : {}),
    };

    transaction.update(tokenRef, {
      usedBy: supervisorUid,
      usedAt: serverTimestamp(),
      attendanceId: attendanceRef.id,
      action,
      time,
      studentId,
      studentName: name,
      totalHours,
    });
    transaction.set(attendanceRef, attendance);

    return { alreadyRecorded: false, studentId, studentName: name, action, time, totalHours };
  });
}

export async function recordManualStudentAttendance(params) {
  const result = await recordManualAttendance(params);
  return result.data;
}
