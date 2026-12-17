import { describe, expect, it } from "vitest";
import { findState, NIGERIAN_STATES, parseOnboarded } from "../states";

describe("the states of Nigeria", () => {
  it("lists the 36 states and the Federal Capital Territory, each with its own address label", () => {
    expect(NIGERIAN_STATES).toHaveLength(37);
    const slugs = NIGERIAN_STATES.map((s) => s.slug);
    expect(new Set(slugs).size).toBe(37);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    // Words an address already uses must never be a state.
    for (const reserved of ["www", "staging", "api", "admin", "app", "mail"]) {
      expect(slugs).not.toContain(reserved);
    }
  });

  it("finds a state by its slug or its name, in any case", () => {
    expect(findState("lagos")?.name).toBe("Lagos");
    expect(findState(" LAGOS ")?.slug).toBe("lagos");
    expect(findState("Akwa Ibom")?.slug).toBe("akwa-ibom");
    expect(findState("akwa-ibom")?.name).toBe("Akwa Ibom");
    expect(findState("Federal Capital Territory")?.slug).toBe("fct");
    expect(findState("fct")?.name).toBe("Federal Capital Territory");
  });

  it("does not find what is not a state", () => {
    for (const not of [
      "",
      "  ",
      "staging",
      "www",
      "lagoss",
      "texas",
      null,
      undefined,
    ]) {
      expect(findState(not)).toBeNull();
    }
  });
});

describe("the states taken on", () => {
  it("reads a comma separated list", () => {
    const { states, invalid } = parseOnboarded("lagos, Ogun ,akwa ibom");
    expect(states.map((s) => s.slug)).toEqual(["lagos", "ogun", "akwa-ibom"]);
    expect(invalid).toEqual([]);
  });

  it("leaves out what is not a state and says so, so a typo opens no address", () => {
    const { states, invalid } = parseOnboarded("lagos,staging,narnia,,");
    expect(states.map((s) => s.slug)).toEqual(["lagos"]);
    expect(invalid).toEqual(["staging", "narnia"]);
  });

  it("counts a repeated state once, and nothing at all as nothing", () => {
    expect(parseOnboarded("lagos,Lagos,LAGOS").states).toHaveLength(1);
    expect(parseOnboarded("")).toEqual({ states: [], invalid: [] });
    expect(parseOnboarded(undefined)).toEqual({ states: [], invalid: [] });
  });
});
