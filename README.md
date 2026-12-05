# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

## Android app

The web app can be packaged for Android with Capacitor. Install Android Studio
with the Android SDK. The native `android` project is included in this
repository; from the repository root run:

```powershell
npm install
npm run build
npm run android:sync
npm run android:open
```

In Android Studio, use **Build > Build Bundle(s) / APK(s) > Build APK(s)** for a
test APK. Alternatively, run
`.\android\gradlew.bat -p android assembleDebug`; the APK is written to
`android\app\build\outputs\apk\debug\app-debug.apk`. Generate a signed APK or
Android App Bundle for distribution. Re-run `npm run build` and
`npm run android:sync` after web app changes. Camera-based QR scanning requests
camera permission; test it on a physical Android device.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Account management

Account actions use the Firebase `manageAccount` Cloud Function by default.
For local development without Cloud Functions, the trusted local server uses
the Firebase Admin SDK. Create a dedicated service account for the Firebase
project `ojt-monitoringsystem2` with only the Firebase Authentication and
Firestore permissions this server needs. Download its private key to a
location outside this repository (for example,
`C:\secure\ojt-monitoringsystem2-adminsdk.json`). Do not put that key in
frontend environment variables or commit it.

Open a PowerShell terminal in the repository and start the backend:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\ojt-monitoringsystem2-adminsdk.json"
$env:GCLOUD_PROJECT = "ojt-monitoringsystem2"
npm run account-server
```

In a second PowerShell terminal in the repository, start the frontend using the
local backend:

```powershell
$env:VITE_ACCOUNT_API = "local"
npm run dev
```

The backend listens only on `http://127.0.0.1:5055`. Permanent deletion
requires an authenticated, active administrator. Permanent deletion removes the Authentication account, user profile, student
roster, and records linked to the student.

To use the deployed Cloud Function instead, deploy it to the configured
project. This deployment also includes `completePasswordChange`, which is
required for accounts that must replace a temporary password at first sign-in:

```powershell
firebase deploy --only functions:manageAccount,functions:manageAccountApi,functions:completePasswordChange,hosting --project ojt-monitoringsystem2
```

The first Cloud Functions deployment may require the project owner to enable
the Cloud Build and Artifact Registry APIs. If deployment reports a permission
error enabling either API, the owner can enable them in Google Cloud Console,
then rerun the deploy command above.

## Coordinator and supervisor UI

The coordinator dashboard, student list, and attendance page query records
assigned to the signed-in coordinator. Attendance is read-only for
coordinators; supervisors record attendance. Partner companies and reports
are not yet available. Coordinators and supervisors use
the Admin Settings interface to manage their own profile and password.
Supervisor notification preferences are unavailable and are not saved.

Student attendance QR codes are issued and validated by server-side Cloud
Functions. They are signed, expire after 30 seconds, and use server-side replay
protection. Supervisor QR scans and manual attendance submissions are also
validated by Cloud Functions. Configure the signing secret and deploy the
attendance functions as described in [the Functions documentation](./functions/README.md).

The repository's Firestore rules may differ from the live deployment. Compare
them with the active rules before deploying; replacing the live rules with an
older local ruleset can disrupt other features.
Coordinator roster and attendance access requires a recognized department on
the coordinator (a canonical `departmentId` or a legacy `department`), and
matching canonical `departmentId` values on the student profile and roster record,
plus the current `coordinatorUid` on both student documents. The student profile
must link to the roster with `studentRecordId`, and the roster must link back
with `studentUid`. BSBA majors use the shared `BSBA` department ID. Legacy,
missing, or inconsistent links and department IDs must be reconciled by an
administrator before those records can be accessed; missing roster department
IDs will not appear in the coordinator's roster query. With consistent links,
the coordinator can review the student's complete attendance history, including
records from before a reassignment. Merge the relevant local rules into the
active rules after comparison and deploy the students `coordinatorUid` /
`departmentId` composite index in `firestore.indexes.json` before relying on
these queries.
The coordinator supervisor directory queries the coordinator's exact stored
`department` value, matching the live access rule and the `users` role /
department index. An administrator must reconcile legacy supervisor department
values that differ from their coordinator's value before they appear.
The self-profile update rule in `firestore.rules` must be merged into the active
rules before coordinators and supervisors can save profile changes. It permits
only their own first name, last name, contact number, and update timestamp.
To test these permissions locally with the Firebase CLI and Firestore emulator:

```powershell
firebase emulators:exec --project demo-settings --only firestore "node --test tests\settings-rules.test.js"
```

Run the attendance access checks with:

```powershell
firebase emulators:exec --project demo-settings --only firestore "node --test tests\attendance-rules.test.js"
```

Run the Firestore account lifecycle, coordinator department-scope, and journal
authorization checks with:

```powershell
firebase emulators:exec --config firebase.account-setup-emulator.json --project demo-settings --only firestore "node --test tests\firestore-security-rules.test.js"
```

The login flow requires Terms acceptance once per version and stores an
immutable, user-owned record under `users/{uid}/termsAcceptances`. Increment
`TERMS_VERSION` in `src/services/termsAcceptanceService.js` and update its
matching version in `firestore.rules` whenever the Terms change; deploy the
hosting app and Firestore rules together so users are asked to accept the new
version. Test the related Firestore rules with:

```powershell
firebase emulators:exec --project demo-settings --only firestore "node --test tests\terms-acceptance-rules.test.js"
```

The frontend calls `manageAccountApi` with the current Firebase ID token in a
Bearer authorization header. The endpoint verifies that token with Firebase
Admin before invoking the account-management logic. The callable
`manageAccount` remains available for compatibility.

Student and coordinator creation uses Firebase Authentication password-setup
emails and administrator Firestore permissions. Legacy accounts with a
required temporary-password change still need a deployed Cloud Function. See
[the Functions documentation](./functions/README.md#student-and-coordinator-registration)
for configuration, deployment, recovery, and verification instructions.
