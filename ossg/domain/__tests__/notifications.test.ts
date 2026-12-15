import { describe, expect, it } from "vitest";
import {
  accessMessages,
  areaMessages,
  type OfficerAccess,
} from "../notifications";

const officer: OfficerAccess = {
  isSuperAdmin: false,
  directRoute: false,
  roles: ["CLEARANCE_OFFICER"],
};

const titles = (messages: { title: string }[]) => messages.map((m) => m.title);

describe("access messages", () => {
  it("says nothing when nothing changed", () => {
    expect(accessMessages(officer, { ...officer }, "Ada")).toEqual([]);
  });

  it("reports roles given and removed separately", () => {
    const messages = accessMessages(
      officer,
      { ...officer, roles: ["ZONAL_OFFICER", "SURVEYOR_GENERAL"] },
      "Ada"
    );
    expect(titles(messages)).toEqual(["New roles", "Role removed"]);
    expect(messages[0].body).toMatch(/^Ada gave you: /);
  });

  it("reports Super Admin and the direct route", () => {
    expect(
      titles(
        accessMessages(
          officer,
          { ...officer, isSuperAdmin: true, directRoute: true },
          "Ada"
        )
      )
    ).toEqual(["You are now a Super Admin", "Direct route allowed"]);
  });
});

describe("area messages", () => {
  const area = (id: string, name = id) => ({ id, name });

  it("compares areas by id, so two wards of one name stay apart", () => {
    const messages = areaMessages(
      "ZONAL_OFFICER",
      [area("1", "Ward A")],
      [area("2", "Ward A")],
      "Ada"
    );
    expect(titles(messages)).toEqual(["New area", "Area removed"]);
  });

  it("shortens a long list", () => {
    const many = Array.from({ length: 13 }, (_, i) => area(`a${i}`));
    const [message] = areaMessages("ZONAL_OFFICER", [], many, "Ada");
    expect(message.body).toContain("a9 and 3 more");
    expect(message.body).not.toContain("a10");
  });
});
