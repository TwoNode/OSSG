import { describe, expect, it } from "vitest";
import { sign } from "@/ossg/host/surfboardClient";

/**
 * The same two vectors are in Surfboard's tests (surfboard/clearanceLink/__tests__/signing.test.ts
 * in the TwoNode repository), so the two sides cannot drift apart without a test failing.
 */
describe("signing vectors shared with Surfboard", () => {
  it("OSSG → Surfboard is timestamp.METHOD.path.body", () => {
    expect(
      sign(
        "vector-secret",
        "1700000000000",
        "POST",
        "/api/v1/partner/ossg/holds",
        '{"a":1}'
      )
    ).toBe("cd3861fbaa3967fb0c9049a9fc233c93803e835e8523ea8012d9a718682eb109");
  });

  it("Surfboard → OSSG is timestamp.METHOD.path|surveyorId.body", () => {
    expect(
      sign(
        "vector-secret",
        "1700000000000",
        "POST",
        "/api/v1/partner/surfboard/clearance/link|user-1",
        '{"planId":"p1"}'
      )
    ).toBe("13624421b654d571e7f98be9b5e026abb3aa4b129b0fb3b47a424ece1730d7a1");
  });
});
