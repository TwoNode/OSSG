/**
 * The direct Clearance route, against a real database with PostGIS. It EMPTIES
 * Ossg tables, so it runs only against a database on this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

/** Storage held in memory: what the signed link would have received. */
const files = vi.hoisted(() => new Map<string, Buffer>());
vi.mock("@/ossg/host/storage", () => ({
  signUpload: async (key: string) => `https://storage.test/${key}`,
  signDownload: async (key: string) => `https://storage.test/${key}?signed`,
  fileSize: async (key: string) => files.get(key)?.length ?? null,
  readFile: async (key: string) => files.get(key)!,
  writeFile: async (key: string, bytes: Buffer) => void files.set(key, bytes),
  removeFile: async (key: string) => void files.delete(key),
}));

const mails = vi.hoisted(
  () => [] as { to: string; subject: string; text: string }[]
);
vi.mock("@/ossg/host/mail", () => ({
  sendMail: async (mail: { to: string; subject: string; text: string }) => {
    mails.push(mail);
  },
  getSiteUrl: () => "http://localhost",
}));

const SURCON = "SURCON_DC7a1";

/** Surfboard's surveyors: one account, found by its SURCON number. */
vi.mock("@/ossg/host/surveyors", () => ({
  surveyorBySurcon: async (number: string) =>
    number.toLowerCase() === "surcon_dc7a1"
      ? {
          name: "Sade Bello",
          email: "surveyor@dc.test.local",
          company: "Bello Surveys",
          phone: null,
        }
      : null,
}));

/** A test drawing carries its name as a line "NAME: ..."; any other cannot be read. */
vi.mock("@/ossg/server/services/planName", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/ossg/server/services/planName")>()),
  readTitleBlock: async (pdf: Buffer) => {
    const found = /NAME: ([^\n]+)/.exec(pdf.toString());
    return { text: "", name: found ? found[1].trim() : null, planNumber: null };
  },
}));

