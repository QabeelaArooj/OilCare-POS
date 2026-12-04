import { useState } from "react";
import {
  fullPermissions,
  PERMISSION_KEYS,
  standardUserPermissions,
  USER_ROLES
} from "../config/businessTemplates";
import { dateOf, money, number } from "../utils/finance";
import {
  canManageUsers,
  isAdminRole,
  isPrimaryAdminUser,
  isUserActive
} from "../utils/userHelpers";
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
  const isAdmin = canManageUsers(activeUser);
  const isActorAdminRole = isAdminRole(activeUser);

  // Add / Edit User Modal state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    role: "User 1",
    status: "Active",
    pin: "",
    permissions: standardUserPermissions()
  });
  const [userFormError, setUserFormError] = useState("");

  // Quick Permissions Modal state
  const [permModalUser, setPermModalUser] = useState(null);
  const [permDraft, setPermDraft] = useState({});

  // Confirmation Modals
  const [statusConfirmUser, setStatusConfirmUser] = useState(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState(null);

  const pendingInvoices = invoices.filter(
    (i) => i.status === "Pending Approval" || i.status === "Rejected"
  );

  const activeUsersList = users.filter((u) => isUserActive(u));
  const inactiveCount = users.length - activeUsersList.length;

  const canModifyTargetStatus = (targetUser) => {
    if (!isAdmin || !targetUser) return false;
    if (isPrimaryAdminUser(targetUser)) return false;
    if (String(targetUser.id) === String(activeUser?.id)) return false;
    return true;
  };

  const canDeleteTarget = (targetUser) => {
    if (!isAdmin || !targetUser) return false;
    if (isPrimaryAdminUser(targetUser)) return false;
    if (String(targetUser.id) === String(activeUser?.id)) return false;
    return true;
  };

  const openAddUserModal = () => {
    if (!isAdmin) return flash("Only Admin / Manager can add users.");
    setEditingUser(null);
    setUserForm({
      name: "",
      email: "",
      role: "User 1",
      status: "Active",
      pin: "",
      permissions: standardUserPermissions()
    });
    setUserFormError("");
    setUserModalOpen(true);
  };

  const openEditUserModal = (u) => {
    if (!isAdmin) return flash("Only Admin / Manager can edit users.");
    const roleAdmin = isAdminRole(u);
    setEditingUser(u);
    setUserForm({
      name: u.name || "",
      email: u.email || "",
      role: u.role || "User 1",
      status: isPrimaryAdminUser(u) ? "Active" : isUserActive(u) ? "Active" : "Inactive",
      pin: u.pin || "",
      permissions: {
        ...(roleAdmin ? fullPermissions() : standardUserPermissions()),
        ...(u.permissions || {})
      }
    });
    setUserFormError("");
    setUserModalOpen(true);
  };

  const handleRoleChangeInModal = (nextRole) => {
    const nextIsAdmin = isAdminRole(nextRole);
    if (!editingUser) {
      setUserForm((prev) => ({
        ...prev,
        role: nextRole,
        permissions: nextIsAdmin ? fullPermissions() : standardUserPermissions()
      }));
    } else {
      setUserForm((prev) => ({
        ...prev,
        role: nextRole
      }));
    }
  };

  const handleSaveUser = (e) => {
    e.preventDefault();
    if (!isAdmin) return flash("Unauthorized action.");

    const name = String(userForm.name || "").trim();
    const email = String(userForm.email || "").trim();
    const pin = String(userForm.pin || "").trim();

    if (!name) {
      setUserFormError("Full Name is required.");
      return;
    }

    if (email && !EMAIL_RE.test(email)) {
      setUserFormError("Please enter a valid email address.");
      return;
    }

    if (pin && !/^\d{4}$/.test(pin)) {
      setUserFormError("Access PIN must be exactly 4 digits (or leave blank).");
      return;
    }

    const excludeId = editingUser ? String(editingUser.id) : null;
    const duplicateName = users.some(
      (u) =>
        String(u.id) !== excludeId &&
        String(u.name || "").trim().toLowerCase() === name.toLowerCase()
    );
    if (duplicateName) {
      setUserFormError(`A user named "${name}" already exists.`);
      return;
    }

    if (email) {
      const duplicateEmail = users.some(
        (u) =>
          String(u.id) !== excludeId &&
          String(u.email || "").trim().toLowerCase() === email.toLowerCase()
      );
      if (duplicateEmail) {
        setUserFormError(`Email "${email}" is already assigned to another user.`);
        return;
      }
    }

    const nowIso = new Date().toISOString();

    if (editingUser) {
      const editingSelf = String(editingUser.id) === String(activeUser?.id);
      const editingPrimary = isPrimaryAdminUser(editingUser);

      // Protect primary Admin and prevent non-Admin users from escalating/changing their own role/permissions
      const lockedRoleAndPerms = editingSelf && !isActorAdminRole;
      const finalRole = editingPrimary
        ? editingUser.role
        : lockedRoleAndPerms
          ? editingUser.role
          : userForm.role;

      const finalStatus =
        editingPrimary || editingSelf
          ? "Active"
          : userForm.status === "Inactive"
            ? "Inactive"
            : "Active";

      const finalPerms = lockedRoleAndPerms
        ? editingUser.permissions
        : editingPrimary
          ? { ...userForm.permissions, dashboard: true, users: true, settings: true }
          : userForm.permissions;

      setUsers((old) =>
        old.map((u) =>
          String(u.id) === String(editingUser.id)
            ? {
                ...u,
                id: editingUser.id,
                client_id: editingUser.client_id || String(editingUser.id),
                name,
                email,
                role: finalRole,
                status: finalStatus,
                is_active: finalStatus === "Active",
                pin,
                permissions: finalPerms,
                updatedAt: nowIso
              }
            : u
        )
      );

      setUserModalOpen(false);
      setEditingUser(null);
      flash(`User "${name}" updated.`);
      return;
    }

    const id = makeId("user");
    const status = userForm.status === "Inactive" ? "Inactive" : "Active";
    const newUser = {
      id,
      client_id: id,
      name,
      email,
      role: userForm.role,
      status,
      is_active: status === "Active",
      pin,
      permissions: userForm.permissions,
      createdAt: nowIso,
      updatedAt: nowIso
    };

    setUsers((old) => [...old, newUser]);
    setUserModalOpen(false);
    flash(`User "${name}" (${userForm.role}) created.`);
  };

  const requestStatusToggle = (u) => {
    if (!isAdmin) return flash("Only authorized Admin users can change user status.");
    if (isPrimaryAdminUser(u)) {
      return flash("Primary Admin account cannot be deactivated.");
    }
    if (String(u.id) === String(activeUser?.id)) {
      return flash("You cannot deactivate your own currently active account.");
    }
    setStatusConfirmUser(u);
  };

  const confirmStatusToggle = () => {
    if (!statusConfirmUser || !canModifyTargetStatus(statusConfirmUser)) {
      setStatusConfirmUser(null);
      return;
    }
    const nextStatus = isUserActive(statusConfirmUser) ? "Inactive" : "Active";
    const nowIso = new Date().toISOString();

    setUsers((old) =>
      old.map((u) =>
        String(u.id) === String(statusConfirmUser.id)
          ? {
              ...u,
              status: nextStatus,
              is_active: nextStatus === "Active",
              updatedAt: nowIso
            }
          : u
      )
    );

    flash(`${statusConfirmUser.name} is now ${nextStatus}.`);
    setStatusConfirmUser(null);
  };

  const confirmDeleteUser = () => {
    if (!deleteConfirmUser || !canDeleteTarget(deleteConfirmUser)) {
      setDeleteConfirmUser(null);
      return;
    }
    setUsers((old) => old.filter((x) => String(x.id) !== String(deleteConfirmUser.id)));
    flash(`User "${deleteConfirmUser.name}" removed.`);
    setDeleteConfirmUser(null);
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
      old.map((u) =>
        String(u.id) === String(permModalUser.id)
          ? { ...u, permissions: nextPerms, updatedAt: nowIso }
          : u
      )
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
          icon="♙"
          tone="blue"
          foot={`Role: ${activeUser?.role}`}
        />
        <Stat
          label="Pending Approvals"
          value={invoices.filter((i) => i.status === "Pending Approval").length}
          icon="◷"
          tone="orange"
          foot="Invoices awaiting Admin approval"
        />
        <Stat
          label="Unread Notifications"
          value={notifications.filter((n) => !n.isRead).length}
          icon="🔔"
          tone="purple"
          foot="Multi-user activity alerts"
        />
      </div>

      {/* Quick User Switcher for Multi-User Terminal */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Switch Active User Session</h3>
            <p>
              Switch between Active users to operate with role-based permissions
              {inactiveCount > 0 ? ` (${inactiveCount} inactive user${inactiveCount > 1 ? "s" : ""} restricted)` : ""}
            </p>
          </div>
        </div>
        <div className="user-switch-row">
          {activeUsersList.map((u) => (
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

      {/* Registered Users */}
      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>Registered Users ({users.length})</h3>
            <p>Manage user accounts, permissions, and Active / Inactive access status</p>
          </div>
          {isAdmin && (
            <button type="button" className="btn primary" onClick={openAddUserModal}>
              + Add User
            </button>
          )}
        </div>
        <CommonTable
          headers={["Name", "Email", "Role", "Status", "Actions"]}
          rows={users}
          renderRow={(u) => {
            const active = isUserActive(u);
            const displayStatus = active ? "Active" : "Inactive";
            const toggleAllowed = canModifyTargetStatus(u);
            const deleteAllowed = canDeleteTarget(u);
            const selfLocked = String(u.id) === String(activeUser?.id) && !isActorAdminRole;

            return (
              <tr key={u.id}>
                <td className="strong">
                  {u.name}
                  {isPrimaryAdminUser(u) && <span className="pill" style={{ marginLeft: 8 }}>Primary</span>}
                </td>
                <td>{u.email || "-"}</td>
                <td>{u.role}</td>
                <td>
                  {toggleAllowed ? (
                    <button
                      type="button"
                      className="status-toggle-btn"
                      onClick={() => requestStatusToggle(u)}
                      title={`Click to mark ${active ? "Inactive" : "Active"}`}
                    >
                      <Status value={displayStatus} />
                    </button>
                  ) : (
                    <Status value={displayStatus} />
                  )}
                </td>
                <td className="actions">
                  {isAdmin && (
                    <>
                      <button
                        type="button"
                        className="btn light small"
                        onClick={() => openEditUserModal(u)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn outline small"
                        disabled={selfLocked}
                        onClick={() => openPermEditor(u)}
                      >
                        Permissions
                      </button>
                      {toggleAllowed && (
                        <button
                          type="button"
                          className={`btn small ${active ? "danger" : "success"}`}
                          onClick={() => requestStatusToggle(u)}
                        >
                          {active ? "Deactivate" : "Activate"}
                        </button>
                      )}
                      {deleteAllowed && (
                        <button
                          type="button"
                          className="btn danger small"
                          onClick={() => setDeleteConfirmUser(u)}
                        >
                          Delete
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

      {/* Add / Edit User Modal */}
      <Modal
        open={userModalOpen}
        onClose={() => {
          setUserModalOpen(false);
          setEditingUser(null);
        }}
        wide
        title={editingUser ? `Edit User — ${editingUser.name}` : "Add New User"}
        subtitle={
          editingUser
            ? "Update user details, role, status, and module permissions."
            : "Create a new user account with custom role, status, and permissions."
        }
      >
        <form onSubmit={handleSaveUser}>
          {userFormError && (
            <div className="notice warn-notice" style={{ marginBottom: 12 }}>
              {userFormError}
            </div>
          )}

          <div className="form-grid">
            <Field
              label="Full Name *"
              value={userForm.name}
              onChange={(v) => setUserForm({ ...userForm, name: v })}
              placeholder="e.g. Ali Hassan"
            />
            <Field
              label="Email (Optional)"
              type="email"
              value={userForm.email}
              onChange={(v) => setUserForm({ ...userForm, email: v })}
              placeholder="name@company.com"
            />
            <SelectField
              label="Role *"
              value={userForm.role}
              allowEmpty={false}
              disabled={editingPrimary || editingSelfRestricted}
              onChange={handleRoleChangeInModal}
              options={USER_ROLES}
            />
            <SelectField
              label="Status *"
              value={userForm.status}
              allowEmpty={false}
              disabled={editingPrimary || editingSelf}
              onChange={(v) => setUserForm({ ...userForm, status: v })}
              options={["Active", "Inactive"]}
            />
            <Field
              label="4-Digit Access PIN (Optional)"
              type="password"
              value={userForm.pin}
              onChange={(v) => setUserForm({ ...userForm, pin: v.replace(/\D/g, "").slice(0, 4) })}
              placeholder="Leave blank to use main PIN"
            />
          </div>

          {(editingPrimary || editingSelf) && (
            <p className="muted" style={{ marginBottom: 10 }}>
              {editingPrimary
                ? "Primary Admin account cannot be deactivated or stripped of Admin access."
                : "You cannot deactivate your own active session account."}
            </p>
          )}

          <div className="panel-head" style={{ marginTop: 8, marginBottom: 8 }}>
            <div>
              <h3>Module & Action Permissions</h3>
              <p>Configure what this user can view or perform</p>
            </div>
            {!editingSelfRestricted && (
              <div className="actions">
                <button
                  type="button"
                  className="btn light small"
                  onClick={() => setUserForm((p) => ({ ...p, permissions: fullPermissions() }))}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className="btn outline small"
                  onClick={() => setUserForm((p) => ({ ...p, permissions: standardUserPermissions() }))}
                >
                  Standard Preset
                </button>
              </div>
            )}
          </div>

          <div className="perm-list">
            {PERMISSION_KEYS.map((p) => {
              const lockedPerm =
                editingSelfRestricted ||
                (editingPrimary && (p.key === "users" || p.key === "settings" || p.key === "dashboard"));
              return (
                <label key={p.key} className="perm-check-row">
                  <input
                    type="checkbox"
                    disabled={lockedPerm}
                    checked={Boolean(userForm.permissions?.[p.key])}
                    onChange={(e) =>
                      setUserForm((prev) => ({
                        ...prev,
                        permissions: {
                          ...prev.permissions,
                          [p.key]: e.target.checked
                        }
                      }))
                    }
                  />
                  <span>{p.label}</span>
                </label>
              );
            })}
          </div>

          <div className="actions" style={{ justifyContent: "flex-end", marginTop: 12 }}>
            <button
              type="button"
              className="btn outline"
              onClick={() => {
                setUserModalOpen(false);
                setEditingUser(null);
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn primary">
              {editingUser ? "Save User Changes" : "Create User"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Permissions Modal */}
      <Modal
        open={Boolean(permModalUser)}
        onClose={() => setPermModalUser(null)}
        title={`Permissions — ${permModalUser?.name || ""}`}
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
