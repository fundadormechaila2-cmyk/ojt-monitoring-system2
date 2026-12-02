import assert from "node:assert/strict";
import process from "node:process";
import { test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  terminate,
  updateDoc,
  where,
} from "firebase/firestore";

test("Firestore rules enforce account lifecycle, coordinator scope, and journal ownership", async (t) => {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  assert.ok(emulator, "Run this test against the Firestore emulator only.");
  const projectId = "demo-settings";
  const [host, port] = emulator.split(":");
  const apps = [];
  const databases = [];

  t.after(async () => {
    await Promise.all(databases.map((database) => terminate(database)));
    await Promise.all(apps.map((app) => deleteApp(app)));
  });

  async function seed(path, values) {
    const fields = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [
        key,
        typeof value === "boolean" ? { booleanValue: value } : { stringValue: value },
      ]),
    );
    const response = await fetch(
      `http://${emulator}/v1/projects/${projectId}/databases/(default)/documents/${path}`,
      {
        method: "PATCH",
        headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      },
    );
    assert.ok(response.ok, `Unable to seed emulator: ${await response.text()}`);
  }

  function databaseFor(uid) {
    const app = initializeApp({ projectId }, `security-${uid}`);
    const database = getFirestore(app);
    connectFirestoreEmulator(database, host, Number(port), { mockUserToken: { sub: uid } });
    apps.push(app);
    databases.push(database);
    return database;
  }

  const active = { status: "ACTIVE", isActive: true, isArchived: false };
  const extraJournalStudents = Array.from(
    { length: 11 },
    (_, index) => `security-student-bsit-extra-${index}`,
  );
  const extraJournalSeeds = extraJournalStudents.flatMap((uid, index) => [
    seed(`users/${uid}`, {
      ...active,
      role: "student",
      coordinatorUid: "security-coordinator-bsit",
      departmentId: "BSIT",
      studentRecordId: `security-roster-bsit-extra-${index}`,
    }),
    seed(`students/security-roster-bsit-extra-${index}`, {
      studentUid: uid,
      coordinatorUid: "security-coordinator-bsit",
      departmentId: "BSIT",
    }),
    seed(`journals/security-journal-bsit-extra-${index}`, {
      studentUid: uid, date: "2026-12-01",
      taskPerformed: "Task", skillsLearned: "", problemsEncountered: "", reflection: "",
    }),
  ]);
  await Promise.all([
    seed("users/security-admin", { ...active, role: "admin" }),
    seed("users/security-admin-inactive", { ...active, role: "admin", status: "INACTIVE", isActive: false }),
    seed("users/security-admin-archived", { ...active, role: "admin", status: "ARCHIVED", isActive: false, isArchived: true }),
    seed("users/security-coordinator-bsit", { ...active, role: "coordinator", departmentId: "BSIT" }),
    seed("users/security-coordinator-bsit-secondary", {
      ...active, role: "coordinator", departmentId: "BSIT",
    }),
    seed("users/security-coordinator-bshm", { ...active, role: "coordinator", departmentId: "BSHM" }),
    seed("users/security-coordinator-inactive", {
      ...active, role: "coordinator", departmentId: "BSIT", status: "INACTIVE", isActive: false,
    }),
    seed("users/security-coordinator-archived", {
      ...active, role: "coordinator", departmentId: "BSIT", status: "ARCHIVED", isActive: false, isArchived: true,
    }),
    seed("users/security-coordinator-suspended", {
      ...active, role: "coordinator", departmentId: "BSIT", status: "SUSPENDED",
    }),
    seed("users/security-supervisor", { ...active, role: "supervisor" }),
    seed("users/security-supervisor-inactive", {
      ...active, role: "supervisor", status: "INACTIVE", isActive: false,
    }),
    seed("users/security-supervisor-archived", {
      ...active, role: "supervisor", status: "ARCHIVED", isActive: false, isArchived: true,
    }),
    seed("users/security-student-bsit-secondary", {
      ...active,
      role: "student",
      coordinatorUid: "security-coordinator-bsit-secondary",
      departmentId: "BSIT",
      studentRecordId: "security-roster-bsit-secondary",
    }),
    seed("users/security-student-bsit", {
      ...active,
      role: "student",
      coordinatorUid: "security-coordinator-bsit",
      departmentId: "BSIT",
      studentRecordId: "security-roster-bsit",
    }),
    seed("users/security-student-bshm", {
      ...active,
      role: "student",
      coordinatorUid: "security-coordinator-bshm",
      departmentId: "BSHM",
      studentRecordId: "security-roster-bshm",
    }),
    seed("users/security-student-legacy", { role: "student" }),
    seed("users/security-misassigned-role", { ...active, role: "student" }),
    seed("students/security-roster-bsit-secondary", {
      studentUid: "security-student-bsit-secondary",
      coordinatorUid: "security-coordinator-bsit-secondary",
      departmentId: "BSIT",
    }),
    seed("students/security-roster-bsit", {
      studentUid: "security-student-bsit",
      coordinatorUid: "security-coordinator-bsit",
      departmentId: "BSIT",
    }),
    seed("students/security-roster-bshm", {
      studentUid: "security-student-bshm",
      coordinatorUid: "security-coordinator-bshm",
      departmentId: "BSHM",
    }),
    seed("applications/security-application-legacy", {
      studentUid: "security-student-bsit", status: "PENDING",
    }),
    seed("evaluations/security-evaluation-legacy", {
      studentUid: "security-student-bsit", status: "PENDING",
    }),
    seed("journals/security-journal-bsit", {
      studentUid: "security-student-bsit", date: "2026-12-01",
      taskPerformed: "Task", skillsLearned: "", problemsEncountered: "", reflection: "",
    }),
    seed("journals/security-journal-bsit-secondary", {
      studentUid: "security-student-bsit-secondary", date: "2026-12-01",
      taskPerformed: "Task", skillsLearned: "", problemsEncountered: "", reflection: "",
    }),
    seed("journals/security-journal-bshm", {
      studentUid: "security-student-bshm", date: "2026-12-01",
      taskPerformed: "Task", skillsLearned: "", problemsEncountered: "", reflection: "",
    }),
    seed("journals/security-journal-legacy", {
      studentUid: "security-student-legacy", date: "2026-12-01",
      taskPerformed: "Task", skillsLearned: "", problemsEncountered: "", reflection: "",
    }),
    seed("partnerCompanies/security-company", { name: "Test company" }),
    seed("supervisors/security-supervisor", { uid: "security-supervisor" }),
    seed("supervisors/security-supervisor-inactive", { uid: "security-supervisor-inactive" }),
    seed("supervisors/security-supervisor-archived", { uid: "security-supervisor-archived" }),
    ...extraJournalSeeds,
  ]);

  const admin = databaseFor("security-admin");
  const inactiveAdmin = databaseFor("security-admin-inactive");
  const archivedAdmin = databaseFor("security-admin-archived");
  const bsitCoordinator = databaseFor("security-coordinator-bsit");
  const secondaryBsitCoordinator = databaseFor("security-coordinator-bsit-secondary");
  const inactiveCoordinator = databaseFor("security-coordinator-inactive");
  const archivedCoordinator = databaseFor("security-coordinator-archived");
  const suspendedCoordinator = databaseFor("security-coordinator-suspended");
  const supervisor = databaseFor("security-supervisor");
  const inactiveSupervisor = databaseFor("security-supervisor-inactive");
  const archivedSupervisor = databaseFor("security-supervisor-archived");
  const missingProfile = databaseFor("security-missing-profile");
  const bsitStudent = databaseFor("security-student-bsit");
  const bshmStudent = databaseFor("security-student-bshm");
  const legacyStudent = databaseFor("security-student-legacy");
  const denied = (promise) => assert.rejects(promise, { code: "permission-denied" });

  assert.equal((await getDoc(doc(admin, "partnerCompanies", "security-company"))).exists(), true);
  await denied(getDoc(doc(missingProfile, "partnerCompanies", "security-company")));
  await denied(getDoc(doc(databaseFor("security-misassigned-role"), "partnerCompanies", "security-company")));
  await denied(getDoc(doc(inactiveAdmin, "partnerCompanies", "security-company")));
  await denied(getDoc(doc(archivedAdmin, "partnerCompanies", "security-company")));
  await denied(getDoc(doc(inactiveCoordinator, "partnerCompanies", "security-company")));
  await denied(getDoc(doc(archivedCoordinator, "partnerCompanies", "security-company")));
  await denied(getDoc(doc(suspendedCoordinator, "partnerCompanies", "security-company")));

  assert.equal((await getDoc(doc(supervisor, "supervisors", "security-supervisor"))).exists(), true);
  await denied(getDoc(doc(inactiveSupervisor, "supervisors", "security-supervisor-inactive")));
  await denied(getDoc(doc(archivedSupervisor, "supervisors", "security-supervisor-archived")));

  const ownJournal = doc(bsitStudent, "journals", "security-journal-bsit");
  const otherJournal = doc(bsitStudent, "journals", "security-journal-bshm");
  assert.equal((await getDoc(ownJournal)).exists(), true);
  assert.equal((await getDoc(doc(legacyStudent, "journals", "security-journal-legacy"))).exists(), true);
  await denied(getDoc(otherJournal));
  await denied(deleteDoc(otherJournal));
  await denied(setDoc(doc(bsitStudent, "journals", "security-journal-spoof"), {
    studentUid: "security-student-bshm",
    date: "2026-12-01",
    taskPerformed: "Task",
    skillsLearned: "",
    problemsEncountered: "",
    reflection: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await denied(updateDoc(ownJournal, { studentUid: "security-student-bshm" }));
  await updateDoc(ownJournal, {
    reflection: "Updated without changing journal ownership",
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(bsitStudent, "journals", "security-journal-new"), {
    studentUid: "security-student-bsit",
    date: "2026-12-02",
    taskPerformed: "Task",
    skillsLearned: "",
    problemsEncountered: "",
    reflection: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(bsitStudent, "journals", "security-journal-new"), {
    reflection: "Updated by owner",
    updatedAt: serverTimestamp(),
  });
  await deleteDoc(doc(bsitStudent, "journals", "security-journal-new"));
  await denied(getDocs(query(
    collection(bsitStudent, "journals"),
    where("studentUid", "==", "security-student-bshm"),
  )));

  const coordinatorJournals = await getDocs(query(
    collection(bsitCoordinator, "journals"),
    where("studentUid", "==", "security-student-bsit"),
  ));
  assert.deepEqual(coordinatorJournals.docs.map((entry) => entry.id), ["security-journal-bsit"]);
  const bulkJournalStudents = ["security-student-bsit", ...extraJournalStudents];
  let bulkJournalCount = 0;
  for (let index = 0; index < bulkJournalStudents.length; index += 4) {
    const chunk = bulkJournalStudents.slice(index, index + 4);
    const chunkSnapshot = await getDocs(query(
      collection(bsitCoordinator, "journals"),
      where("studentUid", "in", chunk),
    ));
    bulkJournalCount += chunkSnapshot.size;
  }
  assert.equal(bulkJournalCount, bulkJournalStudents.length);
  await denied(getDoc(doc(bsitCoordinator, "journals", "security-journal-bsit-secondary")));
  assert.equal((await getDoc(doc(secondaryBsitCoordinator, "journals", "security-journal-bsit-secondary"))).exists(), true);
  await denied(getDoc(doc(bsitCoordinator, "journals", "security-journal-bshm")));
  await denied(getDocs(query(
    collection(bsitCoordinator, "journals"),
    where("studentUid", "==", "security-student-bshm"),
  )));
  await denied(deleteDoc(doc(bsitCoordinator, "journals", "security-journal-bsit")));
  await denied(getDoc(doc(supervisor, "journals", "security-journal-bsit")));
  assert.equal((await getDoc(doc(admin, "journals", "security-journal-bshm"))).exists(), true);
  await deleteDoc(doc(admin, "journals", "security-journal-bshm"));
  await setDoc(doc(admin, "journals", "security-journal-admin"), { studentUid: "security-student-bshm" });

  assert.equal((await getDocs(query(
    collection(bshmStudent, "journals"),
    where("studentUid", "==", "security-student-bshm"),
  ))).size, 1);

  const legacyApplication = doc(admin, "applications", "security-application-legacy");
  const legacyEvaluation = doc(admin, "evaluations", "security-evaluation-legacy");
  await denied(getDoc(legacyApplication));
  await denied(updateDoc(legacyApplication, { status: "REVIEWED" }));
  await denied(deleteDoc(legacyApplication));
  await denied(setDoc(doc(admin, "applications", "security-application-new"), {
    studentUid: "security-student-bsit",
    status: "PENDING",
  }));
  await denied(getDoc(legacyEvaluation));
  await denied(updateDoc(legacyEvaluation, { status: "COMPLETED" }));
  await denied(deleteDoc(legacyEvaluation));
  await denied(setDoc(doc(admin, "evaluations", "security-evaluation-new"), {
    studentUid: "security-student-bsit",
    status: "PENDING",
  }));
});
