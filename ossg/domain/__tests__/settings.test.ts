import { describe, expect, it } from "vitest";
import { isOssgSettingKey, OSSG_SETTINGS } from "../settings";

const entries = Object.entries(OSSG_SETTINGS);

describe("settings", () => {
  it.each(entries)(
    "%s starts with a value its own rules accept",
    (_, entry) => {
      expect(entry.schema.safeParse(entry.initial).success).toBe(true);
    }
  );

  it("starts with the password at signing off, and takes only true or false", () => {
    const { schema, initial } = OSSG_SETTINGS["signing.requirePassword"];
    expect(initial).toBe(false);
    expect(schema.safeParse(true).success).toBe(true);
    expect(schema.safeParse("yes").success).toBe(false);
  });

  it("knows its keys, and nothing inherited from Object", () => {
    expect(isOssgSettingKey("clearance.fees")).toBe(true);
    expect(isOssgSettingKey("toString")).toBe(false);
  });

  it("wants exactly one running number in an enabled plan format", () => {
    const { schema, initial } = OSSG_SETTINGS["numbering.plan"];
    const none = {
      ...initial,
      regularization: {
        ...initial.regularization,
        segments: [{ type: "STATE" as const, enabled: true }],
      },
    };
    expect(schema.safeParse(none).success).toBe(false);
  });

  it("keeps the two pillar prefixes different", () => {
    const { schema } = OSSG_SETTINGS["numbering.pillar"];
    const same = { prefix: "PBSN", start: 1 };
    expect(
      schema.safeParse({ clearance: same, regularization: same }).success
    ).toBe(false);
  });

  it("takes only an https verification address ending in /", () => {
    const { schema } = OSSG_SETTINGS["verification.baseUrl"];
    expect(schema.safeParse("https://a.example/v/").success).toBe(true);
    expect(schema.safeParse("http://a.example/v/").success).toBe(false);
    expect(schema.safeParse("https://a.example/v").success).toBe(false);
  });
});
