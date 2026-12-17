/**
 * The pillar register and numbering against a real database. It EMPTIES Ossg
 * tables, so it runs only against a database on this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

/** Numbers to treat as held by a Surfboard plan. */
const surfboard = vi.hoisted(() => new Set<string>());
vi.mock("@/ossg/host/plans", () => ({
  isPlanNumberTaken: async (_db: unknown, number: string) =>
    surfboard.has(number),
}));

describe.skipIf(!url)("OSSG register and numbering", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let register: typeof import("@/ossg/server/services/registerService");
  let planNumbers: typeof import("@/ossg/server/services/planNumberService");
  let views: typeof import("@/ossg/server/services/registerViews");
  let settings: typeof import("@/ossg/server/services/settingsService");
  let stateId: string;
  let wardId: string;
  let bareWardId: string;

  const actor = {
    id: "officer-1",
    email: "officer@test.local",
    firstName: "Ada",
    lastName: "Officer",
    isSuperAdmin: true,
    directRoute: false,
    roles: [],
  };

  /** A square of 10 m with its first corner here. */
  const square = (easting: number, northing: number) => [
    { easting, northing },
    { easting: easting + 10, northing },
    { easting: easting + 10, northing: northing + 10 },
    { easting, northing: northing + 10 },
  ];
  type Corners = ReturnType<typeof square>;

  const number = (
    planRef: string,
    corners: Corners,
    series: "CLEARANCE" | "REGULARIZATION" = "CLEARANCE",
    picks?: Record<number, string>
  ) =>
    register.numberingTransaction((tx) =>
      register.numberCorners(tx, actor, {
        stateId,
        series,
        planRef,
        crs: "EPSG:26331",
        corners,
        picks,
      })
    );
  const labels = (result: { pillars: { label: string }[] }) =>
    result.pillars.map((p) => p.label);

  const plan = (planRef: string, areaId = wardId) =>
    register.numberingTransaction((tx) =>
      planNumbers.issuePlanNumber(tx, actor, {
        stateId,
        format: "clearancePlot",
        areaId,
        planRef,
        values: { "Block Number": "1", "Plot Number": planRef },
      })
    );

  const save = async (key: any, value: unknown) => {
    const current = await settings.getSetting(key);
    return settings.updateSetting(actor, key, value, current.version);
  };

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    register = await import("@/ossg/server/services/registerService");
    planNumbers = await import("@/ossg/server/services/planNumberService");
    views = await import("@/ossg/server/services/registerViews");
    settings = await import("@/ossg/server/services/settingsService");

    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgPillarUse", "OssgPillar", "OssgPlanNumber", "OssgNumberCounter", "OssgOfficer", "OssgAdminArea", "OssgSetting", "OssgAuditLog" CASCADE`
    );
    const area = async (
      level: "STATE" | "LGA" | "LCDA" | "WARD",
      name: string,
      abbreviation: string | null,
      parentId: string | null
    ) => {
      const id = crypto.randomUUID();
      await prisma.ossgAdminArea.create({
        data: {
          id,
          level,
          name,
          abbreviation,
          parentId,
          key: `${level}:${name}`,
          stateId: stateId ?? id,
        },
      });
      return id;
    };
    stateId = await area("STATE", "Lagos", "LA", null);
    const lga = await area("LGA", "Ikeja", "IKJ", stateId);
    const lcda = await area("LCDA", "Ojodu", "OJD", lga);
    wardId = await area("WARD", "Ward 1", null, lcda);
    bareWardId = await area("WARD", "Ward 2", null, lga);
  });

  it("gives a shared corner one number when two approvals run at once", async () => {
    const [a, b] = await Promise.all([
      number("a", square(500000, 700000)),
      // Starts on a's third corner, 10 cm out.
      number("b", square(500010.1, 700010)),
    ]);
    const shared = labels(a).filter((l) => labels(b).includes(l));
    expect(shared).toHaveLength(1);
    expect(await prisma.ossgPillar.count()).toBe(7);
  });

  it("numbers many plans at once with no repeat and no gap", async () => {
    // More than the database pool holds.
    await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        number(`many-${i}`, square(510000 + i * 100, 700000))
      )
    );
    const counters = (
      await prisma.ossgPillar.findMany({ orderBy: { counter: "asc" } })
    ).map((p) => p.counter);
    expect(counters).toEqual(Array.from({ length: 55 }, (_, i) => i + 1));
  });

  it("uses no number when the approval fails", async () => {
    await expect(
      register.numberingTransaction(async (tx) => {
        await register.numberCorners(tx, actor, {
          stateId,
          series: "CLEARANCE",
          planRef: "failed",
          crs: "EPSG:26331",
          corners: square(520000, 700000),
        });
        await planNumbers.issuePlanNumber(tx, actor, {
          stateId,
          format: "clearancePlot",
          areaId: wardId,
          planRef: "failed",
          values: { "Block Number": "1", "Plot Number": "1" },
        });
        throw new Error("the approval failed");
      })
    ).rejects.toThrow("the approval failed");

    expect(labels(await number("after", square(520000, 700000)))[0]).toBe(
      "PBSN0056"
    );
    expect((await plan("first"))?.number).toBe("LA/D/SN/OJD/1/1/FIRST");
  });

  it("only compares coordinates in the same system", async () => {
    const other = await register.numberingTransaction((tx) =>
      register.numberCorners(tx, actor, {
        stateId,
        series: "CLEARANCE",
        planRef: "zone32",
        crs: "EPSG:26332",
        corners: square(520000, 700000),
      })
    );
    expect(other.pillars.every((p) => p.isNew)).toBe(true);
  });

  it("keeps, adds and frees numbers when a returned shape changes", async () => {
    const first = await number("reg", square(530000, 700000), "REGULARIZATION");
    expect(labels(first)).toEqual([
      "PBRG0001",
      "PBRG0002",
      "PBRG0003",
      "PBRG0004",
    ]);

    const changed = square(530000, 700000);
    changed[3] = { easting: 529990, northing: 700010 };
    const second = await number("reg", changed, "REGULARIZATION");
    expect(labels(second)).toEqual([
      "PBRG0001",
      "PBRG0002",
      "PBRG0003",
      "PBRG0005",
    ]);
    expect(second.freed).toEqual(["PBRG0004"]);

    // The freed number goes to the next new Regularization corner, lowest first.
    const next = await number(
      "reg-2",
      square(540000, 700000),
      "REGULARIZATION"
    );
    expect(labels(next)).toEqual([
      "PBRG0004",
      "PBRG0006",
      "PBRG0007",
      "PBRG0008",
    ]);
  });

  it("never frees a number another plan stands on, or a Clearance number", async () => {
    // Shares PBRG0001 and PBRG0002 with "reg", and a corner of Clearance plan "a".
    await number(
      "clear-on-reg",
      [
        { easting: 530000, northing: 700000 },
        { easting: 530010, northing: 700000 },
        { easting: 530005, northing: 699990 },
      ],
      "CLEARANCE"
    );
    const moved = await number(
      "reg",
      [{ easting: 500000, northing: 700000 }, ...square(550000, 700000)],
      "REGULARIZATION"
    );
    // PBRG0001 and PBRG0002 are held by the Clearance plan.
    expect(moved.freed).toEqual(["PBRG0003", "PBRG0005"]);
    expect(labels(moved)[0]).toBe("PBSN0001");
  });

  it("asks for a pick when a widened tolerance makes two pillars match", async () => {
    await number("near", [
      { easting: 560000, northing: 700000 },
      { easting: 560000.4, northing: 700000 },
      { easting: 560000, northing: 700050 },
    ]);
    await save("matching.tolerance", { easting: 0.5, northing: 0.5 });
    const corners = [
      { easting: 560000.2, northing: 700000 },
      { easting: 560100, northing: 700000 },
      { easting: 560100, northing: 700100 },
    ];
    const error = await number("picks", corners as Corners).catch((e) => e);
    expect(error).toBeInstanceOf(register.AmbiguousCornersError);
    expect(error.corners[0].candidates).toHaveLength(2);

    const picked = error.corners[0].candidates[1];
    const result = await number("picks", corners as Corners, "CLEARANCE", {
      0: picked.id,
    });
    expect(labels(result)[0]).toBe(picked.label);
    expect((await views.registerSummary()).close.length).toBeGreaterThan(0);
  });

  it("rolls over past 9999 and refuses to start over", async () => {
    const value = (await settings.getSetting("numbering.pillar")).value;
    await save("numbering.pillar", {
      ...value,
      clearance: { prefix: "PBSN", start: 9999 },
    });
    expect(
      labels(await number("roll", square(570000, 700000))).slice(0, 2)
    ).toEqual(["PBSN9999", "PBSNA0001"]);
    await expect(
      save("numbering.pillar", {
        ...value,
        clearance: { prefix: "PBSN", start: 1 },
      })
    ).rejects.toThrow(/up to PBSNA0003 are issued/);
  });

  it("gives a parcel one plan number, past any already in use", async () => {
    surfboard.add("LA/D/SN/OJD/2/1/SECOND");
    expect((await plan("second"))?.number).toBe("LA/D/SN/OJD/3/1/SECOND");
    // A returned plan keeps its number.
    expect(await plan("second")).toEqual({
      number: "LA/D/SN/OJD/3/1/SECOND",
      isNew: false,
    });
    // A ward with no LCDA uses its LGA.
    expect((await plan("bare", bareWardId))?.number).toBe(
      "LA/D/SN/IKJ/4/1/BARE"
    );

    const many = await Promise.all(
      Array.from({ length: 10 }, (_, i) => plan(`p${i}`))
    );
    const counters = many.map((p) => Number(p!.number.split("/")[4]));
    expect(counters.sort((x, y) => x - y)).toEqual(
      Array.from({ length: 10 }, (_, i) => i + 5)
    );
  });

  it("issues nothing while an abbreviation is missing", async () => {
    await prisma.ossgAdminArea.update({
      where: { id: stateId },
      data: { abbreviation: null },
    });
    await expect(plan("missing")).rejects.toThrow(
      "The state has no abbreviation."
    );
    await prisma.ossgAdminArea.update({
      where: { id: stateId },
      data: { abbreviation: "LA" },
    });
    expect((await plan("missing"))?.number).toBe("LA/D/SN/OJD/15/1/MISSING");
  });

  it("shows the register", async () => {
    const summary = await views.registerSummary();
    expect(summary.state).toBe("Lagos");
    expect(summary.series.map((s) => [s.series, s.next, s.waiting])).toEqual([
      ["CLEARANCE", "PBSNA0004", 0],
      ["REGULARIZATION", "PBRG0003", 2],
    ]);
    const found = await views.listPillars({ q: "pbrg0001", page: 1 });
    expect(found.rows).toMatchObject([{ label: "PBRG0001", plans: 1 }]);
    expect((await views.listPlanNumbers({ q: "bare", page: 1 })).total).toBe(1);
  });

  it("prints the LGA's abbreviation where the LCDA has none", async () => {
    await prisma.ossgAdminArea.updateMany({
      where: { level: "LCDA" },
      data: { abbreviation: null },
    });
    // A ward in an LCDA that has no abbreviation falls back to the LGA.
    expect((await plan("nolcda"))?.number).toBe("LA/D/SN/IKJ/16/1/NOLCDA");

    // Only the LGA's is compulsory.
    await prisma.ossgAdminArea.updateMany({
      where: { level: "LGA" },
      data: { abbreviation: null },
    });
    await expect(plan("nolga")).rejects.toThrow("The LGA has no abbreviation.");
    await prisma.ossgAdminArea.updateMany({
      where: { level: "LGA" },
      data: { abbreviation: "IKJ" },
    });
    expect((await plan("nolga"))?.number).toBe("LA/D/SN/IKJ/17/1/NOLGA");
  });
});
