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
