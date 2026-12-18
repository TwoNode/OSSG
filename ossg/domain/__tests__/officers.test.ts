import { describe, expect, it } from "vitest";
import { filterOfficers, officerStatus, SUPER_ADMIN_FILTER } from "../officers";
import type { OssgRoleName } from "../roles";

const officer = (
  name: string,
  extra: Partial<{
    roles: OssgRoleName[];
    isSuperAdmin: boolean;
    isActive: boolean;
    hasPassword: boolean;
  }> = {}
) => ({
  firstName: name,
  lastName: "Tester",
  email: `${name.toLowerCase()}@example.test`,
  roles: [] as OssgRoleName[],
  isSuperAdmin: false,
  isActive: true,
  hasPassword: true,
  ...extra,
});

const ngozi = officer("Ngozi", { roles: ["ZONAL_OFFICER"] });
const tunde = officer("Tunde", { roles: ["EXAMINATION_OFFICER"] });
const halima = officer("Halima", { isActive: false });
const yemi = officer("Yemi", { isSuperAdmin: true, hasPassword: false });
const all = [ngozi, tunde, halima, yemi];

describe("an officer's status", () => {
  it("is off, invited or active", () => {
    expect(officerStatus(halima)).toBe("off");
    expect(officerStatus(yemi)).toBe("invited");
    expect(officerStatus(ngozi)).toBe("active");
  });

  it("is off even for someone who was never signed in", () => {
    expect(officerStatus({ isActive: false, hasPassword: false })).toBe("off");
  });
});

describe("filtering the officers", () => {
  it("does not narrow when nothing is chosen", () => {
    expect(filterOfficers(all, {})).toHaveLength(4);
  });

  it("searches the name and the email, in any letter case", () => {
    expect(filterOfficers(all, { q: "  TUNDE " })).toEqual([tunde]);
    expect(filterOfficers(all, { q: "ngozi@example" })).toEqual([ngozi]);
    expect(filterOfficers(all, { q: "tester" })).toHaveLength(4);
    expect(filterOfficers(all, { q: "nobody" })).toEqual([]);
  });

  it("filters by role, and by Super Admin", () => {
    expect(filterOfficers(all, { role: "ZONAL_OFFICER" })).toEqual([ngozi]);
    expect(filterOfficers(all, { role: SUPER_ADMIN_FILTER })).toEqual([yemi]);
  });

  it("filters by status", () => {
    expect(filterOfficers(all, { status: "off" })).toEqual([halima]);
    expect(filterOfficers(all, { status: "invited" })).toEqual([yemi]);
    expect(filterOfficers(all, { status: "active" })).toEqual([ngozi, tunde]);
  });

  it("combines the choices", () => {
    expect(
      filterOfficers(all, {
        q: "t",
        role: "EXAMINATION_OFFICER",
        status: "active",
      })
    ).toEqual([tunde]);
    expect(
      filterOfficers(all, { role: "ZONAL_OFFICER", status: "off" })
    ).toEqual([]);
  });
});
