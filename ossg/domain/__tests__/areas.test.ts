import { describe, expect, it } from "vitest";
import { areasFromRows } from "../areas";
import { OSSG_ROLES } from "../roles";
import { readFileSync } from "fs";
import path from "path";

const row = (lcdaname: string | null, wardname: string) => ({
  statename: "Lagos",
  lganame: "Ojo",
  lcdaname,
  wardname,
});

describe("areas from the boundary layer", () => {
  const areas = areasFromRows([
    row("Iba", "Ward A"),
    row("Iba", "Ward B"),
    row(null, "Ward C"),
    { statename: "Lagos", lganame: " ", lcdaname: null, wardname: "Lost" },
  ]);
  const byName = (name: string) => areas.find((a) => a.name === name)!;

  it("builds each parent once and skips rows without an LGA", () => {
    expect(areas.map((a) => a.name).sort()).toEqual(
      ["Iba", "Lagos", "Ojo", "Ward A", "Ward B", "Ward C"].sort()
    );
  });

  it("puts a ward under its LCDA, or under the LGA where there is none", () => {
    expect(byName("Ward A").parentKey).toBe(byName("Iba").key);
    expect(byName("Ward C").parentKey).toBe(byName("Ojo").key);
  });
});

describe("roles", () => {
  it("matches the database enum", () => {
    const schema = readFileSync(
      path.resolve(__dirname, "../../../prisma/schema/ossg.prisma"),
      "utf8"
    );
    const block = schema.match(/enum OssgRole \{([^}]+)\}/)![1];
    expect(block.trim().split(/\s+/)).toEqual([...OSSG_ROLES]);
  });
});
