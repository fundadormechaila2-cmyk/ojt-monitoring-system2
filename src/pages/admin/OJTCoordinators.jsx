import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Mail,
  Pencil,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  DEPARTMENTS,
  departmentFields,
  departmentIdFor,
  departmentLabel,
  recordDepartmentId,
} from "../../constants/departments";
import { DataCard, PageHero } from "../../components/WorkspaceUI";
import { db } from "../../services/firebase";
import { syncRoleAccount } from "../../services/accountCollections";
import {
  createCoordinatorAccount,
  resendCoordinatorSetupEmail,
} from "../../services/coordinatorAccountService";
import DepartmentBadge from "../../components/DepartmentBadge";
import { updateAccountEmail } from "../../services/accountEmailService";
import "./OJTCoordinators.css";

const emptyForm = {
  fullName: "",
  coordinatorId: "",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  department: "",
};

function coordinatorName(coordinator) {
  return (
    `${coordinator.firstName || ""} ${coordinator.lastName || ""}`.trim() ||
    coordinator.fullName ||
    coordinator.displayName ||
    "Unnamed coordinator"
  );
}

function coordinatorIdentifier(coordinator) {
  return coordinator.coordinatorId || coordinator.id;
}

function OJTCoordinators() {
  const [coordinators, setCoordinators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All departments");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [selectedCoordinator, setSelectedCoordinator] = useState(null);
  const [editingCoordinator, setEditingCoordinator] = useState(null);
  const [addingCoordinator, setAddingCoordinator] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [resendingCoordinatorId, setResendingCoordinatorId] = useState("");

  useEffect(() => {
    return onSnapshot(
      collection(db, "users"),
      (snapshot) => {
        setCoordinators(
          snapshot.docs
            .map((item) => ({ id: item.id, ...item.data() }))
            .filter((item) => item.role === "coordinator" && item.isArchived !== true),
        );
        setLoadError("");
        setLoading(false);
      },
      (snapshotError) => {
        console.error("Unable to load coordinator accounts:", snapshotError);
        setLoadError("Coordinator accounts could not be loaded. Check Firestore permissions.");
        setLoading(false);
      },
    );
  }, []);

  const departments = useMemo(
    () => [
      ...new Set([
        ...DEPARTMENTS.map((department) => department.label),
        ...coordinators
          .map((coordinator) => departmentLabel(coordinator.department))
          .filter(Boolean),
      ]),
    ],
    [coordinators],
  );

  const filteredCoordinators = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return coordinators.filter((coordinator) => {
      const matchesSearch =
        !query ||
        `${coordinatorName(coordinator)} ${coordinatorIdentifier(coordinator)} ${coordinator.email || ""} ${coordinator.department || ""}`
          .toLowerCase()
          .includes(query);
      const status = String(coordinator.status || "ACTIVE").toUpperCase();
      const matchesStatus =
        statusFilter === "All statuses" || status === statusFilter;
      const matchesDepartment =
        departmentFilter === "All departments" ||
        departmentLabel(coordinator.department) === departmentFilter;
      return matchesSearch && matchesStatus && matchesDepartment;
    });
  }, [coordinators, departmentFilter, searchTerm, statusFilter]);

  const activeCount = coordinators.filter(
    (coordinator) => String(coordinator.status || "ACTIVE").toUpperCase() === "ACTIVE",
  ).length;
  const pendingPasswordChanges = coordinators.filter(
    (coordinator) => coordinator.mustChangePassword,
  ).length;

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const closeForm = () => {
    if (saving) return;
    setAddingCoordinator(false);
    setEditingCoordinator(null);
    setForm(emptyForm);
    setError("");
  };

  const openEditCoordinator = (coordinator) => {
    setSelectedCoordinator(null);
    setEditingCoordinator(coordinator);
    setForm({
      coordinatorId: coordinator.coordinatorId || "",
      firstName: coordinator.firstName || "",
      lastName: coordinator.lastName || "",
      email: coordinator.email || "",
      phone: coordinator.phone || "",
      department: departmentLabel(coordinator.department) || "",
    });
    setError("");
  };

  const saveCoordinator = async (event) => {
    event.preventDefault();
    setError("");

    const coordinatorId = form.coordinatorId.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();
    if (!coordinatorId) {
      setError("Coordinator ID is required.");
      return;
    }
    if (!email) {
      setError("Email address is required.");
      return;
    }
    if (!phone) {
      setError("Contact number is required.");
      return;
    }

    const duplicateCoordinatorId = coordinators.find(
      (coordinator) =>
        coordinator.id !== editingCoordinator?.id &&
        String(coordinator.coordinatorId || "").trim().toLowerCase() === coordinatorId.toLowerCase(),
    );
    if (duplicateCoordinatorId) {
      setError(`Coordinator ID ${coordinatorId} is already in use.`);
      return;
    }

    const departmentId = departmentIdFor(form.department);
    const existing = coordinators.find(
      (coordinator) =>
        coordinator.id !== editingCoordinator?.id &&
        recordDepartmentId(coordinator) === departmentId &&
        String(coordinator.status || "ACTIVE").toUpperCase() !== "INACTIVE",
    );
    if (departmentId === "BSBA" && existing) {
      setError(
        `${coordinatorName(existing)} already manages the BSBA department (Financial and Marketing Management). Only one BSBA coordinator is allowed.`,
      );
      return;
    }

    setSaving(true);
    try {
      if (editingCoordinator) {
        if (
          email.toLowerCase() !==
          String(editingCoordinator.email || "").trim().toLowerCase()
        ) {
          await updateAccountEmail(editingCoordinator.id, email);
        }
        await updateDoc(doc(db, "users", editingCoordinator.id), {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          coordinatorId: form.coordinatorId.trim(),
          email,
          phone: form.phone.trim(),
          department: form.department,
          ...departmentFields(form.department),
          updatedAt: serverTimestamp(),
        });
        await syncRoleAccount(editingCoordinator.id);
        setEditingCoordinator(null);
        setForm(emptyForm);
        setNotice(
          `Coordinator details updated for ${form.firstName.trim()} ${form.lastName.trim()}.`,
        );
        window.setTimeout(() => setNotice(""), 5000);
        return;
      }

      const result = await createCoordinatorAccount({
        fullName: form.fullName,
        coordinatorId: form.coordinatorId,
        email: form.email,
        phone: form.phone,
        department: departmentId,
      });

      setAddingCoordinator(false);
      setForm(emptyForm);
      if (result.emailStatus === "Sent") {
        setNotice(
          `Coordinator account created for ${form.fullName.trim()}. A password setup email was requested for ${result.email}.`,
        );
        window.setTimeout(() => setNotice(""), 5000);
      } else {
        setError(
          `The coordinator account was created, but the password setup email could not be confirmed (status: ${result.emailStatus}). Use the resend email button to try again.`,
        );
      }
    } catch (createError) {
      console.error("Unable to create coordinator account:", createError);
      setError(createError.message || "Unable to create coordinator account.");
    } finally {
      setSaving(false);
    }
  };

  const resendSetupEmail = async (coordinator) => {
    setResendingCoordinatorId(coordinator.id);
    setError("");
    setNotice("");
    try {
      const result = await resendCoordinatorSetupEmail(coordinator.id);
      if (result.emailStatus !== "Sent") {
        throw new Error(`Email delivery to ${result.email} could not be confirmed (status: ${result.emailStatus}).`);
      }
      setNotice(`Password setup email requested for ${result.email}.`);
      window.setTimeout(() => setNotice(""), 5000);
    } catch (resendError) {
      console.error("Unable to resend coordinator password setup email:", resendError);
      setError(resendError.message || "Unable to resend the password setup email.");
    } finally {
      setResendingCoordinatorId("");
    }
  };

  if (loading) {
    return (
      <main className="coordinators-page coordinators-state">
        <PageHero
          eyebrow="ADMIN WORKSPACE · OJT COORDINATORS"
          title="OJT Coordinators"
          subtitle="Create and manage coordinator profiles and login access."
        />
        <p>Loading coordinator accounts...</p>
      </main>
    );
  }

  return (
    <main className="coordinators-page">
      <PageHero
        eyebrow="ADMIN WORKSPACE · OJT COORDINATORS"
        title="OJT Coordinators"
        subtitle="Create and manage coordinator profiles and login access."
        action={
          <button
            type="button"
            className="coordinators-primary"
            onClick={() => {
              setForm(emptyForm);
              setError("");
              setAddingCoordinator(true);
            }}
          >
            <Plus size={17} /> Add Coordinator
          </button>
        }
      />

      {(loadError || error) && (
        <div className="coordinators-alert" role="alert">
          <AlertCircle size={17} />
          <span>{error || loadError}</span>
        </div>
      )}

      {notice && (
        <div className="coordinators-notice" role="status">
          <CheckCircle2 size={17} /> {notice}
        </div>
      )}

      <section className="coordinators-summary" aria-label="Coordinator summary">
        <article>
          <span className="coordinators-summary-icon blue"><Users size={19} /></span>
          <div><p>Total Coordinators</p><strong>{coordinators.length}</strong></div>
        </article>
        <article>
          <span className="coordinators-summary-icon green"><CheckCircle2 size={19} /></span>
          <div><p>Active Accounts</p><strong>{activeCount}</strong></div>
        </article>
        <article>
          <span className="coordinators-summary-icon amber"><AlertCircle size={19} /></span>
          <div><p>First Login Password Changes</p><strong>{pendingPasswordChanges}</strong></div>
        </article>
      </section>

      <DataCard className="coordinators-panel">
        <div className="coordinators-toolbar">
          <label className="coordinators-search">
            <Search size={16} />
            <span className="sr-only">Search coordinators</span>
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search name, ID, email, or department"
            />
          </label>
          <div className="coordinators-filters">
            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(event) => setDepartmentFilter(event.target.value)}
            >
              <option>All departments</option>
              {departments.map((department) => (
                <option key={department} value={department}>{department}</option>
              ))}
            </select>
            <select
              aria-label="Filter by account status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option>All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        <div className="coordinators-table-wrap">
          <table className="coordinators-table">
            <thead>
              <tr>
                <th>Coordinator</th>
                <th>Coordinator ID</th>
                <th>Department</th>
                <th>Email</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Account</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {filteredCoordinators.map((coordinator) => {
                const status = String(coordinator.status || "ACTIVE").toUpperCase();
                return (
                  <tr key={coordinator.id}>
                    <td><strong>{coordinatorName(coordinator)}</strong></td>
                    <td>{coordinatorIdentifier(coordinator)}</td>
                    <td><DepartmentBadge value={coordinator.department || coordinator.departmentId} /></td>
                    <td>{coordinator.email || "—"}</td>
                    <td>{coordinator.phone || "—"}</td>
                    <td>
                      <span className={`coordinators-status ${status.toLowerCase()}`}>
                        {status === "ACTIVE" ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td>
                      {coordinator.mustChangePassword
                        ? "Password change required"
                        : coordinator.accountNotificationStatus === "Failed"
                          ? "Setup email failed"
                          : coordinator.accountNotificationStatus === "Pending"
                            ? "Setup email pending"
                            : coordinator.accountNotificationStatus === "Sent"
                              ? "Setup email sent"
                              : "Ready"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="coordinators-icon-button"
                        title="Resend password setup email"
                        aria-label={`Resend password setup email to ${coordinatorName(coordinator)}`}
                        disabled={resendingCoordinatorId === coordinator.id}
                        onClick={() => resendSetupEmail(coordinator)}
                      >
                        <Mail size={16} />
                      </button>
                      <button
                        type="button"
                        className="coordinators-icon-button"
                        title="View coordinator details"
                        aria-label={`View ${coordinatorName(coordinator)}`}
                        onClick={() => setSelectedCoordinator(coordinator)}
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        type="button"
                        className="coordinators-icon-button"
                        title="Edit coordinator"
                        aria-label={`Edit ${coordinatorName(coordinator)}`}
                        onClick={() => openEditCoordinator(coordinator)}
                      >
                        <Pencil size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!filteredCoordinators.length && (
            <div className="coordinators-empty">
              {loadError
                ? "Coordinator records are unavailable."
                : coordinators.length
                  ? "No coordinators match these filters."
                  : "No coordinator accounts yet. Add a coordinator to get started."}
            </div>
          )}
        </div>
        <footer className="coordinators-footer">
          Showing {filteredCoordinators.length} of {coordinators.length} coordinators
        </footer>
      </DataCard>

      {(addingCoordinator || editingCoordinator) && (
        <div
          className="coordinators-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            className="coordinators-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="coordinator-form-title"
          >
            <header>
              <div>
                <p>Coordinator account</p>
                <h2 id="coordinator-form-title">
                  {editingCoordinator ? "Edit Coordinator" : "Add Coordinator"}
                </h2>
                <span>
                  {editingCoordinator
                    ? "Update the coordinator profile."
                    : "Create a coordinator account and email the login credentials."}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close"
                disabled={saving}
                onClick={closeForm}
              >
                <X size={18} />
              </button>
            </header>
            <form className="coordinators-form" onSubmit={saveCoordinator}>
              {editingCoordinator ? (
                <>
                  <label>
                    First name
                    <input required value={form.firstName} onChange={(event) => updateField("firstName", event.target.value)} />
                  </label>
                  <label>
                    Last name
                    <input required value={form.lastName} onChange={(event) => updateField("lastName", event.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Coordinator ID
                    <input
                      required
                      maxLength={50}
                      value={form.coordinatorId}
                      onChange={(event) => updateField("coordinatorId", event.target.value)}
                    />
                  </label>
                  <label>
                    Full Name
                    <input
                      required
                      maxLength={120}
                      value={form.fullName}
                      onChange={(event) => updateField("fullName", event.target.value)}
                    />
                  </label>
                  <label>
                    Contact number
                    <input
                      type="tel"
                      required
                      maxLength={30}
                      value={form.phone}
                      onChange={(event) => updateField("phone", event.target.value)}
                    />
                  </label>
                </>
              )}
              <label>
                Email address
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={form.email}
                  onChange={(event) => updateField("email", event.target.value)}
                />
              </label>
              {editingCoordinator && (
                <>
                  <label>
                    Coordinator ID
                    <input required maxLength={50} value={form.coordinatorId} onChange={(event) => updateField("coordinatorId", event.target.value)} />
                  </label>
                  <label>
                    Contact number
                    <input type="tel" required maxLength={30} value={form.phone} onChange={(event) => updateField("phone", event.target.value)} />
                  </label>
                </>
              )}
              <label>
                Department
                <select required value={form.department} onChange={(event) => updateField("department", event.target.value)}>
                  <option value="">Select department</option>
                  {DEPARTMENTS.map((department) => (
                    <option key={department.id} value={department.label}>{department.label}</option>
                  ))}
                </select>
              </label>
              <p className="coordinators-form-note">
                {editingCoordinator
                  ? "Changing the email also updates the coordinator's login address."
                  : "A password setup link will be sent to this email. The coordinator must set a password before signing in."}
              </p>
              <footer>
                <button type="button" className="coordinators-secondary" disabled={saving} onClick={closeForm}>Cancel</button>
                <button type="submit" className="coordinators-primary" disabled={saving}>
                  {saving
                    ? editingCoordinator
                      ? "Saving changes..."
                      : "Creating account..."
                    : editingCoordinator
                      ? "Save changes"
                      : "Create coordinator"}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}

      {selectedCoordinator && (
        <div
          className="coordinators-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedCoordinator(null);
          }}
        >
          <section className="coordinators-dialog" role="dialog" aria-modal="true" aria-labelledby="coordinator-details-title">
            <header>
              <div>
                <p>Coordinator details</p>
                <h2 id="coordinator-details-title">{coordinatorName(selectedCoordinator)}</h2>
                <span>{coordinatorIdentifier(selectedCoordinator)}</span>
              </div>
              <button type="button" aria-label="Close" onClick={() => setSelectedCoordinator(null)}><X size={18} /></button>
            </header>
            <dl className="coordinators-details">
              <div><dt>Email</dt><dd>{selectedCoordinator.email || "—"}</dd></div>
              <div><dt>Contact number</dt><dd>{selectedCoordinator.phone || "—"}</dd></div>
              <div><dt>Department</dt><dd><DepartmentBadge value={selectedCoordinator.department || selectedCoordinator.departmentId} /></dd></div>
              <div><dt>Status</dt><dd>{String(selectedCoordinator.status || "ACTIVE").toUpperCase()}</dd></div>
            </dl>
          </section>
        </div>
      )}
    </main>
  );
}

export default OJTCoordinators;
