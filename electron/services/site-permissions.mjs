export const SITE_PERMISSION_TYPES = Object.freeze(["media", "geolocation", "notifications"]);

export function normalizePermissionOrigin(value) {
  try {
    const parsed = new URL(String(value ?? ""));
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname.toLowerCase());
    if (parsed.username || parsed.password) throw new Error();
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && loopback)) throw new Error();
    return parsed.origin;
  } catch {
    throw new Error("Invalid permission origin.");
  }
}

export function listPermissionGrants(grants) {
  if (!(grants instanceof Map)) return [];
  return [...grants.entries()].flatMap(([origin, permissions]) =>
    [...permissions].map((permission) => ({ origin, permission })),
  ).sort((a, b) => a.origin.localeCompare(b.origin) || a.permission.localeCompare(b.permission));
}

export function revokePermissionGrant(grants, originValue, permissionValue) {
  const origin = normalizePermissionOrigin(originValue);
  const permission = String(permissionValue ?? "");
  if (!SITE_PERMISSION_TYPES.includes(permission)) throw new Error("Unsupported site permission.");
  const current = grants?.get(origin);
  if (!current?.delete(permission)) return false;
  if (current.size === 0) grants.delete(origin);
  return true;
}
