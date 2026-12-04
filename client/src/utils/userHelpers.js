import { fullPermissions, standardUserPermissions } from "../config/businessTemplates.js";

export function isAdminRole(userOrRole) {
  const role = typeof userOrRole === "string" ? userOrRole : userOrRole?.role;
  return role === "Admin / Manager" || role === "Admin";
}

export function isPrimaryAdminUser(user) {
  if (!user) return false;
  return user.client_id === "user-1" || String(user.id) === "1";
}

export function isUserActive(user) {
  if (!user) return false;
  if (user.is_active === false) return false;
  return String(user.status || "Active").toLowerCase() !== "inactive";
}

export function canManageUsers(user) {
  if (!isUserActive(user)) return false;
  return isAdminRole(user) || Boolean(user?.permissions?.users);
}

export function normalizeUserRecord(raw = {}) {
  const isPrimary = isPrimaryAdminUser(raw);
  const active = isPrimary ? true : isUserActive(raw);
  const status = active ? "Active" : "Inactive";
  const adminRole = isAdminRole(raw);
  const perms =
    raw.permissions && typeof raw.permissions === "object"
      ? raw.permissions
      : adminRole
        ? fullPermissions()
        : standardUserPermissions();

  return {
    ...raw,
    client_id: raw.client_id || String(raw.id || ""),
    name: String(raw.name || "").trim(),
    email: String(raw.email || "").trim(),
    role: raw.role || "User 1",
    status,
    is_active: active,
    pin: String(raw.pin || "").trim(),
    permissions: perms,
    updatedAt: raw.updatedAt || raw.updated_at || ""
  };
}

export function parseUserTimestamp(value) {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Merge cloud users from Neon PostgreSQL into local IndexedDB users without
 * overwriting newer local offline edits with older cloud snapshots.
 */
export function mergeSyncedUsers(localUsers = [], cloudUsers = []) {
  if (!Array.isArray(cloudUsers) || cloudUsers.length === 0) {
    return { merged: localUsers, changed: false };
  }

  const next = localUsers.map((u) => ({ ...u }));
  let changed = false;

  for (const rawCloud of cloudUsers) {
    const cloudClientId = String(rawCloud.client_id || rawCloud.id || "").trim();
    if (!cloudClientId) continue;

    const cloudNormalized = normalizeUserRecord({
      ...rawCloud,
      client_id: cloudClientId
    });
    const cloudTime = parseUserTimestamp(rawCloud.updated_at || rawCloud.updatedAt);

    const localIdx = next.findIndex(
      (lu) =>
        (lu.client_id && String(lu.client_id) === cloudClientId) ||
        String(lu.id) === cloudClientId
    );

    if (localIdx === -1) {
      next.push({
        ...cloudNormalized,
        id: cloudClientId,
        client_id: cloudClientId
      });
      changed = true;
      continue;
    }

    const localUser = next[localIdx];
    const localTime = parseUserTimestamp(localUser.updatedAt || localUser.updated_at);

    // Only apply cloud record when cloud is strictly newer, or when local has no user-edit timestamp
    const shouldApplyCloud =
      cloudTime > localTime || (localTime === 0 && cloudTime > 0);

    if (!shouldApplyCloud) continue;

    const mergedUser = {
      ...localUser,
      id: localUser.id, // Preserve IndexedDB keyPath id
      client_id: localUser.client_id || cloudClientId,
      name: cloudNormalized.name || localUser.name,
      email: cloudNormalized.email,
      role: cloudNormalized.role,
      status: cloudNormalized.status,
      is_active: cloudNormalized.is_active,
      pin: cloudNormalized.pin || "",
      permissions: cloudNormalized.permissions,
      updatedAt: cloudNormalized.updatedAt
    };

    const same =
      localUser.name === mergedUser.name &&
      (localUser.email || "") === mergedUser.email &&
      localUser.role === mergedUser.role &&
      (localUser.status || "Active") === mergedUser.status &&
      Boolean(localUser.is_active !== false) === mergedUser.is_active &&
      (localUser.pin || "") === mergedUser.pin &&
      (localUser.updatedAt || "") === (mergedUser.updatedAt || "") &&
      JSON.stringify(localUser.permissions || {}) === JSON.stringify(mergedUser.permissions || {});

    if (!same) {
      next[localIdx] = mergedUser;
      changed = true;
    }
  }

  return { merged: next, changed };
}
