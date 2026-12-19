/**
 * Clearance through Surfboard, against a real database with PostGIS: applying
 * and paying, the locks on the plans, queries, both approvals and the numbers
 * written back. It EMPTIES Ossg tables, so it runs only against a database on
 * this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import {
  DIRECT_CLEARANCE_COLOUR,
  lockRefuses,
} from "@/ossg/domain/surfboardClearance";
import { fake } from "@/ossg/server/__tests__/fakeSurfboard";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

vi.mock(
  "@/ossg/host/surfboardPlans",
  async () =>
    (await import("@/ossg/server/__tests__/fakeSurfboard")).surfboardPlansModule
);
vi.mock(
  "@/ossg/host/receipts",
  async () =>
    (await import("@/ossg/server/__tests__/fakeSurfboard")).receiptsModule
);
/** A test drawing carries its name as a line "NAME: ..."; any other cannot be read. */
vi.mock("@/ossg/server/services/planName", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ossg/server/services/planName")>()),
  readTitleBlock: async (pdf: Buffer) =>
    (await import("@/ossg/server/__tests__/fakeSurfboard")).titleBlockOf(pdf),
}));
const mails = vi.hoisted(() => [] as { subject: string; text: string }[]);
vi.mock("@/ossg/host/mail", () => ({
  sendMail: async (mail: { subject: string; text: string }) => {
    mails.push(mail);
  },
  getSiteUrl: () => "http://localhost",
}));

const SURCON = "SURCON/R/4471";
const EMAIL = "surveyor@ap.test.local";
const userId = "surveyor-1";
const RECEIPTS = {
  lasgReceiptUrl: "https://printreceipt.ebs-rcm.com/x",
  remitaReceiptUrl: "https://remita.net/x",
};

