import { describe, expect, it } from "vitest";
import { handleApiError } from "@/ossg/host/http";
import { SurfboardUnavailableError } from "@/ossg/host/surfboardClient";

describe("when Surfboard does not answer", () => {
  it("tells the officer that, not 'Internal server error'", async () => {
    const response = handleApiError(new SurfboardUnavailableError());
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "SURFBOARD_UNAVAILABLE",
      error: "The surveyors' portal is not answering. Try again in a moment.",
    });
  });
});
