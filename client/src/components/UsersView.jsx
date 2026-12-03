import { useState } from "react";
import {
  fullPermissions,
  PERMISSION_KEYS,
  standardUserPermissions,
  USER_ROLES
} from "../config/businessTemplates";
import { dateOf, money, number } from "../utils/finance";
import { CommonTable, Field, Modal, SelectField, Stat, Status } from "./UI";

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
    activeUser?.permissions?.users;

  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "User 1",
    status: "Active",
    pin: ""
  });
  const [permModalUser, setPermModalUser] = useState(null);
  const [permDraft, setPermDraft] = useState({});

  const pendingInvoices = invoices.filter(
    (i) => i.status === "Pending Approval" || i.status === "Rejected"
  );

  const addUser = () => {
    const name = form.name.trim();
    if (!name) return flash("User name is required.");

    const id = makeId("user");
    const isRoleAdmin = form.role === "Admin / Manager";
    const newUser = {
      id,
      client_id: id,
      name,
      email: form.email.trim(),
      role: form.role,
      status: form.status || "Active",
      pin: form.pin.trim(),
      permissions: isRoleAdmin ? fullPermissions() : standardUserPermissions()
    };

    setUsers((old) => [...old, newUser]);
    setForm({ name: "", email: "", role: "User 1", status: "Active", pin: "" });
    flash(`User ${name} (${form.role}) created.`);
  };

  const openPermEditor = (u) => {
    setPermModalUser(u);
    setPermDraft(
      u.permissions ||
        (u.role === "Admin / Manager" || u.role === "Admin"
          ? fullPermissions()
          : standardUserPermissions())
    );
  };

  const savePermissions = () => {
    if (!permModalUser) return;
    setUsers((old) =>
      old.map((u) => (u.id === permModalUser.id ? { ...u, permissions: permDraft } : u))
    );
    setPermModalUser(null);
    flash(`Permissions updated for ${permModalUser.name}.`);
  };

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
            <p>Switch between Admin / Manager and User 1 – User 4 to test or operate with role-based permissions</p>
          </div>
        </div>
        <div className="user-switch-row">
          {users
            .filter((u) => u.status === "Active")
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

      {/* Manage Users */}
      {isAdmin && (
        <div className="form-panel">
          <h3>Add User (Admin / Manager, User 1 – User 4)</h3>
          <div className="form-grid">
            <Field label="User Name *" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <Field label="Email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
            <SelectField
              label="Role"
              value={form.role}
              allowEmpty={false}
              onChange={(v) => setForm({ ...form, role: v })}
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
          <button type="button" className="btn primary" onClick={addUser}>
            Add User
          </button>
        </div>
      )}

      <section className="panel">
        <div className="panel-head">
          <h3>Registered Users ({users.length})</h3>
        </div>
        <CommonTable
          headers={["Name", "Email", "Role", "Status", "Actions"]}
          rows={users}
          renderRow={(u) => (
            <tr key={u.id}>
              <td className="strong">{u.name}</td>
              <td>{u.email || "-"}</td>
              <td>{u.role}</td>
              <td><Status value={u.status} /></td>
              <td className="actions">
                {isAdmin && (
                  <>
                    <button type="button" className="btn light small" onClick={() => openPermEditor(u)}>
                      Permissions
                    </button>
                    {String(u.id) !== String(activeUser?.id) && (
                      <button
                        type="button"
                        className="btn danger small"
                        onClick={() => {
                          setUsers((old) => old.filter((x) => x.id !== u.id));
                          flash("User removed.");
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </>
                )}
              </td>
            </tr>
          )}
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

      <Modal
        open={Boolean(permModalUser)}
        onClose={() => setPermModalUser(null)}
        title={`Permissions — ${permModalUser?.name || ""}`}
        subtitle={`Configure module and action permissions for ${permModalUser?.role || ""}`}
      >
        <div className="perm-list">
          {PERMISSION_KEYS.map((p) => (
            <label key={p.key} className="perm-check-row">
              <input
                type="checkbox"
                checked={Boolean(permDraft[p.key])}
                onChange={(e) => setPermDraft({ ...permDraft, [p.key]: e.target.checked })}
              />
              <span>{p.label}</span>
            </label>
          ))}
        </div>
        <button type="button" className="btn primary full" onClick={savePermissions}>
          Save Permissions
        </button>
      </Modal>
    </>
  );
}