describe.skipIf(!url)("OSSG Clearance through Surfboard", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let apply: typeof import("@/ossg/server/services/applicationService");
  let review: typeof import("@/ossg/server/services/applicationReview");
  let locks: typeof import("@/ossg/server/services/planLocks");
  let resultSheets: typeof import("@/ossg/server/services/resultSheetService");
  let direct: typeof import("@/ossg/server/services/clearanceService");
  let toLonLat: typeof import("@/lib/geo/crs").utmToLonLat;
  let layoutId: string;

  type Actor = Parameters<typeof review.reviewDetail>[0];
  let charting: Actor;
  let clearing: Actor;
  let direct1: Actor;
  let admin: Actor;

  const officer = async (
    name: string,
    roles: (
      | "CLEARANCE_CHARTING"
      | "CLEARANCE_OFFICER"
      | "SURVEYOR_GENERAL"
      | "ZONAL_OFFICER"
    )[],
    extra: { directRoute?: boolean; isSuperAdmin?: boolean } = {}
  ): Promise<Actor> => {
    const row = await prisma.ossgOfficer.create({
      data: {
        email: `${name}@ap.test.local`,
        firstName: name,
        lastName: "Officer",
        directRoute: extra.directRoute ?? false,
        isSuperAdmin: extra.isSuperAdmin ?? false,
        roles: { create: roles.map((role) => ({ role })) },
      },
    });
    return { ...row, roles };
  };

  const square = (easting: number) => [
    [easting, 720000],
    [easting + 20, 720000],
    [easting + 20, 720030],
    [easting, 720030],
  ];

  let planCounter = 0;
  async function makePlan(name: string, easting: number, ownerId = userId) {
    const corners = square(easting);
    const ring = [...corners, corners[0]].map(([e, n]) => toLonLat(e, n));
    const id = `plan-${++planCounter}`;
    fake.plans.set(id, {
      id,
      planNumber: name,
      surveyTitle: `Plan ${name}`,
      planType: "DEED",
      deededArea: "600",
      ownerId,
      deleted: false,
      status: "PENDING",
      redCopyStatus: "NOT_SUBMITTED",
      sharedWith: [],
      geometry: { type: "Polygon", coordinates: [ring] },
      pillars: corners.map(([e, n], i) => ({
        pointIndex: i,
        easting: e,
        northing: n,
        pillarNumber: `OLD${i}`,
      })),
      pdfFiles: [`${name}.pdf`],
      cadFiles: [],
      ward: null,
      lcda: null,
      lga: null,
      inOpenTransfer: false,
      updatedAt: new Date("2026-12-01T10:00:00Z"),
    });
    return id;
  }

  const input = (...planIds: string[]) => ({
    propertyType: "PLOT" as const,
    layoutPlanId: layoutId,
    plans: planIds.map((planId, i) => ({
      planId,
      crs: "EPSG:26331" as const,
      values: { "Block Number": "3", "Plot Number": String(i + 1) },
    })),
  });

  /** Pays the fee the preview asks for, and submits. */
  async function submit(planIds: string[], rrr = "RRR-1") {
    const preview = await apply.previewApplication(userId, input(...planIds));
    fake.receipt = { rrr, amount: preview.fees.total };
    return apply.submitApplication(userId, input(...planIds), RECEIPTS);
  }

  const detail = (id: string) => review.reviewDetail(charting, id);

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    apply = await import("@/ossg/server/services/applicationService");
    review = await import("@/ossg/server/services/applicationReview");
    locks = await import("@/ossg/server/services/planLocks");
    resultSheets = await import("@/ossg/server/services/resultSheetService");
    process.env.JWT_SECRET = "a-test-secret-for-the-result-link";
    direct = await import("@/ossg/server/services/clearanceService");
    toLonLat = (await import("@/lib/geo/crs")).utmToLonLat;

    await prisma.$executeRawUnsafe(
      `DELETE FROM "nigeria_ward_admin_boundaries" WHERE statename = 'Zoneland'`
    );
    const ring = [
      [539000, 719000],
      [541000, 719000],
      [541000, 721000],
      [539000, 721000],
      [539000, 719000],
    ].map(([e, n]) => toLonLat(e, n));
    await prisma.$executeRawUnsafe(
      `INSERT INTO "nigeria_ward_admin_boundaries" (statename, lganame, wardname, geom)
       VALUES ('Zoneland', 'West', 'West 1', ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))`,
      JSON.stringify({ type: "Polygon", coordinates: [ring] })
    );
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgAdminArea", "OssgSetting", "OssgAuditLog", "OssgClearance", "OssgPillar", "OssgPillarUse", "OssgPlanNumber", "OssgNumberCounter" CASCADE`
    );
    await prisma.loginAttempt.deleteMany();
    fake.reset();
    fake.surveyors.set(userId, {
      name: "Sade Bello",
      email: EMAIL,
      surconNumber: SURCON,
    });
    const state = await prisma.ossgAdminArea.create({
      data: {
        level: "STATE",
        name: "Zoneland",
        key: "STATE:zoneland",
        stateId: "new",
        abbreviation: "ZL",
      },
    });
    await prisma.ossgAdminArea.update({
      where: { id: state.id },
      data: { stateId: state.id },
    });
    const lga = await prisma.ossgAdminArea.create({
      data: {
        level: "LGA",
        name: "West",
        key: "STATE:zoneland|LGA:west",
        stateId: state.id,
        parentId: state.id,
        abbreviation: "WE",
      },
    });
    await prisma.ossgAdminArea.create({
      data: {
        level: "WARD",
        name: "West 1",
        key: "STATE:zoneland|LGA:west|WARD:west 1",
        stateId: state.id,
        parentId: lga.id,
      },
    });
    charting = await officer("ada", ["CLEARANCE_CHARTING"]);
    clearing = await officer("bayo", ["CLEARANCE_OFFICER"]);
    direct1 = await officer("chidi", ["CLEARANCE_OFFICER"], {
      directRoute: true,
    });
    admin = await officer("dayo", [], { isSuperAdmin: true });
    await (
      await import("@/ossg/server/services/settingsService")
    ).updateSetting(admin, "clearance.revenueCode", "4-REAL", 0);

    const corners = [
      [538500, 718500],
      [541500, 718500],
      [541500, 721500],
      [538500, 721500],
    ];
    const layoutRing = [...corners, corners[0]].map(([e, n]) => toLonLat(e, n));
    layoutId = await makePlan("LAYOUT/1", 538500);
    const layout = fake.plans.get(layoutId)!;
    Object.assign(layout, {
      surveyTitle: "Layout",
      planType: "APPROVED LAYOUT",
      deededArea: "9000000",
      pillars: [],
      geometry: { type: "Polygon", coordinates: [layoutRing] },
    });
  });

  it("offers the plans and says why one cannot be used", async () => {
    const good = await makePlan("AP/1", 540000);
    const options = await apply.applyOptions(userId, "");
    const row = options.plans.find((p) => p.id === good)!;
    expect(row.problems).toEqual([]);
    expect(
      options.plans.find((p) => p.id === layoutId)!.layoutProblems
    ).toEqual([]);
    expect(row.layoutProblems.length).toBeGreaterThan(0);
    expect(options.blockers).toEqual([]);
  });

  it("submits and pays once, and locks the plans and the layout", async () => {
    const a = await makePlan("AP/1", 540000);
    const b = await makePlan("AP/2", 540100);
    const { id } = await submit([a, b]);

    const view = await detail(id);
    expect(view.status).toBe("SUBMITTED");
    expect(view.plans).toHaveLength(2);
    expect(view.paid).toBe(view.fees.total);
    expect(view.layout?.planNumber).toBe("LAYOUT/1");

    const kinds = await locks.lockKinds([a, b, layoutId]);
    expect(kinds.get(a)?.kind).toBe("SUBMITTED");
    expect(kinds.get(layoutId)?.kind).toBe("LAYOUT");
    // What Surfboard then refuses follows the table in the domain: a submitted
    // plan nothing, the layout may still be shared but not edited or deleted.
    expect(lockRefuses("SUBMITTED", "deleted")).toBe(true);
    expect(lockRefuses("LAYOUT", "shared")).toBe(false);
    expect(lockRefuses("LAYOUT", "edited")).toBe(true);
    // Surfboard was asked to hold the plans, the layout and the payment.
    const hold = [...fake.holds.values()][0];
    expect(hold.planIds).toEqual([a, b]);
    expect(hold.layoutPlanId).toBe(layoutId);
    expect(hold.rrrs).toEqual(["RRR-1"]);

    // The same plan twice, or the same payment again, is refused.
    await expect(submit([a], "RRR-2")).rejects.toThrow();
    const c = await makePlan("AP/3", 540200);
    await expect(submit([c], "RRR-1")).rejects.toThrow();
    expect(fake.holds.size).toBe(1);
  });

  it("frees the plans again when the application cannot be saved", async () => {
    const a = await makePlan("AP/1", 540000);
    const preview = await apply.previewApplication(userId, input(a));
    fake.receipt = { rrr: "RRR-SAVED", amount: preview.fees.total };
    // Surfboard accepts the hold, then saving here fails.
    const spy = vi
      .spyOn(prisma, "$transaction")
      .mockRejectedValueOnce(new Error("database went away"));
    await expect(
      apply.submitApplication(userId, input(a), RECEIPTS)
    ).rejects.toThrow(/database went away/);
    spy.mockRestore();
    expect(fake.calls).toContain("releaseHold");
    expect(fake.holds.size).toBe(0);
    expect(fake.calls).toContain("holdPlans");
    // Nothing was kept: the plan can be applied for with another payment.
    fake.receipt = { rrr: "RRR-NEW", amount: preview.fees.total };
    await expect(
      apply.submitApplication(userId, input(a), RECEIPTS)
    ).resolves.toBeTruthy();
  });

  it("refuses when a plan changed after it was checked, and when Surfboard spent the payment", async () => {
    const a = await makePlan("AP/1", 540000);
    const preview = await apply.previewApplication(userId, input(a));
    fake.receipt = { rrr: "RRR-1", amount: preview.fees.total };
    fake.spentRrrs.add("RRR-1");
    await expect(
      apply.submitApplication(userId, input(a), RECEIPTS)
    ).rejects.toThrow(/already been used/);
    fake.spentRrrs.clear();
    // A surveyor edits the plan between the check and the hold.
    const original = fake.plans.get(a)!.updatedAt;
    fake.plans.get(a)!.updatedAt = new Date(original.getTime() + 5);
    const stale = await apply.previewApplication(userId, input(a));
    fake.touch(a);
    fake.receipt = { rrr: "RRR-2", amount: stale.fees.total };
    // submitApplication re-reads the plans itself, so the edit is simply seen;
    // the hold only fails if a plan moves in between, which the fake shows:
    const { holdPlans } = await import("@/ossg/host/surfboardPlans");
    await expect(
      holdPlans({
        applicationId: "x",
        surveyorUserId: userId,
        layout: {
          id: layoutId,
          updatedAt: fake.plans.get(layoutId)!.updatedAt,
        },
        plans: [{ id: a, updatedAt: original }],
        rrr: "RRR-3",
      })
    ).rejects.toThrow(/changed/);
  });

  it("shows the Clearance map to the Surveyor General without links, and to no other service's officer", async () => {
    const a = await makePlan("AP/MAP", 540000);
    await submit([a]);
    const general = await officer("femi", ["SURVEYOR_GENERAL"]);
    const zonal = await officer("gina", ["ZONAL_OFFICER"]);

    const asOfficer = await review.applicationMap(clearing);
    const asGeneral = await review.applicationMap(general);
    expect(asGeneral.length).toBeGreaterThan(0);
    // The same parcels as the officers see, in the same places ...
    expect(asGeneral.map((s) => [s.id, s.ring])).toEqual(
      asOfficer.map((s) => [s.id, s.ring])
    );
    // ... the officers can open the application from them; the Surveyor General cannot.
    expect(asOfficer.every((s) => s.popup.href && s.popup.action)).toBe(true);
    for (const shape of asGeneral) {
      expect(shape.popup.href).toBeUndefined();
      expect(shape.popup.action).toBeUndefined();
      expect(shape.popup.title).toBeTruthy();
    }

    await expect(review.applicationMap(zonal)).rejects.toThrow();
    // The queue and an application stay closed to the Surveyor General.
    await expect(review.reviewQueue(general, "waiting", 1)).rejects.toThrow();
  });

  it("is invisible to the direct route", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    const page = await direct.listClearances(direct1, 1);
    expect(page.rows).toEqual([]);
    await expect(direct.getClearance(direct1, id)).rejects.toThrow();
    const mine = await apply.listMine(userId, 1);
    expect(mine.rows.map((r) => r.id)).toEqual([id]);
  });

  it("refuses a plan whose shape does not match its corners", async () => {
    const a = await makePlan("AP/1", 540000);
    const far = input(a);
    far.plans[0] = {
      ...far.plans[0],
      // Coordinates 500 m from the shape the plan holds.
      coordinates:
        "easting,northing\n540500,720000\n540520,720000\n540520,720030\n540500,720030",
    } as never;
    await expect(apply.previewApplication(userId, far)).rejects.toThrow(
      /shape/i
    );
  });

  it("approves in turn and writes the official numbers back", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    let view = await detail(id);

    // The Clearance Officer waits for charting.
    const officerView = await review.reviewDetail(clearing, id);
    expect(officerView.can.approveAs).toBeNull();
    expect(officerView.can.refusal).toMatch(/Charting/);
    await expect(
      review.approveApplication(clearing, id, { version: view.version })
    ).rejects.toThrow();

    const first = await review.approveApplication(charting, id, {
      version: view.version,
    });
    expect(first.finished).toBe(false);
    view = await detail(id);
    expect(view.status).toBe("SUBMITTED");
    expect(view.approvals.map((x) => x.role)).toEqual(["CLEARANCE_CHARTING"]);

    const done = await review.approveApplication(clearing, id, {
      version: view.version,
    });
    expect(done.finished).toBe(true);
    expect(done.number).toMatch(/^LS\/CL\/[0-9A-F]{8}$/);

    const after = await detail(id);
    expect(after.status).toBe("APPROVED");
    expect(after.plans[0].planNumber).toBeTruthy();
    expect(after.plans[0].pillarLabels).toHaveLength(4);

    const told = mails.findLast((m) =>
      m.subject.startsWith("Clearance approved")
    );
    expect(told?.text).toContain(
      `plan number ${after.plans[0].planNumber}. Pillar numbers ${after.plans[0].pillarLabels.join(", ")}.`
    );
    // The mail carries the link that opens the Result sheet without an account.
    const link = told!.text.match(/Download the Result sheet: (\S+)/)?.[1];
    expect(link).toBeTruthy();
    const token = new URL(link!).searchParams.get("t")!;
    const sheet = await resultSheets.publicResultSheet(id, token);
    expect(sheet).toMatchObject({
      number: done.number,
      officerName: "bayo Officer",
    });
    expect(sheet.plans.map((p) => p.planNumber)).toEqual([
      after.plans[0].planNumber,
    ]);
    expect(sheet.plans[0].pillarLabels).toEqual(after.plans[0].pillarLabels);
    await expect(
      resultSheets.publicResultSheet(id, "0".repeat(64))
    ).rejects.toThrow(/not found/i);

    const plan = fake.plans.get(a)!;
    expect(plan.planNumber).toBe(after.plans[0].planNumber);
    expect(
      (plan.pillars as { pillarNumber: string }[]).map((p) => p.pillarNumber)
    ).toEqual(after.plans[0].pillarLabels);
    const row = await prisma.ossgClearancePlan.findFirstOrThrow({
      where: { clearanceId: id },
    });
    expect(row.previousPlanNumber).toBe("AP/1");

    // A cleared plan keeps its numbers and cannot be cleared again.
    expect((await locks.lockKinds([a])).get(a)?.kind).toBe("CLEARED");
    expect(lockRefuses("CLEARED", "edited")).toBe(false);
    expect(fake.holds.get(id)?.completed).toBe(true);
    await expect(submit([a], "RRR-9")).rejects.toThrow();
  });

  it("lets a direct-route Clearance Officer approve without charting", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    const view = await detail(id);
    const done = await review.approveApplication(direct1, id, {
      version: view.version,
    });
    expect(done.finished).toBe(true);
    expect((await detail(id)).chartingSkipped).toBe(true);
  });

  it("counts the applications whose turn it is for each officer", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    // Charting goes first. The Clearance Officer waits for it, unless they hold
    // the direct route; the Super Admin has no turn.
    expect(await review.applicationsWaitingFor(charting)).toBe(1);
    expect(await review.applicationsWaitingFor(clearing)).toBe(0);
    expect(await review.applicationsWaitingFor(direct1)).toBe(1);
    expect(await review.applicationsWaitingFor(admin)).toBe(0);

    const view = await detail(id);
    await review.approveApplication(charting, id, { version: view.version });
    expect(await review.applicationsWaitingFor(charting)).toBe(0);
    expect(await review.applicationsWaitingFor(clearing)).toBe(1);
  });

  it("stops at a query, and an answer sends it back for both approvals", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    let view = await detail(id);
    await review.approveApplication(charting, id, { version: view.version });
    view = await detail(id);
    await review.raiseQuery(clearing, id, {
      version: view.version,
      text: "Is this plot on the right street?",
    });

    view = await detail(id);
    expect(view.status).toBe("QUERIED");
    expect((await review.reviewDetail(charting, id)).can.approveAs).toBeNull();
    // The plan may be edited while queried, but not deleted.
    expect(fake.holds.get(id)?.state).toBe("QUERIED");
    expect(lockRefuses("QUERIED", "edited")).toBe(false);
    expect(lockRefuses("QUERIED", "deleted")).toBe(true);

    const mine = await apply.getMine(userId, id);
    expect(mine.can.answer).toBe(true);
    await apply.answerQuery(userId, id, {
      text: "Yes, checked on site.",
      version: view.version,
    });
    const answered = await detail(id);
    expect(answered.status).toBe("SUBMITTED");
    expect(answered.approvals).toEqual([]);
    expect(answered.queries[0].answerText).toBe("Yes, checked on site.");
    expect(fake.holds.get(id)?.state).toBe("SUBMITTED");
  });

  it("asks for the difference when an answer makes the fee higher", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    let view = await detail(id);
    await review.raiseQuery(charting, id, {
      version: view.version,
      text: "The area looks larger than this.",
    });
    view = await detail(id);
    const answer = {
      text: "Corrected: it is 40 m by 40 m.",
      version: view.version,
      replacements: {
        [a]: "easting,northing\n540000,720000\n540040,720000\n540040,720040\n540000,720040",
      },
    };
    await expect(apply.answerQuery(userId, id, answer)).rejects.toThrow(
      /Pay the extra/
    );

    fake.receipt = { rrr: "RRR-TOP", amount: 130_000 * 2 - view.fees.total };
    const result = await apply.answerQuery(userId, id, {
      ...answer,
      receipts: RECEIPTS,
    });
    expect(result.topUp).toBe(fake.receipt.amount);
    expect(fake.holds.get(id)?.rrrs).toContain("RRR-TOP");
    const after = await detail(id);
    expect(after.status).toBe("SUBMITTED");
    expect(after.paid).toBe(after.fees.total);
    expect(after.plans[0].areaSqm).toBeCloseTo(1600, 0);
    expect(await prisma.ossgClearancePayment.count()).toBe(2);
  });

  it("closing releases the plans and keeps the payment on record", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    const view = await detail(id);
    await expect(
      review.closeApplication(charting, id, {
        version: view.version,
        reason: "Duplicate",
      })
    ).rejects.toThrow();
    await review.closeApplication(admin, id, {
      version: view.version,
      reason: "Duplicate of another application",
    });
    expect((await detail(id)).status).toBe("CLOSED");
    expect((await locks.lockKinds([a])).size).toBe(0);
    expect(fake.holds.size).toBe(0);
    expect(await prisma.ossgClearancePayment.count()).toBe(1);
  });

  it("saves nothing when Surfboard refuses the numbers", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    const view = await detail(id);
    fake.failNext = "completeHold";
    await expect(
      review.approveApplication(direct1, id, { version: view.version })
    ).rejects.toThrow();
    const after = await detail(id);
    expect(after.status).toBe("SUBMITTED");
    expect(after.approvals).toEqual([]);
    expect(fake.plans.get(a)!.planNumber).toBe("AP/1");
    // Asking again goes through.
    const done = await review.approveApplication(direct1, id, {
      version: after.version,
    });
    expect(done.finished).toBe(true);
  });

  it("reads each plan's name from its PDF when the Clearance Officer approves, and asks for it when the PDF cannot be read", async () => {
    const amendment = await import("@/ossg/server/services/clearanceAmend");
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    let view = await detail(id);
    await review.approveApplication(charting, id, { version: view.version });
    view = await detail(id);

    // The PDF cannot be read: the application waits for the name.
    fake.unreadablePdfs = true;
    expect((await review.reviewDetail(clearing, id)).can.name).toBe(true);
    expect((await review.reviewDetail(charting, id)).can.name).toBe(false);
    await expect(
      review.approveApplication(clearing, id, { version: view.version })
    ).rejects.toThrow("needs the name on the plan");
    const planId = (await detail(id)).plans[0].id;
    await expect(
      amendment.setPlanName(charting, id, planId, "Typed Name")
    ).rejects.toThrow();
    await amendment.setPlanName(clearing, id, planId, "Typed Name");

    const done = await review.approveApplication(clearing, id, {
      version: (await detail(id)).version,
    });
    expect(done.finished).toBe(true);
    expect((await detail(id)).plans[0].nameOnPlan).toBe("Typed Name");
  });

  it("reads the name from the surveyor's PDF at approval", async () => {
    const a = await makePlan("AP/1", 540000);
    const { id } = await submit([a]);
    const view = await detail(id);
    await review.approveApplication(charting, id, { version: view.version });
    await review.approveApplication(clearing, id, {
      version: (await detail(id)).version,
    });
    expect((await detail(id)).plans[0].nameOnPlan).toBe("Ada Owner");
  });

  describe("changing an approved application's plan", () => {
    let amendment: typeof import("@/ossg/server/services/clearanceAmend");
    beforeAll(async () => {
      amendment = await import("@/ossg/server/services/clearanceAmend");
    });

    async function approved() {
      const a = await makePlan("AP/1", 540000);
      const { id } = await submit([a]);
      await review.approveApplication(charting, id, {
        version: (await detail(id)).version,
      });
      await review.approveApplication(clearing, id, {
        version: (await detail(id)).version,
      });
      return { id, surfboardPlanId: a };
    }

    const change = async (id: string, extra: Record<string, unknown> = {}) => ({
      version: (await detail(id)).version,
      propertyType: "PLOT" as const,
      values: { "Block Number": "3", "Plot Number": "1" },
      nameOnPlan: "Ada Owner",
      ...extra,
    });

    it("writes the new plan number to Surfboard, offers the Result sheet, and keeps the surveyor's own number on record", async () => {
      const { id, surfboardPlanId } = await approved();
      const view = await review.reviewDetail(clearing, id);
      const planId = view.plans[0].id;
      expect(view.can.amend?.asks.APARTMENT).toEqual([
        "Floor Number",
        "Unit Number",
      ]);
      expect(view.resultUrl).toContain(`/result/${id}?t=`);
      // Only an officer who may change it is offered the way to.
      const charted = await review.reviewDetail(charting, id);
      expect(charted.can.amend).toBeNull();
      expect(charted.resultUrl).toBeNull();
      await expect(
        amendment.amendPlan(charting, id, planId, await change(id))
      ).rejects.toThrow();

      const before = view.plans[0].planNumber;
      await amendment.amendPlan(
        clearing,
        id,
        planId,
        await change(id, {
          propertyType: "APARTMENT",
          values: { "Floor Number": "2", "Unit Number": "5" },
          nameOnPlan: "Corrected Name",
        })
      );
      const after = (await detail(id)).plans[0];
      expect(before).toBe("ZL/D/SN/WE/1/3/1");
      expect(after.planNumber).toBe("ZL/D/SN/WE/1/2/5");
      expect(after.nameOnPlan).toBe("Corrected Name");
      expect(after.originalPlanNumber).toBe("AP/1");
      expect(fake.plans.get(surfboardPlanId)?.planNumber).toBe(
        "ZL/D/SN/WE/1/2/5"
      );
      // The Result sheet shows what was saved.
      const sheet = await resultSheets.resultSheetOf(id);
      expect(sheet.plans[0]).toMatchObject({
        planNumber: "ZL/D/SN/WE/1/2/5",
        nameOnPlan: "Corrected Name",
      });
    });

    it("saves nothing when Surfboard refuses the new number", async () => {
      const { id, surfboardPlanId } = await approved();
      const planId = (await detail(id)).plans[0].id;
      const before = await detail(id);

      fake.failNext = "completeHold";
      await expect(
        amendment.amendPlan(
          clearing,
          id,
          planId,
          await change(id, {
            propertyType: "APARTMENT",
            values: { "Floor Number": "2", "Unit Number": "5" },
          })
        )
      ).rejects.toThrow();

      const after = await detail(id);
      expect(after.plans[0].planNumber).toBe(before.plans[0].planNumber);
      expect(after.version).toBe(before.version);
      expect(fake.plans.get(surfboardPlanId)?.planNumber).toBe(
        before.plans[0].planNumber
      );
    });

    it("stops writing the pillar numbers to Surfboard once the coordinates change", async () => {
      const { id, surfboardPlanId } = await approved();
      const planId = (await detail(id)).plans[0].id;
      const labels = (await detail(id)).plans[0].pillarLabels;
      await amendment.amendPlan(
        clearing,
        id,
        planId,
        await change(id, {
          crs: "EPSG:26331",
          coordinates:
            "easting,northing\n540000,720000\n540020,720000\n540020,720030\n540010,720040\n540000,720030",
        })
      );
      const after = (await detail(id)).plans[0];
      expect(after.corners).toHaveLength(5);
      expect(after.pillarLabels.slice(0, 3)).toEqual(labels.slice(0, 3));
      const stored = await prisma.ossgClearancePlan.findUniqueOrThrow({
        where: { id: planId },
      });
      expect(stored.snapshot).toMatchObject({ fromPillars: false });
      // Surfboard still holds the four numbers the surveyor's plan had.
      const pillars = fake.plans.get(surfboardPlanId)?.pillars as {
        pillarNumber: string;
      }[];
      expect(pillars.map((p) => p.pillarNumber)).toEqual(labels);
    });
  });

  describe("link-back of a direct Clearance", () => {
    let link: typeof import("@/ossg/server/services/linkBackService");
    const NUMBER = "ZL/D/SN/WE/1/3/1";

    beforeAll(async () => {
      link = await import("@/ossg/server/services/linkBackService");
    });

    /** A Clearance the Office approved by the direct route, with one plan. */
    async function cleared(
      over: {
        number?: string;
        surcon?: string;
        easting?: number;
        source?: "DIRECT" | "SURFBOARD";
        status?: "DRAFT" | "APPROVED";
      } = {}
    ) {
      const ward = await prisma.ossgAdminArea.findFirstOrThrow({
        where: { level: "WARD" },
      });
      const easting = over.easting ?? 540000;
      return prisma.ossgClearance.create({
        data: {
          source: over.source ?? "DIRECT",
          stateId: ward.stateId,
          status: over.status ?? "APPROVED",
          number: `LS/CL/${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
          surconNumber: over.surcon ?? " surcon/r/4471 ",
          createdById: direct1.id,
          createdByName: "Chidi Officer",
          approvedAt: new Date(),
          plans: {
            create: {
              position: 1,
              propertyType: "PLOT",
              values: [],
              crs: "EPSG:26331",
              corners: square(easting).map(([e, n]) => ({
                easting: e,
                northing: n,
              })),
              areaSqm: 600,
              areaId: ward.id,
              pillarLabels: ["PB1", "PB2", "PB3", "PB4"],
              planNumber: over.number ?? NUMBER,
            },
          },
        },
        include: { plans: true },
      });
    }

    it("links the plan, writes the numbers and counts as cleared", async () => {
      const row = await cleared();
      const mine = await makePlan("zl/d/sn/we/1/3/1 ", 540000);
      const result = await link.linkSurfboardPlan(userId, mine);
      expect(result).toEqual({
        linked: true,
        clearanceNumber: row.number,
        planNumber: NUMBER,
      });

      const plan = fake.plans.get(mine)!;
      expect(plan.planNumber).toBe(NUMBER);
      expect(
        (plan.pillars as { pillarNumber: string }[]).map((p) => p.pillarNumber)
      ).toEqual(["PB1", "PB2", "PB3", "PB4"]);
      expect(fake.cleared.has(mine)).toBe(true);
      const saved = await prisma.ossgClearancePlan.findUniqueOrThrow({
        where: { id: row.plans[0].id },
      });
      expect(saved.surfboardPlanId).toBe(mine);
      expect(saved.linkedByUserId).toBe(userId);
      expect(saved.linkedAt).not.toBeNull();

      // It is cleared: locked for display, and a second Clearance is refused.
      expect((await locks.lockKinds([mine])).get(mine)?.kind).toBe("CLEARED");
      await expect(
        apply.previewApplication(userId, input(mine))
      ).rejects.toThrow();

      // The officer's view and the report say so.
      const view = await direct.getClearance(direct1, row.id);
      expect(view.plans[0].linked).toBe(true);
      expect((await direct.clearanceReport(1)).rows[0].linkedPlans).toBe(1);
    });

    it("answers again without asking Surfboard twice", async () => {
      await cleared();
      const mine = await makePlan(NUMBER, 540000);
      await link.linkSurfboardPlan(userId, mine);
      const again = await link.linkSurfboardPlan(userId, mine);
      expect(again.linked).toBe(true);
      expect(fake.calls.filter((c) => c === "markLinked")).toHaveLength(1);
    });

    it("draws an approved direct Clearance on the Clearance map, for those who may read it", async () => {
      const row = await cleared();
      await cleared({ status: "DRAFT", easting: 540100 });
      const general = await officer("femi", ["SURVEYOR_GENERAL"]);

      // The direct-route officer and the Super Admin see the approved one, once
      // for its plan, and can open it; a draft is not drawn.
      for (const who of [direct1, admin]) {
        const shapes = await review.applicationMap(who);
        expect(shapes).toHaveLength(1);
        expect(shapes[0]).toMatchObject({
          id: row.plans[0].id,
          color: DIRECT_CLEARANCE_COLOUR,
          label: NUMBER,
          popup: {
            title: NUMBER,
            href: `/ossg/clearance/${row.id}`,
            action: "Open the Clearance",
          },
        });
        expect(shapes[0].popup.detail).toContain("Direct Clearance");
        expect(shapes[0].popup.detail).toContain(row.number!);
        // A closed ring of longitude and latitude, in Lagos's part of the world.
        expect(shapes[0].ring.length).toBeGreaterThanOrEqual(5);
        expect(shapes[0].ring[0]).toEqual(
          shapes[0].ring[shapes[0].ring.length - 1]
        );
      }

      // Those who may see the map but not read a direct Clearance do not see it.
      expect(await review.applicationMap(clearing)).toEqual([]);
      expect(await review.applicationMap(charting)).toEqual([]);
      expect(await review.applicationMap(general)).toEqual([]);
    });

    it("draws direct Clearances beside the applications, without mixing them up", async () => {
      const direct = await cleared();
      const a = await makePlan("AP/MIX", 540200);
      await submit([a]);

      const shapes = await review.applicationMap(admin);
      const drawn = shapes.filter((s) => s.color === DIRECT_CLEARANCE_COLOUR);
      expect(drawn.map((s) => s.id)).toEqual([direct.plans[0].id]);
      // The application and its Layout Plan are there too, in their own colours.
      expect(shapes.length).toBeGreaterThanOrEqual(3);
      expect(
        (await review.applicationMap(clearing)).some(
          (s) => s.color === DIRECT_CLEARANCE_COLOUR
        )
      ).toBe(false);
    });

    it("does not link a number that is borrowed or does not fit", async () => {
      const reason = async (planId: string, who = userId) => {
        const r = await link.linkSurfboardPlan(who, planId);
        return r.linked ? "LINKED" : r.reason;
      };
      const row = await cleared();
      const unlinked = async () =>
        (
          await prisma.ossgClearancePlan.findUniqueOrThrow({
            where: { id: row.plans[0].id },
          })
        ).surfboardPlanId;

      // Another surveyor's plan with the same number.
      fake.surveyors.set("surveyor-2", {
        name: "Femi",
        email: "femi@ap.test.local",
        surconNumber: "SURCON/R/9999",
      });
      const borrowed = await makePlan(NUMBER, 540000, "surveyor-2");
      expect(await reason(borrowed, "surveyor-2")).toBe("SURVEYOR_MISMATCH");

      // The right surveyor, but no SURCON number on the account (a placeholder counts as none).
      fake.surveyors.set(userId, {
        name: "Sade",
        email: EMAIL,
        surconNumber: null,
      });
      const mine = await makePlan(NUMBER, 540000);
      expect(await reason(mine)).toBe("NO_SURCON");
      fake.surveyors.set(userId, {
        name: "Sade",
        email: EMAIL,
        surconNumber: SURCON,
      });

      // The same number on a different shape.
      const elsewhere = await makePlan(NUMBER, 540500);
      expect(await reason(elsewhere)).toBe("SHAPE_MISMATCH");

      // No number, a number nobody cleared, someone else's plan, a deleted plan.
      const blank = await makePlan(" ", 540000);
      expect(await reason(blank)).toBe("NO_PLAN_NUMBER");
      const unknown = await makePlan("ZL/D/SN/WE/9/9/9", 540000);
      expect(await reason(unknown)).toBe("NOT_FOUND");
      expect(await reason(mine, "surveyor-2")).toBe("PLAN_UNAVAILABLE");
      fake.plans.get(unknown)!.deleted = true;
      expect(await reason(unknown)).toBe("PLAN_UNAVAILABLE");

      expect(await unlinked()).toBeNull();
      expect(fake.calls).not.toContain("markLinked");
    });

    it("never links a number cleared through Surfboard", async () => {
      await cleared({ source: "SURFBOARD" });
      const mine = await makePlan(NUMBER, 540000);
      const result = await link.linkSurfboardPlan(userId, mine);
      expect(result).toMatchObject({ linked: false, reason: "NOT_FOUND" });
    });

    it("links once when the same plan is asked twice at the same time", async () => {
      const row = await cleared();
      const mine = await makePlan(NUMBER, 540000);
      const results = await Promise.all([
        link.linkSurfboardPlan(userId, mine),
        link.linkSurfboardPlan(userId, mine),
      ]);
      expect(results.every((r) => r.linked)).toBe(true);
      expect(fake.calls.filter((c) => c === "markLinked")).toHaveLength(1);
      const saved = await prisma.ossgClearancePlan.findUniqueOrThrow({
        where: { id: row.plans[0].id },
      });
      expect(saved.surfboardPlanId).toBe(mine);
    });

    it("keeps a linked plan for the first Surfboard plan that claimed it", async () => {
      const row = await cleared();
      const first = await makePlan(NUMBER, 540000);
      await link.linkSurfboardPlan(userId, first);
      // A second plan with the number cannot exist in Surfboard; if one did, it finds the plan taken.
      fake.plans.get(first)!.planNumber = "CHANGED/1";
      const second = await makePlan(NUMBER, 540000);
      expect(await link.linkSurfboardPlan(userId, second)).toMatchObject({
        linked: false,
        reason: "ALREADY_LINKED",
      });
      expect(
        (
          await prisma.ossgClearancePlan.findUniqueOrThrow({
            where: { id: row.plans[0].id },
          })
        ).surfboardPlanId
      ).toBe(first);
    });

    it("saves nothing when Surfboard refuses or does not answer", async () => {
      const row = await cleared();
      const mine = await makePlan(NUMBER, 540000);
      const saved = () =>
        prisma.ossgClearancePlan.findUniqueOrThrow({
          where: { id: row.plans[0].id },
        });

      // Not answering: the error goes up and the claim is rolled back.
      fake.failNext = "markLinked";
      await expect(link.linkSurfboardPlan(userId, mine)).rejects.toThrow();
      expect((await saved()).surfboardPlanId).toBeNull();

      // Refusing (the plan is held in an application): an answer, not an error.
      fake.holds.set("app-x", {
        applicationId: "app-x",
        surveyorUserId: userId,
        layoutPlanId: layoutId,
        planIds: [mine],
        rrrs: [],
        state: "SUBMITTED",
        completed: false,
      });
      const refused = await link.linkSurfboardPlan(userId, mine);
      expect(refused).toMatchObject({ linked: false, reason: "REFUSED" });
      expect((await saved()).surfboardPlanId).toBeNull();

      // Asking again once it is free goes through.
      fake.holds.clear();
      expect((await link.linkSurfboardPlan(userId, mine)).linked).toBe(true);
    });
  });
});
