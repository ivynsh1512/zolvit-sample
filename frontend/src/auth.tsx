export { AuthProvider, useAuth } from "./firebase/AuthProvider";
export type { AuthState } from "./firebase/authTypes";

export const STAFF_ROLES = new Set(["admin", "super_admin", "staff", "manager", "support", "expert"]);

export function isStaffRole(role?: string | null): boolean {
  return Boolean(role && STAFF_ROLES.has(role));
}
