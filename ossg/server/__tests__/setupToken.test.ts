import { afterEach, describe, expect, it, vi } from "vitest";
import { MIN_SETUP_TOKEN_LENGTH } from "@/ossg/domain/setup";
import { configuredSetupToken, isSetupToken } from "@/ossg/server/setupToken";

afterEach(() => vi.unstubAllEnvs());

describe("configuredSetupToken", () => {
  it("is null when the setting is missing or empty", () => {
    vi.stubEnv("SETUP_TOKEN", "");
    expect(configuredSetupToken()).toBeNull();
    vi.stubEnv("SETUP_TOKEN", "   ");
    expect(configuredSetupToken()).toBeNull();
  });

  it("is null when the token is too short to trust", () => {
    vi.stubEnv("SETUP_TOKEN", "x".repeat(MIN_SETUP_TOKEN_LENGTH - 1));
    expect(configuredSetupToken()).toBeNull();
  });

  it("returns a long enough token, without stray spaces", () => {
    const token = "x".repeat(MIN_SETUP_TOKEN_LENGTH);
    vi.stubEnv("SETUP_TOKEN", `${token}\n`);
    expect(configuredSetupToken()).toBe(token);
  });
});

describe("isSetupToken", () => {
  const token = "a1b2c3d4".repeat(8);

  it("accepts the token and nothing else", () => {
    expect(isSetupToken(token, token)).toBe(true);
    expect(isSetupToken(`${token}x`, token)).toBe(false);
    expect(isSetupToken(token.slice(1), token)).toBe(false);
    expect(isSetupToken("", token)).toBe(false);
    expect(isSetupToken(token.toUpperCase(), token)).toBe(false);
  });
});
