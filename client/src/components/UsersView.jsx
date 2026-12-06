import { useState } from "react";
import {
  fullPermissions,
  PERMISSION_KEYS,
  standardUserPermissions,
  USER_ROLES
} from "../config/businessTemplates";
import { dateOf, money, number } from "../utils/finance";
import { API_BASE, getAuthHeaders } from "../utils/invoiceShare";
import { CommonTable, Field, Modal, SelectField, Stat, Status } from "./UI";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function UsersView({
  users,
  setUsers,
  activeUser,
  onSwitchUser,
  invoices,
  setInvoices,
  notifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotificationRecord,
  settings,
  makeId,
  flash
}) {
  const cur = settings?.currency || "PKR (Rs.)";
  const isAdmin =
    activeUser?.role === "Admin / Manager" ||
    activeUser?.role === "Admin" ||
    Boolean(activeUser?.permissions?.users);

  // Add / Edit User Modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    name: "",
    username: "",
    email: "",
    role: "User 1",
    status: "Active",
    pin: "",
    permissions: standardUserPermissions()
  });

  const [editForm, setEditForm] = useState(null);
  const [statusConfirmUser, setStatusConfirmUser] = useState(null);
  const [permModalUser, setPermModalUser] = useState(null);
  const [permDraft, setPermDraft] = useState({});

  // Confirmation Modals
  const [deleteConfirmUser, setDeleteConfirmUser] = useState(null);

  const pendingInvoices = invoices.filter(
    (i) => i.status === "Pending Approval" || i.status === "Rejected"
  );

  const isPrimaryAdminUser = (u) =>
    String(u?.client_id || "") === "user-1" || String(u?.id || "") === "1";

  const isUserActive = (u) =>
    u && u.is_active !== false && String(u.status || "Active").toLowerCase() !== "inactive";

  const addUser = async () => {
    if (!isAdmin) return flash("Only Admin can add users.");
    const name = form.name.trim();
    const username = form.username.trim();
    const email = form.email.trim().toLowerCase();

    if (!name) return flash("Full Name is required.");
    if (form.pin && !/^\d{4}$/.test(form.pin.trim())) {
      return flash("User PIN must be 4 digits (or leave blank).");
    }

    if (
      users.some(
        (u) =>
          (email && u.email?.trim().toLowerCase() === email) ||
          (username && u.username?.trim().toLowerCase() === username.toLowerCase())
      )
    ) {
      return flash("A user with this email or username already exists.");
    }

    const id = makeId("user");
    const status = userForm.status === "Inactive" ? "Inactive" : "Active";
    const newUser = {
      id,
      client_id: id,
      name,
      username,
      email,
      role: form.role,
      status: form.status === "Inactive" ? "Inactive" : "Active",
      is_active: form.status !== "Inactive",
      pin: form.pin.trim(),
      permissions: isRoleAdmin ? fullPermissions() : { ...form.permissions }
    };

    setUsers((old) => [...old, newUser]);

    if (navigator.onLine) {
      fetch(`${API_BASE}/api/users`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(newUser)
      }).catch(() => {});
    }

    setForm({
      name: "",
      username: "",
      email: "",
      role: "User 1",
      status: "Active",
      pin: "",
      permissions: standardUserPermissions()
    });
    flash(`User ${name} (${form.role}) created.`);
  };

  const openEditUser = (u) => {
    if (!isAdmin) return flash("Only Admin can edit users.");
    setEditingUser(u);
    setEditForm({
      name: u.name || "",
      username: u.username || "",
      email: u.email || "",
      role: u.role || "User 1",
      status: isUserActive(u) ? "Active" : "Inactive",
      pin: u.pin || "",
      permissions:
        u.permissions ||
        (u.role === "Admin / Manager" || u.role === "Admin"
          ? fullPermissions()
          : standardUserPermissions())
    });
  };

  const saveEditUser = async (e) => {
    e.preventDefault();
    if (!editingUser || !editForm) return;
    if (!isAdmin) return flash("Unauthorized to edit users.");

    const name = editForm.name.trim();
    const username = editForm.username.trim();
    const email = editForm.email.trim().toLowerCase();

    if (!name) return flash("Name is required.");
    if (editForm.pin && !/^\d{4}$/.test(editForm.pin.trim())) {
      return flash("User PIN must be 4 digits (or blank).");
    }
    if (isPrimaryAdminUser(editingUser) && editForm.status === "Inactive") {
      return flash("Primary Admin account cannot be deactivated.");
    }

    const dup = users.find(
      (u) =>
        String(u.id) !== String(editingUser.id) &&
        ((email && u.email?.trim().toLowerCase() === email) ||
          (username && u.username?.trim().toLowerCase() === username.toLowerCase()))
    );
    if (dup) {
      return flash("Email or username already belongs to another user.");
    }

    const updatedUser = {
      ...editingUser,
      name,
      username,
      email,
      role: editForm.role,
      status: editForm.status,
      is_active: editForm.status === "Active",
      pin: editForm.pin.trim(),
      permissions:
        editForm.role === "Admin / Manager" ? fullPermissions() : { ...editForm.permissions }
    };

    setUsers((old) =>
      old.map((u) => (String(u.id) === String(editingUser.id) ? updatedUser : u))
    );

    if (navigator.onLine) {
      fetch(
        `${API_BASE}/api/users/${encodeURIComponent(editingUser.client_id || editingUser.id)}`,
        {
          method: "PUT",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify(updatedUser)
        }
      ).catch(() => {});
    }

    setEditingUser(null);
    setEditForm(null);
    flash(`User ${name} updated (original ID preserved).`);
  };

  const confirmToggleStatus = async () => {
    const u = statusConfirmUser;
    if (!u) return;
    const currentlyActive = isUserActive(u);
    const nextStatus = currentlyActive ? "Inactive" : "Active";

    if (isPrimaryAdminUser(u) && nextStatus === "Inactive") {
      setStatusConfirmUser(null);
      return flash("Primary Admin account is protected and cannot be deactivated.");
    }

    const otherActiveAdmins = users.filter(
      (x) =>
        String(x.id) !== String(u.id) &&
        isUserActive(x) &&
        (x.role === "Admin / Manager" || x.role === "Admin")
    );
    if ((u.role === "Admin / Manager" || u.role === "Admin") && nextStatus === "Inactive" && otherActiveAdmins.length === 0) {
      setStatusConfirmUser(null);
      return flash("Cannot deactivate the only active Admin account.");
    }

    setUsers((old) =>
      old.map((x) =>
        String(x.id) === String(u.id)
          ? { ...x, status: nextStatus, is_active: nextStatus === "Active" }
          : x
      )
    );

    if (navigator.onLine) {
      fetch(
        `${API_BASE}/api/users/${encodeURIComponent(u.client_id || u.id)}/status`,
        {
          method: "PATCH",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ status: nextStatus })
        }
      ).catch(() => {});
    }

    setStatusConfirmUser(null);
    flash(`${u.name} is now ${nextStatus}. Existing records and history preserved.`);
  };

  const openPermEditor = (u) => {
    if (!isAdmin) return flash("Only Admin / Manager can edit permissions.");
    if (String(u.id) === String(activeUser?.id) && !isActorAdminRole) {
      return flash("You cannot change your own permissions.");
    }
    setPermModalUser(u);
    setPermDraft(
      u.permissions ||
        (isAdminRole(u) ? fullPermissions() : standardUserPermissions())
    );
  };

  const savePermissions = () => {
    if (!permModalUser || !isAdmin) return;
    if (String(permModalUser.id) === String(activeUser?.id) && !isActorAdminRole) {
      return flash("You cannot change your own permissions.");
    }
    const isPrimary = isPrimaryAdminUser(permModalUser);
    const nextPerms = isPrimary
      ? { ...permDraft, dashboard: true, users: true, settings: true }
      : permDraft;
    const nowIso = new Date().toISOString();

    setUsers((old) =>
      old.map((u) => (String(u.id) === String(permModalUser.id) ? { ...u, permissions: permDraft } : u))
    );
    setPermModalUser(null);
    flash(`Permissions updated for ${permModalUser.name}.`);
  };

  const editingSelfRestricted =
    Boolean(editingUser) &&
    String(editingUser.id) === String(activeUser?.id) &&
    !isActorAdminRole;
  const editingPrimary = isPrimaryAdminUser(editingUser);
  const editingSelf = Boolean(editingUser) && String(editingUser.id) === String(activeUser?.id);

  return (
    <>
      <div className="stats" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <Stat
          label="Active Session User"
          value={activeUser?.name || "Admin"}
          icon={"\u{1F464}"}
          tone="blue"
          foot={`Role: ${activeUser?.role}`}
        />
        <Stat
          label="Pending Approvals"
          value={invoices.filter((i) => i.status === "Pending Approval").length}
          icon={"\u{1F9FE}"}
          tone="orange"
          foot="Invoices awaiting Admin approval"
        />
        <Stat
          label="Unread Notifications"
          value={notifications.filter((n) => !n.isRead).length}
          icon={"\u{1F514}"}
          tone="purple"
          foot="Multi-user activity alerts"
        />
      </div>

      {/* Quick User Switcher for Active Users Only */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Switch Active User Session</h3>
            <p>Only Active users can be selected. Inactive users are hidden and blocked from logging in.</p>
          </div>
        </div>
        <div className="user-switch-row">
          {users
            .filter((u) => isUserActive(u))
            .map((u) => (
              <button
                type="button"
                key={u.id}
                className={`user-switch-chip ${String(u.id) === String(activeUser?.id) ? "active" : ""}`}
                onClick={() => onSwitchUser(u)}
              >
                <span className="chip-avatar">{(u.name || "U").charAt(0).toUpperCase()}</span>
                <div>
                  <b>{u.name}</b>
                  <small>{u.role}</small>
                </div>
              </button>
            ))}
        </div>
      </section>

      {/* Invoice Approval Queue */}
      {activeUser?.permissions?.approveInvoices && (
        <section className="panel">
          <div className="panel-head">
            <div>
              <h3>Invoice Approval Queue</h3>
              <p>Review entries submitted by staff users</p>
            </div>
            <span className="pill">Admin Controls</span>
          </div>
          <CommonTable
            headers={["Invoice", "Created By", "Customer", "Date", "Total", "Status", "Actions"]}
            rows={pendingInvoices}
            renderRow={(i) => (
              <tr key={i.id}>
                <td className="strong">{i.invoice_number || i.id}</td>
                <td>{i.createdByName || "User"}</td>
                <td>{i.customer}</td>
                <td>{dateOf(i.date)}</td>
                <td>{money(i.total, cur)}</td>
                <td><Status value={i.status} /></td>
                <td className="actions">
                  <button
                    type="button"
                    className="btn success small"
                    onClick={() => {
                      setInvoices((old) =>
                        old.map((x) => (x.id === i.id ? { ...x, status: "Approved" } : x))
                      );
                      flash(`${i.id} approved.`);
                    }}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn danger small"
                    onClick={() => {
                      setInvoices((old) =>
                        old.map((x) => (x.id === i.id ? { ...x, status: "Rejected" } : x))
                      );
                      flash(`${i.id} rejected.`);
                    }}
                  >
                    Reject
                  </button>
                </td>
              </tr>
            )}
          />
        </section>
      )}

      {/* Add New User */}
      {isAdmin && (
        <div className="form-panel">
          <h3>Add User</h3>
          <div className="form-grid">
            <Field label="Full Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="e.g. Ramzan" />
            <Field label="Username" value={form.username} onChange={(v) => setForm({ ...form, username: v })} placeholder="Optional unique username" />
            <Field label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} placeholder="user@business.com" />
            <Field label="4-Digit PIN (Optional)" value={form.pin} onChange={(v) => setForm({ ...form, pin: v.replace(/\D/g, "").slice(0, 4) })} placeholder="4 digits" />
            <SelectField
              label="Role"
              value={form.role}
              allowEmpty={false}
              onChange={(v) =>
                setForm({
                  ...form,
                  role: v,
                  permissions: v === "Admin / Manager" ? fullPermissions() : standardUserPermissions()
                })
              }
              options={USER_ROLES}
            />
            <SelectField
              label="Status"
              value={form.status}
              allowEmpty={false}
              onChange={(v) => setForm({ ...form, status: v })}
              options={["Active", "Inactive"]}
            />
          </div>
          {form.role !== "Admin / Manager" && (
            <div style={{ marginBottom: 12 }}>
              <small className="muted" style={{ display: "block", marginBottom: 6 }}>User Permissions:</small>
              <div className="perm-list">
                {PERMISSION_KEYS.map((p) => (
                  <label key={p.key} className="perm-check-row">
                    <input
                      type="checkbox"
                      checked={Boolean(form.permissions?.[p.key])}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          permissions: { ...form.permissions, [p.key]: e.target.checked }
                        })
                      }
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <button type="button" className="btn primary" onClick={addUser}>
            Add User
          </button>
        </div>
      )}

      {/* Registered Users Table */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Registered Users ({users.length})</h3>
            <p>Deactivating a user blocks login while preserving all their records and history.</p>
          </div>
        </div>
        <CommonTable
          headers={["Full Name", "Username", "Email", "Role", "Status", "Actions"]}
          rows={users}
          renderRow={(u) => {
            const active = isUserActive(u);
            const protectedAdmin = isPrimaryAdminUser(u);
            return (
              <tr key={u.id}>
                <td className="strong">
                  {u.name} {protectedAdmin && <span className="pill" style={{ marginLeft: 4 }}>Primary</span>}
                </td>
                <td>{u.username || "-"}</td>
                <td>{u.email || "-"}</td>
                <td>{u.role}</td>
                <td><Status value={active ? "Active" : "Inactive"} /></td>
                <td className="actions">
                  {isAdmin && (
                    <>
                      <button type="button" className="btn outline small" onClick={() => openEditUser(u)}>
                        Edit
                      </button>
                      <button type="button" className="btn light small" onClick={() => openPermEditor(u)}>
                        Permissions
                      </button>
                      {!protectedAdmin && (
                        <button
                          type="button"
                          className={`btn small ${active ? "danger" : "success"}`}
                          onClick={() => setStatusConfirmUser(u)}
                        >
                          {active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </>
                  )}
                </td>
              </tr>
            );
          }}
        />
      </section>

      {/* Activity Notifications Log */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Full Activity Notifications Log</h3>
            <p>Click View Details on any notification to jump to the record</p>
          </div>
          <button type="button" className="btn light small" onClick={onMarkAllNotificationsRead}>
            Mark All Read
          </button>
        </div>
        <CommonTable
          headers={["Status", "User", "Activity", "Record", "Time", "Amount", "Action"]}
          rows={notifications}
          renderRow={(n) => (
            <tr key={n.id}>
              <td><Status value={n.isRead ? "Approved" : "Pending"} /></td>
              <td className="strong">{n.userName}</td>
              <td>{n.activityType}</td>
              <td>{n.recordNumber || n.recordId}</td>
              <td>{n.createdAt ? new Date(n.createdAt).toLocaleString() : "-"}</td>
              <td>{number(n.amount) > 0 ? money(n.amount, cur) : "-"}</td>
              <td>
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => {
                    onMarkNotificationRead(n.id);
                    onOpenNotificationRecord(n);
                  }}
                >
                  View Details
                </button>
              </td>
            </tr>
          )}
        />
      </section>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editingUser && editForm)}
        onClose={() => { setEditingUser(null); setEditForm(null); }}
        wide
        title={`Edit User Î“Ã‡Ã¶ ${editingUser?.name || ""}`}
        subtitle={`Preserves ID (${editingUser?.client_id || editingUser?.id}) and transaction history.`}
      >
        {editForm && (
          <form onSubmit={saveEditUser}>
            <div className="form-grid">
              <Field label="Full Name *" value={editForm.name} onChange={(v) => setEditForm({ ...editForm, name: v })} />
              <Field label="Username" value={editForm.username} onChange={(v) => setEditForm({ ...editForm, username: v })} />
              <Field label="Email" value={editForm.email} onChange={(v) => setEditForm({ ...editForm, email: v })} />
              <Field label="4-Digit PIN" value={editForm.pin} onChange={(v) => setEditForm({ ...editForm, pin: v.replace(/\D/g, "").slice(0, 4) })} />
              <SelectField
                label="Role"
                value={editForm.role}
                allowEmpty={false}
                onChange={(v) => setEditForm({ ...editForm, role: v })}
                options={USER_ROLES}
              />
              <SelectField
                label="Status"
                value={editForm.status}
                allowEmpty={false}
                onChange={(v) => setEditForm({ ...editForm, status: v })}
                options={isPrimaryAdminUser(editingUser) ? ["Active"] : ["Active", "Inactive"]}
              />
            </div>
            <div className="perm-list">
              {PERMISSION_KEYS.map((p) => (
                <label key={p.key} className="perm-check-row">
                  <input
                    type="checkbox"
                    checked={Boolean(editForm.permissions?.[p.key])}
                    onChange={(e) =>
                      setEditForm({
                        ...editForm,
                        permissions: { ...editForm.permissions, [p.key]: e.target.checked }
                      })
                    }
                  />
                  <span>{p.label}</span>
                </label>
              ))}
            </div>
            <button type="submit" className="btn primary full">
              Save User Changes
            </button>
          </form>
        )}
      </Modal>

      {/* Status Confirmation Modal */}
      <Modal
        open={Boolean(statusConfirmUser)}
        onClose={() => setStatusConfirmUser(null)}
        title={isUserActive(statusConfirmUser) ? "Deactivate User?" : "Activate User?"}
        subtitle={
          isUserActive(statusConfirmUser)
            ? `${statusConfirmUser?.name} will no longer be able to log in or access BizManager, while all their records and history remain safe.`
            : `${statusConfirmUser?.name} will be reactivated and allowed to log in again.`
        }
      >
        <div className="actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn outline" onClick={() => setStatusConfirmUser(null)}>
            Cancel
          </button>
          <button
            type="button"
            className={`btn ${isUserActive(statusConfirmUser) ? "danger" : "primary"}`}
            onClick={confirmToggleStatus}
          >
            Confirm {isUserActive(statusConfirmUser) ? "Deactivate" : "Activate"}
          </button>
        </div>
      </Modal>

      {/* Permissions Quick Modal */}
      <Modal
        open={Boolean(permModalUser)}
        onClose={() => setPermModalUser(null)}
        title={`Permissions Î“Ã‡Ã¶ ${permModalUser?.name || ""}`}
        subtitle={`Configure module and action permissions for ${permModalUser?.role || ""}`}
      >
        <div className="perm-list">
          {PERMISSION_KEYS.map((p) => {
            const lockedPerm =
              isPrimaryAdminUser(permModalUser) &&
              (p.key === "users" || p.key === "settings" || p.key === "dashboard");
            return (
              <label key={p.key} className="perm-check-row">
                <input
                  type="checkbox"
                  disabled={lockedPerm}
                  checked={Boolean(permDraft[p.key])}
                  onChange={(e) => setPermDraft({ ...permDraft, [p.key]: e.target.checked })}
                />
                <span>{p.label}</span>
              </label>
            );
          })}
        </div>
        <button type="button" className="btn primary full" onClick={savePermissions}>
          Save Permissions
        </button>
      </Modal>

      {/* Status Toggle Confirmation Modal */}
      <Modal
        open={Boolean(statusConfirmUser)}
        onClose={() => setStatusConfirmUser(null)}
        title={
          isUserActive(statusConfirmUser)
            ? `Deactivate ${statusConfirmUser?.name}?`
            : `Activate ${statusConfirmUser?.name}?`
        }
        subtitle="Confirm user account status change"
      >
        {statusConfirmUser && (
          <div>
            <p className="muted" style={{ fontSize: 12, lineHeight: 1.6, marginBottom: 16 }}>
              {isUserActive(statusConfirmUser)
                ? `"${statusConfirmUser.name}" will be set to Inactive and will NOT be allowed to log in or use the application. All historical invoices, purchases, and records created by this user will remain preserved.`
                : `"${statusConfirmUser.name}" will be set to Active and allowed to log in and use BizManager with their configured permissions.`}
            </p>
            <div className="actions" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn outline" onClick={() => setStatusConfirmUser(null)}>
                Cancel
              </button>
              <button
                type="button"
                className={`btn ${isUserActive(statusConfirmUser) ? "danger" : "success"}`}
                onClick={confirmStatusToggle}
              >
                {isUserActive(statusConfirmUser) ? "Confirm Deactivate" : "Confirm Activate"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete User Confirmation Modal */}
      <Modal
        open={Boolean(deleteConfirmUser)}
        onClose={() => setDeleteConfirmUser(null)}
        title={`Delete ${deleteConfirmUser?.name}?`}
        subtitle="Consider deactivating instead if you want to retain user entry."
      >
        {deleteConfirmUser && (
          <div>
            <p className="muted" style={{ fontSize: 12, lineHeight: 1.6, marginBottom: 16 }}>
              Are you sure you want to remove "{deleteConfirmUser.name}"? Historical invoices and activity logs remain intact, or you can deactivate the user to simply block login access.
            </p>
            <div className="actions" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn outline" onClick={() => setDeleteConfirmUser(null)}>
                Cancel
              </button>
              <button type="button" className="btn danger" onClick={confirmDeleteUser}>
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
