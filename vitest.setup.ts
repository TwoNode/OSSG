import { vi } from "vitest";

// Surfboard is another product reached over HTTP (ossg/host/surfboardClient.ts).
// A test that does not care about it gets a Surfboard that has nothing in it;
// the ones that do mock these modules themselves.
vi.mock("@/ossg/host/plans", () => ({
  isPlanNumberTaken: async () => false,
}));
