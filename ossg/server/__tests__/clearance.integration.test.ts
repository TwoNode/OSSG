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
      await upload(officer, id, "PDF", plan.id, "%PDF drawing");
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
    expect(after.can).toEqual({ edit: false, correctSurcon: true });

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
    await upload(officer, withEmail.id, "PDF", plan.id, "%PDF drawing");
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
    expect((await service.getClearance(other, id)).can).toEqual({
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
});
