import { describe, expect, it } from "vitest";
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  setupSchema,
} from "@/ossg/domain/setup";

const valid = {
  token: "t".repeat(40),
  firstName: "Ada",
  lastName: "Okoye",
  email: "ada@example.com",
  password: "a long enough password",
};

describe("setupSchema", () => {
  it("accepts a complete form and tidies it", () => {
    const parsed = setupSchema.parse({
      ...valid,
      token: `  ${valid.token}  `,
      firstName: "  Ada ",
      email: "  Ada@Example.COM ",
    });
    expect(parsed.token).toBe(valid.token);
    expect(parsed.firstName).toBe("Ada");
    expect(parsed.email).toBe("ada@example.com");
  });

  it.each(["token", "firstName", "lastName", "email", "password"] as const)(
    "needs %s",
    (field) => {
      expect(setupSchema.safeParse({ ...valid, [field]: "" }).success).toBe(
        false
      );
      expect(setupSchema.safeParse({ ...valid, [field]: "   " }).success).toBe(
        false
      );
    }
  );

  it("refuses a name that is only spaces, and one that is too long", () => {
    expect(setupSchema.safeParse({ ...valid, lastName: "  " }).success).toBe(
      false
    );
    expect(
      setupSchema.safeParse({ ...valid, firstName: "a".repeat(81) }).success
    ).toBe(false);
  });

  it("refuses a bad email", () => {
    for (const email of ["ada", "ada@", "@example.com", "a b@example.com"]) {
      expect(setupSchema.safeParse({ ...valid, email }).success).toBe(false);
    }
  });

  it("holds the password to its length limits", () => {
    const password = (n: number) => "p".repeat(n);
    expect(
      setupSchema.safeParse({
        ...valid,
        password: password(MIN_PASSWORD_LENGTH - 1),
      }).success
    ).toBe(false);
    expect(
      setupSchema.safeParse({
        ...valid,
        password: password(MIN_PASSWORD_LENGTH),
      }).success
    ).toBe(true);
    expect(
      setupSchema.safeParse({
        ...valid,
        password: password(MAX_PASSWORD_LENGTH + 1),
      }).success
    ).toBe(false);
  });

  it("does not trim the password", () => {
    const password = `  ${"p".repeat(MIN_PASSWORD_LENGTH)}  `;
    expect(setupSchema.parse({ ...valid, password }).password).toBe(password);
  });
});
