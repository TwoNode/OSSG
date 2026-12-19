/** The officer shapes the server sends and the screens read. */
import type { AreaLevel } from "./areas";
import type { OssgRoleName } from "./roles";

export type OfficerArea = {
  role: OssgRoleName;
  area: { id: string; name: string; level: AreaLevel };
};

export type OfficerView = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  isSuperAdmin: boolean;
  directRoute: boolean;
  isActive: boolean;
  /** Never the hash itself. */
  hasPassword: boolean;
  createdAt: Date | string;
  roles: OssgRoleName[];
  areas: OfficerArea[];
};

/** The signed-in officer, as /me returns them. */
export type Me = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSuperAdmin: boolean;
  directRoute: boolean;
  roles: OssgRoleName[];
  areas: OfficerArea[];
};

export type OfficerStatus = "active" | "invited" | "off";

export const OFFICER_STATUS_LABELS: Record<OfficerStatus, string> = {
  active: "Active",
  invited: "Invited",
  off: "Off",
};

/** Switched off, invited and not yet signed in, or working. */
export const officerStatus = (
  officer: Pick<OfficerView, "isActive" | "hasPassword">
): OfficerStatus =>
  !officer.isActive ? "off" : officer.hasPassword ? "active" : "invited";

/** The filter value for "is a Super Admin": the one choice that is not a role. */
export const SUPER_ADMIN_FILTER = "SUPER_ADMIN";

/**
 * The officers that match a search text (in the name or email, any letter case),
 * a role (or Super Admin) and a status. An empty choice does not narrow.
 */
export function filterOfficers<
  T extends Pick<
    OfficerView,
    | "firstName"
    | "lastName"
    | "email"
    | "roles"
    | "isSuperAdmin"
    | "isActive"
    | "hasPassword"
  >,
>(officers: T[], filter: { q?: string; role?: string; status?: string }): T[] {
  const term = (filter.q ?? "").trim().toLowerCase();
  return officers.filter(
    (o) =>
      (!term ||
        `${o.firstName} ${o.lastName} ${o.email}`
          .toLowerCase()
          .includes(term)) &&
      (!filter.role ||
        (filter.role === SUPER_ADMIN_FILTER
          ? o.isSuperAdmin
          : o.roles.some((r) => r === filter.role))) &&
      (!filter.status || officerStatus(o) === filter.status)
  );
}
