const { getAuth } = require("firebase-admin/auth");
const { FieldValue, getFirestore } = require("firebase-admin/firestore");
const { HttpsError, onCall } = require("firebase-functions/v2/https");
const { isAccountLive } = require("./accountState");
const { roleAccountRef } = require("./roleAccounts");

async function requireProfile(db, uid) {
  const snapshot = await db.collection("users").doc(uid).get();
  return snapshot.exists ? snapshot.data() : null;
}

async function updateAccountEmailHandler(request) {
  if (!request.auth?.uid) {
    throw new HttpsError("unauthenticated", "Sign in to update an email address.");
  }

  const db = getFirestore();
  const caller = await requireProfile(db, request.auth.uid);
  if (!isAccountLive(caller)) {
    throw new HttpsError("permission-denied", "Your account is not active.");
  }

  const targetUid = String(request.data?.uid || request.auth.uid).trim();
  const email = String(request.data?.email || "").trim().toLowerCase();
  if (!targetUid) {
    throw new HttpsError("invalid-argument", "A user account is required.");
  }
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }

  const isSelf = targetUid === request.auth.uid;
  if (!isSelf && caller.role !== "admin") {
    if (caller.role !== "coordinator") {
      throw new HttpsError("permission-denied", "You cannot change another account's email.");
    }
  }

  const targetRef = db.collection("users").doc(targetUid);
  const targetSnapshot = await targetRef.get();
  if (!targetSnapshot.exists) {
    throw new HttpsError("not-found", "The account no longer exists.");
  }
  const target = targetSnapshot.data();
  if (
    !isSelf &&
    caller.role === "coordinator" &&
    (target.role !== "supervisor" ||
      target.department !== caller.department)
  ) {
    throw new HttpsError("permission-denied", "You can only change email addresses for supervisors in your department.");
  }

  try {
    await getAuth().updateUser(targetUid, { email, emailVerified: false });
  } catch (error) {
    if (error.code === "auth/email-already-exists") {
      throw new HttpsError("already-exists", "This email address is already registered.");
    }
    if (error.code === "auth/invalid-email") {
      throw new HttpsError("invalid-argument", "Enter a valid email address.");
    }
    throw new HttpsError("internal", "The login email could not be updated.");
  }

  const changes = {
    email,
    updatedAt: FieldValue.serverTimestamp(),
  };
  const batch = db.batch();
  batch.update(targetRef, changes);

  const roleRef = roleAccountRef(db, target.role, targetUid);
  if (roleRef) batch.set(roleRef, changes, { merge: true });

  const rosterFields = ["studentUid", "userUid", "accountUid"];
  for (const field of rosterFields) {
    const snapshot = await db.collection("students").where(field, "==", targetUid).get();
    snapshot.forEach((roster) => {
      batch.update(roster.ref, {
        email,
        accountEmail: email,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
  }

  await batch.commit();
  return { ok: true, uid: targetUid, email };
}

exports.updateAccountEmail = onCall(updateAccountEmailHandler);
exports.updateAccountEmailHandler = updateAccountEmailHandler;