describe.skipIf(!url)("OSSG direct Clearance", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let service: typeof import("@/ossg/server/services/clearanceService");
  let fileService: typeof import("@/ossg/server/services/clearanceFileService");
  let approval: typeof import("@/ossg/server/services/clearanceApproval");

  type Actor = Parameters<typeof service.createClearance>[0];
  let officer: Actor;
  let other: Actor;

  const makeOfficer = async (
    name: string,
    directRoute = true
  ): Promise<Actor> => {
    const row = await prisma.ossgOfficer.create({
      data: {
        email: `${name}@test.local`,
        firstName: name,
        lastName: "Officer",
        directRoute,
        roles: { create: { role: "CLEARANCE_OFFICER" } },
      },
    });
    return { ...row, roles: ["CLEARANCE_OFFICER"] };
  };

  const details = (surconNumber = SURCON) => ({
    surconNumber,
    surveyorName: null,
    surveyorEmail: null,
    surveyorCompany: null,
    surveyorPhone: null,
  });

  const plot = (easting: number) =>
    `easting,northing\n${easting},720000\n${easting + 20},720000\n${easting + 20},720030\n${easting},720030`;

  const addPlan = (id: string, easting: number, plotNumber = "7") =>
    service.addPlan(officer, id, {
      crs: "EPSG:26331",
      coordinates: plot(easting),
      propertyType: "PLOT",
      values: { "Block Number": "3", "Plot Number": plotNumber },
    });

  async function upload(
    actor: Actor,
    id: string,
    kind: "PDF" | "CAD" | "RECEIPT",
    planId: string | undefined,
    content: string
  ) {
    const fileName = kind === "CAD" ? "plan.dxf" : `${kind}.pdf`;
    const bytes = Buffer.from(content);
    const { uploadKey } = await fileService.startClearanceUpload(actor, id, {
      kind,
      planId,
      fileName,
      size: bytes.length,
    });
    files.set(uploadKey, bytes);
    return fileService.finishClearanceUpload(actor, id, {
      kind,
      planId,
      fileName,
      uploadKey,
    });
  }

  /** A draft with a receipt and one complete plan per easting. */
  async function draft(receipt: string, ...eastings: number[]) {
    const { id } = await service.createClearance(officer, details());
    await upload(officer, id, "RECEIPT", undefined, `%PDF ${receipt}`);
    for (const [i, easting] of eastings.entries()) {
      const plan = await addPlan(id, easting, String(i + 1));
      await upload(
        officer,
        id,
        "PDF",
        plan.id,
        "%PDF drawing\nNAME: Ada Owner"
      );
      await upload(officer, id, "CAD", plan.id, "0\nSECTION");
    }
    return id;
  }

  const approve = async (id: string) => {
    const { version } = await service.getClearance(officer, id);
    return approval.approveClearance(officer, id, version);
  };

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    service = await import("@/ossg/server/services/clearanceService");
    fileService = await import("@/ossg/server/services/clearanceFileService");
    approval = await import("@/ossg/server/services/clearanceApproval");
    const { utmToLonLat } = await import("@/lib/geo/crs");

    await prisma.$executeRawUnsafe(
      `DELETE FROM "nigeria_ward_admin_boundaries" WHERE statename = 'Zoneland'`
    );
    const ring = [
      [539000, 719000],
      [541000, 719000],
      [541000, 721000],
      [539000, 721000],
      [539000, 719000],
    ].map(([e, n]) => utmToLonLat(e, n));
    await prisma.$executeRawUnsafe(
      `INSERT INTO "nigeria_ward_admin_boundaries" (statename, lganame, wardname, geom)
       VALUES ('Zoneland', 'West', 'West 1', ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))`,
      JSON.stringify({ type: "Polygon", coordinates: [ring] })
    );
  });

  beforeEach(async () => {
    files.clear();
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgAdminArea", "OssgSetting", "OssgAuditLog", "OssgClearance", "OssgPillar", "OssgPillarUse", "OssgPlanNumber", "OssgNumberCounter" CASCADE`
    );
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
    officer = await makeOfficer("ada");
    other = await makeOfficer("bayo");
  });

  it("gives no access with the switch off", async () => {
    const off = await makeOfficer("chidi", false);
    await expect(service.createClearance(off, details())).rejects.toThrow();
    await expect(service.listClearances(off, 1)).rejects.toThrow();
    await expect(service.lookupSurveyor(off, SURCON)).rejects.toThrow();
  });

  it("numbers every plan at approval and reports it", async () => {
    // Side by side: two corners are shared.
    const id = await draft("receipt-1", 540000, 540020);
    const before = await service.getClearance(officer, id);
    expect(before.missing).toEqual([]);
    expect(before.plans.map((p) => p.pillarLabels)).toEqual([[], []]);

    const { number } = await approve(id);
    expect(number).toMatch(/^LS\/CL\/[0-9A-F]{8}$/);

    const after = await service.getClearance(officer, id);
    const [first, second] = after.plans;
    expect(first.pillarLabels).toEqual([
      "PBSN0001",
      "PBSN0002",
      "PBSN0003",
      "PBSN0004",
    ]);
    expect(second.pillarLabels).toEqual([
      "PBSN0002",
      "PBSN0005",
      "PBSN0006",
      "PBSN0003",
    ]);
    expect(first.planNumber).toBe("ZL/D/SN/WE/1/3/1");
    expect(first.values).toEqual([
      { label: "Block Number", value: "3" },
      { label: "Plot Number", value: "1" },
    ]);
    expect(second.planNumber).toBe("ZL/D/SN/WE/2/3/2");
    // 600 sqm each, in the first band of the sample table.
    expect(after.fees).toEqual({ clearance: 200_000, charting: 60_000 });
    expect(after.can).toMatchObject({ edit: false, correctSurcon: true });
    expect(after.can.amend?.asks).toEqual({
      PLOT: ["Block Number", "Plot Number"],
      APARTMENT: ["Floor Number", "Unit Number"],
    });
    expect(first.nameOnPlan).toBe("Ada Owner");

    const report = await service.clearanceReport(1);
    expect(report.rows).toMatchObject([
      { number, plans: 2, areaSqm: 1200, allKnownPlans: 0 },
    ]);
    expect(report.rows[0].receipt?.fileName).toBe("RECEIPT.pdf");
    await expect(addPlan(id, 540100)).rejects.toThrow("already approved");
  });

  it("emails the surveyor the numbers and a link to the Result sheet, when an email was typed", async () => {
    process.env.JWT_SECRET = "a-test-secret-for-the-result-link";
    const withEmail = await service.createClearance(officer, {
      ...details(),
      surveyorName: "Sade Bello",
      surveyorEmail: "sade@dc.test.local",
    });
    await upload(officer, withEmail.id, "RECEIPT", undefined, "%PDF mail-1");
    const plan = await addPlan(withEmail.id, 540000, "1");
    await upload(
      officer,
      withEmail.id,
      "PDF",
      plan.id,
      "%PDF drawing\nNAME: Ada Owner"
    );
    await upload(officer, withEmail.id, "CAD", plan.id, "0\nSECTION");

    const { number } = await approve(withEmail.id);
    const sent = mails.findLast((m) => m.to === "sade@dc.test.local");
    expect(sent?.subject).toBe(`Clearance approved: ${number}`);
    expect(sent?.text).toContain("Hi Sade Bello,");
    expect(sent?.text).toContain("Plan 1: plan number ZL/D/SN/WE/1/3/1.");
    const link = sent!.text.match(/Download the Result sheet: (\S+)/)?.[1];
    expect(link).toContain(`/result/${withEmail.id}?t=`);

    const sheets = await import("@/ossg/server/services/resultSheetService");
    const token = new URL(link!).searchParams.get("t")!;
    const sheet = await sheets.publicResultSheet(withEmail.id, token);
    expect(sheet).toMatchObject({
      number,
      surveyorName: "Sade Bello",
      officerName: `${officer.firstName} ${officer.lastName}`,
    });
    expect(sheet.plans[0].pillarLabels).toHaveLength(4);
    await expect(
      sheets.publicResultSheet(withEmail.id, "0".repeat(64))
    ).rejects.toThrow(/not found/i);

    // No email typed: nobody is mailed, and a draft has no sheet at all.
    const before = mails.length;
    await approve(await draft("mail-2", 540100));
    expect(mails.length).toBe(before);
    const open = await service.createClearance(officer, details());
    await expect(
      sheets.publicResultSheet(
        open.id,
        (await import("@/ossg/server/resultLink")).resultToken(open.id)!
      )
    ).rejects.toThrow(/not found/i);
  });

  it("will not approve a draft that lacks something, or has changed", async () => {
    const { id } = await service.createClearance(officer, details());
    await expect(approve(id)).rejects.toThrow("Attach the receipt.");
    await upload(officer, id, "RECEIPT", undefined, "%PDF r");
    const plan = await addPlan(id, 540000);
    await expect(approve(id)).rejects.toThrow(
      "Plan 1 needs its PDF drawing and CAD file."
    );
    await upload(officer, id, "PDF", plan.id, "%PDF d");
    const stale = (await service.getClearance(officer, id)).version;
    await upload(officer, id, "CAD", plan.id, "0\nSECTION");
    await expect(approval.approveClearance(officer, id, stale)).rejects.toThrow(
      "changed"
    );
  });

  it("uses one receipt file for one Clearance only", async () => {
    const first = await draft("same-receipt", 540000);
    const { id } = await service.createClearance(officer, details());
    await expect(
      upload(officer, id, "RECEIPT", undefined, "%PDF same-receipt")
    ).rejects.toThrow("already attached");

    // A discarded draft gives its receipt back, and its files go.
    await service.discardClearance(officer, first);
    expect([...files.keys()].filter((k) => k.includes(first))).toEqual([]);
    await upload(officer, id, "RECEIPT", undefined, "%PDF same-receipt");
  });

  it("warns when every corner already has a number", async () => {
    await approve(await draft("r1", 540000));
    const preview = await service.previewPlan(officer, {
      crs: "EPSG:26331",
      coordinates: plot(540000),
      propertyType: "PLOT",
    });
    expect(preview.warnings).toHaveLength(1);
    expect(preview.asks).toEqual(["Block Number", "Plot Number"]);

    await approve(await draft("r2", 540000));
    const report = await service.clearanceReport(1);
    expect(report.rows.map((r) => r.allKnownPlans).sort()).toEqual([0, 1]);
    expect(await prisma.ossgPillar.count()).toBe(4);
  });

  it("leaves no gap when an approval fails", async () => {
    await prisma.ossgAdminArea.updateMany({
      where: { level: "LGA" },
      data: { abbreviation: null },
    });
    const id = await draft("r1", 540000);
    await expect(approve(id)).rejects.toThrow("no abbreviation");
    expect(await prisma.ossgPillar.count()).toBe(0);
    expect((await service.getClearance(officer, id)).status).toBe("DRAFT");

    await prisma.ossgAdminArea.updateMany({
      where: { level: "LGA" },
      data: { abbreviation: "WE" },
    });
    await approve(id);
    const [plan] = (await service.getClearance(officer, id)).plans;
    expect(plan.pillarLabels[0]).toBe("PBSN0001");
    expect(plan.planNumber).toBe("ZL/D/SN/WE/1/3/1");
  });

  it("moves later plans up when one is removed", async () => {
    const id = await draft("r1", 540000, 540100, 540200);
    const { plans } = await service.getClearance(officer, id);
    await service.removePlan(officer, id, plans[0].id);
    const left = (await service.getClearance(officer, id)).plans;
    expect(left.map((p) => [p.position, p.id])).toEqual([
      [1, plans[1].id],
      [2, plans[2].id],
    ]);
  });

  it("keeps a draft to its officer, and lets approved ones be read", async () => {
    const id = await draft("r1", 540000);
    await expect(service.getClearance(other, id)).rejects.toThrow();
    expect((await service.listClearances(other, 1)).total).toBe(0);
    await approve(id);
    expect((await service.getClearance(other, id)).can).toMatchObject({
      edit: false,
      correctSurcon: false,
    });
    await expect(
      service.correctSurcon(other, id, "SURCON_FIXED")
    ).rejects.toThrow("Only the officer");
    await service.correctSurcon(officer, id, "SURCON_FIXED");
    const entry = await prisma.ossgAuditLog.findFirstOrThrow({
      where: { action: "CLEARANCE_SURCON_CORRECTED" },
    });
    expect(entry.before).toEqual({ surconNumber: SURCON });
    expect(entry.after).toEqual({ surconNumber: "SURCON_FIXED" });
  });

  it("finds a surveyor by SURCON number and logs each look", async () => {
    await expect(
      service.lookupSurveyor(officer, SURCON.toLowerCase())
    ).resolves.toEqual({
      name: "Sade Bello",
      email: "surveyor@dc.test.local",
      company: "Bello Surveys",
      phone: null,
    });
    // "_" must not stand for any character.
    await expect(
      service.lookupSurveyor(officer, "SURCON_DC7a_")
    ).resolves.toBeNull();
    expect(
      await prisma.ossgAuditLog.count({ where: { action: "SURCON_LOOKUP" } })
    ).toBe(2);
  });

  it("reads the name from the PDF, never replaces it, and asks for it when the PDF cannot be read", async () => {
    const amend = await import("@/ossg/server/services/clearanceAmend");
    const { id } = await service.createClearance(officer, details());
    await upload(officer, id, "RECEIPT", undefined, "%PDF name-1");
    const plan = await addPlan(id, 540000);
    await upload(officer, id, "CAD", plan.id, "0\nSECTION");

    // A drawing that cannot be read leaves the name empty and stops approval.
    await upload(officer, id, "PDF", plan.id, "%PDF scan");
    let view = await service.getClearance(officer, id);
    expect(view.plans[0].nameOnPlan).toBe("");
    expect(view.missing).toEqual([
      "Plan 1 needs the name on the plan. It is read from the PDF; type it if the PDF could not be read.",
    ]);
    await expect(approve(id)).rejects.toThrow("needs the name on the plan");

    // Typed by the officer, then a newer readable drawing does not replace it.
    await expect(
      amend.setPlanName(officer, id, plan.id, "  ")
    ).rejects.toThrow();
    await amend.setPlanName(officer, id, plan.id, "  Bola   Ade ");
    await upload(officer, id, "PDF", plan.id, "%PDF read\nNAME: Someone Else");
    view = await service.getClearance(officer, id);
    expect(view.plans[0].nameOnPlan).toBe("Bola Ade");
    expect(view.missing).toEqual([]);
    await expect(
      amend.setPlanName(other, id, plan.id, "Not mine")
    ).rejects.toThrow();

    await approve(id);
    // Decided: the name is changed through "Change this plan" only.
    await expect(
      amend.setPlanName(officer, id, plan.id, "Late")
    ).rejects.toThrow("decided");
  });

  describe("changing an approved plan", () => {
    let amend: typeof import("@/ossg/server/services/clearanceAmend");
    beforeAll(async () => {
      amend = await import("@/ossg/server/services/clearanceAmend");
    });

    /** The corners of a four-corner plot starting at `easting`, shifted `by` metres. */
    const corners = (...points: [number, number][]) =>
      "easting,northing\n" + points.map(([e, n]) => `${e},${n}`).join("\n");

    const input = async (id: string, change: Record<string, unknown> = {}) => ({
      version: (await service.getClearance(officer, id)).version,
      propertyType: "PLOT" as const,
      values: { "Block Number": "3", "Plot Number": "1" },
      nameOnPlan: "Ada Owner",
      ...change,
    });

    const pillar = (label: string) =>
      prisma.ossgPillar.findFirstOrThrow({ where: { label } });

    it("keeps every pillar number when the coordinates change and the corners stay four", async () => {
      const id = await draft("am-1", 540000);
      await approve(id);
      const before = (await service.getClearance(officer, id)).plans[0];
      expect(before.pillarLabels).toEqual([
        "PBSN0001",
        "PBSN0002",
        "PBSN0003",
        "PBSN0004",
      ]);

      const result = await amend.amendPlan(
        officer,
        id,
        before.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540005, 720005],
            [540025, 720005],
            [540025, 720035],
            [540005, 720035]
          ),
        })
      );
      expect(result.corners.map((c) => c.change)).toEqual([
        { kind: "moved", label: "PBSN0001" },
        { kind: "moved", label: "PBSN0002" },
        { kind: "moved", label: "PBSN0003" },
        { kind: "moved", label: "PBSN0004" },
      ]);
      expect(result.unused).toEqual([]);

      const after = (await service.getClearance(officer, id)).plans[0];
      expect(after.pillarLabels).toEqual(before.pillarLabels);
      expect(after.planNumber).toBe(before.planNumber);
      expect(after.corners[0]).toEqual({ easting: 540005, northing: 720005 });
      const moved = await pillar("PBSN0001");
      expect([moved.easting, moved.northing]).toEqual([540005, 720005]);
      // No number was used up by the change.
      expect(await prisma.ossgPillar.count()).toBe(4);
      const entry = await prisma.ossgAuditLog.findFirstOrThrow({
        where: { action: "CLEARANCE_PLAN_AMENDED" },
      });
      expect(entry.after).toMatchObject({ planNumber: before.planNumber });
    });

    it("leaves the extra numbers unused when corners are removed, and never gives them again", async () => {
      const id = await draft("am-2", 540000);
      await approve(id);
      const plan = (await service.getClearance(officer, id)).plans[0];

      const result = await amend.amendPlan(
        officer,
        id,
        plan.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540000, 720000],
            [540020, 720000],
            [540010, 720030]
          ),
        })
      );
      expect(result.unused).toEqual(["PBSN0004"]);
      expect(result.notices[0]).toMatch(/1 fewer corner/);
      const after = (await service.getClearance(officer, id)).plans[0];
      expect(after.pillarLabels).toEqual(["PBSN0001", "PBSN0002", "PBSN0003"]);
      // Stays in the register, standing on no plan.
      const spare = await pillar("PBSN0004");
      expect(spare.freedAt).toBeNull();
      expect(
        await prisma.ossgPillarUse.count({ where: { pillarId: spare.id } })
      ).toBe(0);

      // The next plan elsewhere takes the next new number, not the spare one.
      await approve(await draft("am-2b", 540500));
      const next = (await service.listClearances(officer, 1)).rows.length;
      expect(next).toBe(2);
      expect(await prisma.ossgPillar.count()).toBe(8);
      expect((await pillar("PBSN0005")).easting).toBe(540500);
    });

    it("gives new numbers only for the extra corners when corners are added", async () => {
      const id = await draft("am-3", 540000);
      await approve(id);
      const plan = (await service.getClearance(officer, id)).plans[0];

      const result = await amend.amendPlan(
        officer,
        id,
        plan.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540000, 720000],
            [540020, 720000],
            [540020, 720030],
            [540010, 720040],
            [540000, 720030]
          ),
        })
      );
      // The fifth corner stands where the old fourth pillar is.
      expect(result.corners.map((c) => c.change.kind)).toEqual([
        "kept",
        "kept",
        "kept",
        "new",
        "registered",
      ]);
      const after = (await service.getClearance(officer, id)).plans[0];
      expect(after.pillarLabels.slice(0, 3)).toEqual([
        "PBSN0001",
        "PBSN0002",
        "PBSN0003",
      ]);
      expect(new Set(after.pillarLabels).size).toBe(5);
      expect(after.pillarLabels).toContain("PBSN0004");
      expect(after.pillarLabels).toContain("PBSN0005");
      expect(result.notices[0]).toMatch(/1 more corner/);
    });

    it("never moves a pillar another plan stands on", async () => {
      // Side by side: the second and third pillars are shared.
      const id = await draft("am-4", 540000, 540020);
      await approve(id);
      const [first, second] = (await service.getClearance(officer, id)).plans;
      const sharedBefore = await pillar("PBSN0002");

      await amend.amendPlan(
        officer,
        id,
        first.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540200, 720000],
            [540220, 720000],
            [540220, 720030],
            [540200, 720030]
          ),
        })
      );
      const now = await service.getClearance(officer, id);
      // The corners the plans shared get numbers of their own; the other plan keeps its own.
      expect(now.plans[1].pillarLabels).toEqual(second.pillarLabels);
      const shared = await pillar("PBSN0002");
      expect([shared.easting, shared.northing]).toEqual([
        sharedBefore.easting,
        sharedBefore.northing,
      ]);
      expect(now.plans[0].pillarLabels[0]).toBe("PBSN0001");
      expect(now.plans[0].pillarLabels[3]).toBe("PBSN0004");
      expect(now.plans[0].pillarLabels[1]).not.toBe("PBSN0002");
      expect(now.plans[0].pillarLabels[2]).not.toBe("PBSN0003");
      expect(new Set(now.plans[0].pillarLabels).size).toBe(4);
    });

    it("writes only the parts of the plan number that depend on the change, keeping the counter", async () => {
      const id = await draft("am-5", 540000);
      await approve(id);
      const plan = (await service.getClearance(officer, id)).plans[0];
      expect(plan.planNumber).toBe("ZL/D/SN/WE/1/3/1");

      await amend.amendPlan(
        officer,
        id,
        plan.id,
        await input(id, {
          propertyType: "APARTMENT",
          values: { "Floor Number": "2", "Unit Number": "5" },
        })
      );
      let after = (await service.getClearance(officer, id)).plans[0];
      expect(after.propertyType).toBe("APARTMENT");
      expect(after.planNumber).toBe("ZL/D/SN/WE/1/2/5");
      expect(after.values).toEqual([
        { label: "Floor Number", value: "2" },
        { label: "Unit Number", value: "5" },
      ]);
      // The corners and their numbers were not touched.
      expect(after.pillarLabels).toEqual(plan.pillarLabels);
      expect(after.corners).toEqual(plan.corners);
      const number = await prisma.ossgPlanNumber.findFirstOrThrow({
        where: { planRef: plan.id },
      });
      expect(number).toMatchObject({ counter: 1, number: "ZL/D/SN/WE/1/2/5" });

      // A name change alone leaves the numbers as they are.
      await amend.amendPlan(
        officer,
        id,
        plan.id,
        await input(id, {
          propertyType: "APARTMENT",
          values: { "Floor Number": "2", "Unit Number": "5" },
          nameOnPlan: "Corrected Name",
        })
      );
      after = (await service.getClearance(officer, id)).plans[0];
      expect(after.nameOnPlan).toBe("Corrected Name");
      expect(after.planNumber).toBe("ZL/D/SN/WE/1/2/5");
      expect(
        await prisma.ossgAuditLog.count({
          where: { action: "PLAN_NUMBER_AMENDED" },
        })
      ).toBe(1);
    });

    it("works out a change without saving it, and asks for a pick when two numbers match", async () => {
      const id = await draft("am-6", 540000);
      await approve(id);
      const plan = (await service.getClearance(officer, id)).plans[0];
      const before = await service.getClearance(officer, id);
      const counters = await prisma.ossgNumberCounter.findMany({
        orderBy: { kind: "asc" },
      });

      const shown = await amend.previewAmend(
        officer,
        id,
        plan.id,
        await input(id, {
          propertyType: "APARTMENT",
          values: { "Floor Number": "9", "Unit Number": "9" },
          crs: "EPSG:26331",
          coordinates: corners(
            [540000, 720000],
            [540020, 720000],
            [540020, 720030],
            [540010, 720040],
            [540000, 720030]
          ),
        })
      );
      expect(shown.planNumber).toEqual({
        before: "ZL/D/SN/WE/1/3/1",
        after: "ZL/D/SN/WE/1/9/9",
      });
      expect(shown.corners[3].change.kind).toBe("new");
      // Nothing was saved, used or numbered.
      expect(await service.getClearance(officer, id)).toEqual(before);
      expect(
        await prisma.ossgNumberCounter.findMany({ orderBy: { kind: "asc" } })
      ).toEqual(counters);
      expect(await prisma.ossgPillar.count()).toBe(4);

      // Two registered pillars close together: the officer picks one.
      const spare = await prisma.ossgPillar.create({
        data: {
          stateId: (
            await prisma.ossgAdminArea.findFirstOrThrow({
              where: { level: "STATE" },
            })
          ).id,
          series: "CLEARANCE",
          counter: 90,
          label: "PBSN0090",
          crs: "EPSG:26331",
          easting: 540100.1,
          northing: 720100,
        },
      });
      const twin = await prisma.ossgPillar.create({
        data: {
          ...{
            stateId: spare.stateId,
            series: "CLEARANCE" as const,
            crs: "EPSG:26331",
          },
          counter: 91,
          label: "PBSN0091",
          easting: 540100.2,
          northing: 720100,
        },
      });
      const ask = await amend.previewAmend(
        officer,
        id,
        plan.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540100.15, 720100],
            [540120, 720100],
            [540120, 720130],
            [540100, 720130]
          ),
        })
      );
      expect(ask.corners[0].change).toMatchObject({ kind: "ambiguous" });
      expect(ask.notices[0]).toMatch(/Pick/);
      await expect(
        amend.amendPlan(
          officer,
          id,
          plan.id,
          await input(id, {
            crs: "EPSG:26331",
            coordinates: corners(
              [540100.15, 720100],
              [540120, 720100],
              [540120, 720130],
              [540100, 720130]
            ),
          })
        )
      ).rejects.toThrow("Pick one");
      // Picking one is accepted.
      await amend.amendPlan(
        officer,
        id,
        plan.id,
        await input(id, {
          crs: "EPSG:26331",
          coordinates: corners(
            [540100.15, 720100],
            [540120, 720100],
            [540120, 720130],
            [540100, 720130]
          ),
          picks: { "0": twin.id },
        })
      );
      expect(
        (await service.getClearance(officer, id)).plans[0].pillarLabels[0]
      ).toBe("PBSN0091");
    });

    it("needs a name, the current version and a Clearance Officer", async () => {
      const id = await draft("am-7", 540000);
      await approve(id);
      const plan = (await service.getClearance(officer, id)).plans[0];

      await expect(
        amend.amendPlan(
          officer,
          id,
          plan.id,
          await input(id, { nameOnPlan: " " })
        )
      ).rejects.toThrow("name");
      const stale = await input(id);
      await amend.amendPlan(officer, id, plan.id, {
        ...stale,
        nameOnPlan: "First",
      });
      await expect(
        amend.amendPlan(officer, id, plan.id, {
          ...stale,
          nameOnPlan: "Second",
        })
      ).rejects.toThrow("changed");

      // A draft cannot be changed this way, and neither by an officer without the role.
      const draftId = await draft("am-7b", 540300);
      const draftPlan = (await service.getClearance(officer, draftId)).plans[0];
      await expect(
        amend.amendPlan(officer, draftId, draftPlan.id, await input(draftId))
      ).rejects.toThrow("approved");
      const clerk = { ...other, roles: [] as never[], directRoute: false };
      await expect(
        amend.amendPlan(clerk, id, plan.id, await input(id))
      ).rejects.toThrow();
    });
  });
});
