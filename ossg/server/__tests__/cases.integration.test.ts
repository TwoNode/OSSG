/**
 * Regularization at the Zonal Officer, against a real database with PostGIS. It
 * EMPTIES Ossg tables, so it runs only against a database on this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signedDateText } from "@/ossg/domain/signing";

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
  signDownload: async (key: string, _name: string, inline?: boolean) =>
    `https://storage.test/${key}?signed${inline ? "&inline" : ""}`,
  fileSize: async (key: string) => files.get(key)?.length ?? null,
  readFile: async (key: string) => files.get(key)!,
  writeFile: async (key: string, bytes: Buffer) => void files.set(key, bytes),
  removeFile: async (key: string) => void files.delete(key),
}));

/** Two made-up LGAs side by side, divided at this easting. */
const EDGE = 540100;

describe.skipIf(!url)("OSSG Regularization, Zonal Officer", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let cases: typeof import("@/ossg/server/services/caseService");
  let documents: typeof import("@/ossg/server/services/documentService");
  let submission: typeof import("@/ossg/server/services/stageService");
  let signing: typeof import("@/ossg/server/services/signingService");
  let signatures: typeof import("@/ossg/server/services/signatureService");
  let settings: typeof import("@/ossg/server/services/settingsService");
  let maps: typeof import("@/ossg/server/services/mapService");
  let waiting: typeof import("@/ossg/server/services/waitingService");

  type Actor = Parameters<typeof cases.createCase>[0];
  let north: Actor;
  let south: Actor;

  const officer = async (
    name: string,
    lga: string | null,
    role: Actor["roles"][number] = "ZONAL_OFFICER"
  ): Promise<Actor> => {
    const area = lga
      ? await prisma.ossgAdminArea.findFirstOrThrow({ where: { name: lga } })
      : null;
    const row = await prisma.ossgOfficer.create({
      data: {
        email: `${name}@test.local`,
        firstName: name,
        lastName: "Officer",
        roles: { create: { role } },
        areas: area ? { create: { role, areaId: area.id } } : undefined,
      },
    });
    return { ...row, roles: [role] };
  };

  /** A rectangle as CSV text. */
  const plot = (easting: number, northing: number, width = 20, height = 30) =>
    [
      "easting,northing",
      `${easting},${northing}`,
      `${easting + width},${northing}`,
      `${easting + width},${northing + height}`,
      `${easting},${northing + height}`,
    ].join("\n");

  const create = (actor: Actor, coordinates: string) =>
    cases.createCase(actor, {
      crs: "EPSG:26331",
      coordinates,
      nameOnPlan: "A. Client",
    });

  const labels = (saved: { pillars: { label: string }[] }) =>
    saved.pillars.map((p) => p.label);

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    cases = await import("@/ossg/server/services/caseService");
    documents = await import("@/ossg/server/services/documentService");
    submission = await import("@/ossg/server/services/stageService");
    signing = await import("@/ossg/server/services/signingService");
    signatures = await import("@/ossg/server/services/signatureService");
    settings = await import("@/ossg/server/services/settingsService");
    maps = await import("@/ossg/server/services/mapService");
    waiting = await import("@/ossg/server/services/waitingService");
    const { utmToLonLat } = await import("@/lib/geo/crs");

    await prisma.$executeRawUnsafe(
      `DELETE FROM "nigeria_ward_admin_boundaries" WHERE statename = 'Zoneland'`
    );
    for (const [lga, west, east] of [
      ["West", EDGE - 1000, EDGE],
      ["East", EDGE, EDGE + 1000],
    ] as const) {
      const ring = [
        [west, 719000],
        [east, 719000],
        [east, 721000],
        [west, 721000],
        [west, 719000],
      ].map(([e, n]) => utmToLonLat(e, n));
      await prisma.$executeRawUnsafe(
        `INSERT INTO "nigeria_ward_admin_boundaries" (statename, lganame, wardname, geom)
         VALUES ('Zoneland', '${lga}', '${lga} 1', ST_SetSRID(ST_GeomFromGeoJSON($1), 4326))`,
        JSON.stringify({ type: "Polygon", coordinates: [ring] })
      );
    }
  });

  beforeEach(async () => {
    files.clear();
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgAdminArea", "OssgSetting", "OssgAuditLog", "OssgCase", "OssgPillar", "OssgPillarUse", "OssgPlanNumber", "OssgNumberCounter", "OssgSignature", "OssgSignedDocument" CASCADE`
    );
    const state = await prisma.ossgAdminArea.create({
      data: {
        level: "STATE",
        name: "Zoneland",
        key: "STATE:zoneland",
        stateId: "pending",
        abbreviation: "ZL",
      },
    });
    await prisma.ossgAdminArea.update({
      where: { id: state.id },
      data: { stateId: state.id },
    });
    for (const [name, abbreviation] of [
      ["West", "WST"],
      ["East", "EST"],
    ]) {
      const key = `STATE:zoneland|LGA:${name.toLowerCase()}`;
      const lga = await prisma.ossgAdminArea.create({
        data: {
          level: "LGA",
          name,
          key,
          stateId: state.id,
          parentId: state.id,
          abbreviation,
        },
      });
      await prisma.ossgAdminArea.create({
        data: {
          level: "WARD",
          name: `${name} 1`,
          key: `${key}|WARD:${name.toLowerCase()} 1`,
          stateId: state.id,
          parentId: lga.id,
        },
      });
    }
    north = await officer("North", "West");
    south = await officer("South", "East");
  });

  it("numbers the corners and gives a plan number when it is created", async () => {
    const saved = await create(north, plot(540000, 720000));
    expect(labels(saved)).toEqual([
      "PBRG0001",
      "PBRG0002",
      "PBRG0003",
      "PBRG0004",
    ]);
    expect(saved.planNumber).toBe("ZL/WST/1");
    const detail = await cases.getCase(north, saved.id);
    expect(detail.areaSqm).toBe(600);
    expect(detail.stage).toBe("ZONAL");
    expect(detail.can.changeCoordinates).toBe(true);
  });

  it("puts a plot across the edge in the area that holds most of it", async () => {
    // 5 m in the west, 15 m in the east.
    const across = plot(EDGE - 5, 720000);
    await expect(create(north, across)).rejects.toThrow(/not in your area/);
    expect((await create(south, across)).planNumber).toBe("ZL/EST/1");
  });

  it("refuses another officer's area and uses no number", async () => {
    await expect(create(south, plot(540000, 720000))).rejects.toThrow(
      /not in your area/
    );
    expect(await prisma.ossgCase.count()).toBe(0);
    expect(await prisma.ossgPillar.count()).toBe(0);
    expect((await create(north, plot(540000, 720000))).planNumber).toBe(
      "ZL/WST/1"
    );
  });

  it("refuses coordinates outside every boundary", async () => {
    await expect(create(north, plot(600000, 800000))).rejects.toThrow(
      /outside every boundary/
    );
  });

  it("shows what numbering would do without doing it", async () => {
    await create(north, plot(540000, 720000));
    const preview = await cases.previewCase(north, {
      crs: "EPSG:26331",
      // The neighbouring plot shares a side.
      coordinates: plot(540020, 720000),
    });
    expect(preview.corners.map((c) => c.match.kind)).toEqual([
      "registered",
      "new",
      "new",
      "registered",
    ]);
    expect(preview.yours).toBe(true);
    expect(await prisma.ossgPillar.count()).toBe(4);
  });

  it("leaves out a repeated corner, says so, and saves the shape without it", async () => {
    // The first corner typed twice to close the ring: refused before.
    const typed = `${plot(540000, 720000)}\n540000,720000\n540000,720000`;
    const preview = await cases.previewCase(north, {
      crs: "EPSG:26331",
      coordinates: typed,
    });
    expect(preview.corners).toHaveLength(4);
    expect(preview.warnings).toEqual([
      "Line 7 repeats the corner before it, so it was left out.",
    ]);

    const saved = await create(north, typed);
    expect(labels(saved)).toHaveLength(4);
    expect(await prisma.ossgPillar.count()).toBe(4);
  });

  it("keeps matching numbers and the plan number when the shape changes", async () => {
    const saved = await create(north, plot(540000, 720000));
    const changed = await cases.changeCoordinates(north, saved.id, {
      crs: "EPSG:26331",
      // Shorter: two corners stay, two move.
      coordinates: plot(540000, 720000, 20, 20),
      version: 1,
    });
    expect(labels(changed).slice(0, 2)).toEqual(["PBRG0001", "PBRG0002"]);
    expect(changed.freed).toEqual(["PBRG0003", "PBRG0004"]);
    expect(changed.planNumber).toBe(saved.planNumber);

    await expect(
      cases.changeCoordinates(north, saved.id, {
        crs: "EPSG:26331",
        coordinates: plot(540000, 720000),
        version: 1,
      })
    ).rejects.toThrow(/Someone else/);
  });

  it("queues a plan for the officer of its area only", async () => {
    await create(north, plot(540000, 720000));
    expect((await cases.listCases(north, "waiting", 1)).total).toBe(1);
    expect((await cases.listCases(south, "waiting", 1)).total).toBe(0);
    expect((await cases.listCases(south, "all", 1)).total).toBe(1);
  });

  it("counts what waits for an officer, the same figure as the list", async () => {
    await create(north, plot(540000, 720000));
    const none = { regularization: 0, revocation: 0, clearanceApplications: 0 };
    expect(await waiting.waitingCounts(north)).toEqual({
      ...none,
      regularization: 1,
    });
    expect((await cases.listCases(north, "waiting", 1)).total).toBe(1);
    // Another area, and an officer of no service, have nothing waiting.
    expect(await waiting.waitingCounts(south)).toEqual(none);
    const nobody = await officer("Nobody", null, "CLEARANCE_CHARTING");
    expect(await waiting.waitingCounts(nobody)).toEqual(none);
  });

  /** A drawing of the 20 m by 30 m plot at (540000, 720000), made as CAD would: with text. */
  const drawing = async (lines: string[], owner?: string) => {
    const { PDFDocument } = await import("@napi-rs/canvas");
    const pdf = new PDFDocument();
    const page = pdf.beginPage(600, 800);
    page.font = "12px sans-serif";
    lines.forEach((line, i) => page.fillText(line, 40, 40 + i * 24));
    // The Office's drawings: the owner on a line of their own, in larger type,
    // just under the PLAN NO line.
    if (owner) {
      page.font = "16px sans-serif";
      page.fillText(owner, 60, 54);
    }
    pdf.endPage();
    return pdf.close();
  };
  const good = (planNumber: string, pillars: string[]) => [
    `PLAN NO ${planNumber}`,
    "540000.000mE",
    "720000.000mN",
    "90\u00b0 00' 20.00 m",
    "0\u00b0 00' 30.00 m",
    "270\u00b0 00' 20.00 m",
    "180\u00b0 00' 30.00 m",
    "AREA: 600.000 SQ.M",
    ...pillars,
  ];

  const upload = async (
    actor: Actor,
    caseId: string,
    kind: "PDF" | "CAD",
    bytes: Buffer
  ) => {
    const fileName = kind === "PDF" ? "plan.pdf" : "plan.dxf";
    const { uploadKey } = await documents.startUpload(actor, caseId, {
      kind,
      fileName,
      size: bytes.length,
    });
    files.set(uploadKey, bytes);
    return documents.finishUpload(actor, caseId, { kind, fileName, uploadKey });
  };

  const prepared = async () => {
    const saved = await create(north, plot(540000, 720000));
    await upload(north, saved.id, "CAD", Buffer.from("0\nSECTION"));
    return saved;
  };

  it("passes a drawing that carries the plan and sends it on", async () => {
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    const before = await cases.getCase(north, saved.id);
    expect(before.verification?.problems).toEqual([]);
    expect(before.verification?.status).toBe("PASSED");

    const sent = await submission.submitPlan(north, saved.id, before.version);
    expect(sent).toMatchObject({ sent: true, nobodyAssigned: true });
    const after = await cases.getCase(north, saved.id);
    expect(after.stage).toBe("ZSO");
    expect(after.verification?.current).toBe(true);
    expect(after.can).toEqual({
      changeCoordinates: false,
      changePlanNumber: false,
      changeName: false,
      upload: false,
      submit: false,
      approve: false,
      sign: false,
      returnTo: [],
    });
    await expect(
      upload(north, saved.id, "CAD", Buffer.from("x"))
    ).rejects.toThrow(/not with you/);
  });

  it("holds back a drawing that does not carry the numbers", async () => {
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good("ZL/WST/99", labels(saved).slice(1)))
    );
    const sent = await submission.submitPlan(north, saved.id, 1);
    expect(sent.sent).toBe(false);
    expect(sent.verification.problems.join(" ")).toMatch(/ZL\/WST\/1 is not/);
    expect(sent.verification.problems.join(" ")).toMatch(/PBRG0001/);
    expect((await cases.getCase(north, saved.id)).stage).toBe("ZONAL");
  });

  it("lets a drawing with no text through for a person to check", async () => {
    const saved = await prepared();
    await upload(north, saved.id, "PDF", await drawing([]));
    const sent = await submission.submitPlan(north, saved.id, 1);
    expect(sent).toMatchObject({
      sent: true,
      verification: { status: "NEEDS_REVIEW" },
    });
  });

  it("asks for both files, refuses false ones and keeps every version", async () => {
    const saved = await create(north, plot(540000, 720000));
    await expect(submission.submitPlan(north, saved.id, 1)).rejects.toThrow(
      /Upload the CAD/
    );
    await expect(
      upload(north, saved.id, "PDF", Buffer.from("<html>"))
    ).rejects.toThrow(/not a real .pdf/);
    await expect(
      documents.finishUpload(north, saved.id, {
        kind: "PDF",
        fileName: "plan.pdf",
        uploadKey: "surfboard/someone/pdf/theirs.pdf",
      })
    ).rejects.toThrow(/does not belong/);
    await expect(
      upload(south, saved.id, "CAD", Buffer.from("x"))
    ).rejects.toThrow(/not with you/);

    await upload(north, saved.id, "CAD", Buffer.from("one"));
    await upload(north, saved.id, "CAD", Buffer.from("two"));
    const detail = await cases.getCase(north, saved.id);
    expect(detail.documents.map((d) => d.version)).toEqual([2, 1]);
    // Only the kept copies remain; nothing waits under a key a link was given for.
    expect([...files.keys()].filter((k) => k.includes("incoming"))).toEqual([]);
  });

  /** A plan with a passing drawing, sent to an examiner who is assigned. */
  const atExamination = async () => {
    const zso = await officer("Zso", "West", "ZONAL_SURVEY_OFFICER");
    const examiner = await officer("Exam", "West", "EXAMINATION_OFFICER");
    const general = await officer("General", null, "SURVEYOR_GENERAL");
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    await submission.submitPlan(north, saved.id, 1);
    // Zonal Officer, then the ZSO, then the Examination Officer.
    await submission.approvePlan(zso, saved.id, await version(saved.id));
    return { id: saved.id, saved, examiner, general, zso };
  };

  const titles = async (actor: Actor) =>
    (
      await prisma.ossgNotification.findMany({
        where: { officerId: actor.id },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      })
    ).map((n) => n.title);

  const version = async (id: string) =>
    (await prisma.ossgCase.findUniqueOrThrow({ where: { id } })).version;

  it("gives each list row what its buttons need", async () => {
    const saved = await prepared();
    // Before it is sent: the Zonal Officer's own, with a CAD file and no PDF yet.
    let row = (await cases.listCases(north, "waiting", 1)).rows[0];
    expect(row).toMatchObject({
      id: saved.id,
      pdfId: null,
      verification: null,
      signedCopy: false,
      can: { submit: true, approve: false },
      next: "ZSO",
    });
    expect(row.cadId).toBeTruthy();

    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    row = (await cases.listCases(north, "waiting", 1)).rows[0];
    expect(row.pdfId).toBeTruthy();
    expect(row.verification).toMatchObject({ status: "PASSED", current: true });
    expect(row.version).toBe(await version(saved.id));

    // Sent on: the examiner has it, with approval to give; the Zonal Officer's
    // "All plans" row has no buttons that change anything.
    const examiner = await officer("Zso", "West", "ZONAL_SURVEY_OFFICER");
    await submission.submitPlan(north, saved.id, row.version);
    const theirs = (await cases.listCases(examiner, "waiting", 1)).rows[0];
    expect(theirs).toMatchObject({
      id: saved.id,
      can: { submit: false, approve: true },
      next: "EXAMINATION",
      signedCopy: false,
    });
    expect((await cases.listCases(north, "waiting", 1)).total).toBe(0);
    expect((await cases.listCases(north, "all", 1)).rows[0].can).toEqual({
      submit: false,
      approve: false,
    });
    expect((await cases.listCases(examiner, "all", 1)).rows[0].can).toEqual({
      submit: false,
      approve: false,
    });
  });

  it("keeps what the check found, leg by leg, with the plan", async () => {
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    const { verification } = await cases.getCase(north, saved.id);
    const details = verification!.details!;
    expect(details.legs).toHaveLength(4);
    expect(details.legs.every((l) => l.accepted && l.confidence > 90)).toBe(
      true
    );
    expect(details.legs[0]).toMatchObject({
      from: labels(saved)[0],
      to: labels(saved)[1],
      distance: 20,
    });
    expect(details.reference).toMatchObject({
      easting: 540000,
      northing: 720000,
      residual: 0,
    });
    expect(details.corners.map((c) => c.label)).toEqual(labels(saved));
    expect(details.area).toEqual({
      computed: 600,
      written: 600,
      matches: true,
    });

    // A check made before this was kept still reads, without the detail.
    const { Prisma } = await import("@/ossg/host/db");
    await prisma.ossgVerification.updateMany({
      data: { details: Prisma.DbNull },
    });
    expect((await cases.getCase(north, saved.id)).verification).toMatchObject({
      status: "PASSED",
      details: null,
    });
  });

  it("opens a PDF in the browser only when asked to", async () => {
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    const pdf = (await cases.getCase(north, saved.id)).documents.find(
      (d) => d.kind === "PDF"
    )!;
    expect((await documents.downloadLink(north, saved.id, pdf.id)).url).toMatch(
      /\?signed$/
    );
    expect(
      (await documents.downloadLink(north, saved.id, pdf.id, true)).url
    ).toMatch(/&inline$/);
  });

  it("gives a ZSO the plans of the areas assigned to them, and asks nobody else", async () => {
    // "West" has the plan's area; "East" is another LGA.
    const other = await officer("ZsoElsewhere", "East", "ZONAL_SURVEY_OFFICER");
    const zso = await officer("ZsoWest", "West", "ZONAL_SURVEY_OFFICER");
    const saved = await prepared();
    await upload(
      north,
      saved.id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    const sent = await submission.submitPlan(north, saved.id, 1);
    expect(sent).toMatchObject({ sent: true, nobodyAssigned: false });

    expect((await cases.listCases(zso, "waiting", 1)).total).toBe(1);
    expect((await cases.listCases(other, "waiting", 1)).total).toBe(0);
    expect((await cases.getCase(zso, saved.id)).can).toMatchObject({
      upload: true,
      approve: true,
      returnTo: ["ZONAL"],
    });
    // The other ZSO may read it (the plan is in the service) but not act on it.
    expect((await cases.getCase(other, saved.id)).can).toMatchObject({
      upload: false,
      approve: false,
      returnTo: [],
    });
    expect(await titles(zso)).toEqual(["A plan is waiting for you"]);
    expect(await titles(other)).toEqual([]);
  });

  it("approves to the Surveyor General, who may return to either stage", async () => {
    const { id, examiner, general } = await atExamination();
    expect((await cases.listCases(examiner, "waiting", 1)).total).toBe(1);
    expect((await cases.getCase(examiner, id)).can).toMatchObject({
      upload: true,
      approve: true,
      returnTo: ["ZSO"],
    });

    const approved = await submission.approvePlan(
      examiner,
      id,
      await version(id)
    );
    expect(approved).toMatchObject({ sent: true, nobodyAssigned: false });
    expect((await cases.getCase(general, id)).can).toMatchObject({
      approve: false,
      upload: false,
      returnTo: ["ZONAL", "ZSO", "EXAMINATION"],
    });
    expect(await titles(general)).toEqual(["A plan is waiting for you"]);

    await submission.returnCase(general, id, {
      version: await version(id),
      to: "EXAMINATION",
      comment: "The scale is missing.",
    });
    const back = await cases.getCase(examiner, id);
    expect(back).toMatchObject({ stage: "EXAMINATION", returned: true });
    expect(back.events[0]).toMatchObject({
      action: "RETURNED",
      comment: "The scale is missing.",
    });
    expect(await titles(examiner)).toEqual([
      "A plan is waiting for you",
      "A plan was returned to you",
    ]);
  });

  it("shows the Surveyor General only the latest file of each kind", async () => {
    const { id, saved, examiner, general } = await atExamination();
    // A second PDF and a second CAD file: the officers keep seeing every version.
    await upload(
      examiner,
      id,
      "PDF",
      await drawing(good(saved.planNumber!, labels(saved)))
    );
    await upload(examiner, id, "CAD", Buffer.from("0\nSECTION again"));
    const seenByExaminer = (await cases.getCase(examiner, id)).documents;
    expect(seenByExaminer.map((d) => `${d.kind} v${d.version}`)).toEqual([
      "PDF v2",
      "PDF v1",
      "CAD v2",
      "CAD v1",
    ]);

    await submission.approvePlan(examiner, id, await version(id));
    const seenByGeneral = (await cases.getCase(general, id)).documents;
    expect(seenByGeneral.map((d) => `${d.kind} v${d.version}`)).toEqual([
      "PDF v2",
      "CAD v2",
    ]);
  });

  it("passes examination again after a return to the Zonal Officer", async () => {
    const { id, saved, examiner, general, zso } = await atExamination();
    // The Examination Officer may send it back one step only: to the ZSO.
    await expect(
      submission.returnCase(examiner, id, {
        version: await version(id),
        to: "ZONAL",
        comment: "Too far back.",
      })
    ).rejects.toThrow(/cannot be returned there/);
    await submission.returnCase(examiner, id, {
      version: await version(id),
      to: "ZSO",
      comment: "Check the eastern beacons.",
    });
    expect((await cases.getCase(zso, id)).stage).toBe("ZSO");
    await submission.returnCase(zso, id, {
      version: await version(id),
      to: "ZONAL",
      comment: "Move the eastern beacons.",
    });
    expect(await titles(north)).toEqual(["A plan was returned to you"]);
    expect((await cases.listCases(north, "waiting", 1)).rows[0]).toMatchObject({
      stage: "ZONAL",
      returned: true,
    });
    await expect(
      submission.approvePlan(examiner, id, await version(id))
    ).rejects.toThrow(/not with you/);

    await submission.submitPlan(north, id, await version(id));
    await submission.approvePlan(zso, id, await version(id));
    const again = await cases.getCase(examiner, id);
    expect(again).toMatchObject({
      returned: false,
      planNumber: saved.planNumber,
    });
    await submission.approvePlan(examiner, id, again.version);
    expect((await cases.getCase(general, id)).stage).toBe("SURVEYOR_GENERAL");
  });

  it("lets only the officer holding the plan move it, and only where allowed", async () => {
    const { id, examiner, general } = await atExamination();
    const now = await version(id);
    const comment = "No.";
    for (const other of [north, general]) {
      await expect(
        submission.returnCase(other, id, { version: now, to: "ZONAL", comment })
      ).rejects.toThrow(/not with you/);
    }
    await expect(
      submission.returnCase(examiner, id, {
        version: now,
        to: "SURVEYOR_GENERAL",
        comment,
      })
    ).rejects.toThrow(/cannot be returned there/);
    await expect(submission.approvePlan(examiner, id, now - 1)).rejects.toThrow(
      /Someone else/
    );
  });

  it("does not approve a replaced drawing that fails the check", async () => {
    const { id, saved, examiner } = await atExamination();
    await upload(
      examiner,
      id,
      "PDF",
      await drawing(good("ZL/WST/99", labels(saved)))
    );
    const result = await submission.approvePlan(
      examiner,
      id,
      await version(id)
    );
    expect(result.sent).toBe(false);
    expect((await cases.getCase(examiner, id)).stage).toBe("EXAMINATION");
  });

  const PASSWORD = "Local-check-2026!";

  /** A plan waiting for a Surveyor General who has a password. */
  const atSigning = async () => {
    const flow = await atExamination();
    await submission.approvePlan(
      flow.examiner,
      flow.id,
      await version(flow.id)
    );
    const bcrypt = (await import("bcryptjs")).default;
    await prisma.ossgOfficer.update({
      where: { id: flow.general.id },
      data: { passwordHash: await bcrypt.hash(PASSWORD, 4) },
    });
    await prisma.loginAttempt.deleteMany({
      where: { identifier: { startsWith: "ossg-sign" } },
    });
    return flow;
  };

  const addSignature = async (officerId: string) => {
    const { createCanvas } = await import("@napi-rs/canvas");
    const canvas = createCanvas(300, 100);
    const context = canvas.getContext("2d");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 300, 100);
    context.fillStyle = "#000000";
    context.fillRect(20, 40, 260, 20);
    return signatures.addSignature(north, {
      officerId,
      name: "G. Adeyemi",
      designation: "Surveyor-General",
      effectiveFrom: "2026-01-01",
      image: (await canvas.encode("png")).toString("base64"),
    });
  };

  const sign = (actor: Actor, id: string, v: number, password = PASSWORD) =>
    signing.signPlan(actor, id, { version: v, password });

  /** The Office turning the password on (or off again) in Settings. */
  const askForPassword = async (on: boolean) =>
    settings.updateSetting(
      north,
      "signing.requirePassword",
      on,
      (await settings.getSetting("signing.requirePassword")).version
    );

  it("signs without a password while the setting is off, which is how it starts", async () => {
    const { id, general } = await atSigning();
    await addSignature(general.id);
    const before = await cases.getCase(general, id);
    expect(before.signNeedsPassword).toBe(false);
    expect((await settings.getSetting("signing.requirePassword")).value).toBe(
      false
    );
    const { verifyUrl } = await signing.signPlan(general, id, {
      version: before.version,
    });
    expect(verifyUrl).toMatch(/\/verify\//);
    expect((await cases.getCase(general, id)).stage).toBe("SIGNED");
  });

  it("asks for the password once the Office turns that on, and stops asking when it is turned off", async () => {
    const { id, general } = await atSigning();
    await addSignature(general.id);
    await askForPassword(true);
    const on = await cases.getCase(general, id);
    expect(on.signNeedsPassword).toBe(true);
    await expect(
      signing.signPlan(general, id, { version: on.version })
    ).rejects.toThrow(/Type your password/);
    await expect(sign(general, id, on.version, "wrong")).rejects.toThrow(
      /not your password/
    );
    expect((await cases.getCase(general, id)).stage).toBe("SURVEYOR_GENERAL");

    await askForPassword(false);
    expect((await cases.getCase(general, id)).signNeedsPassword).toBe(false);
    await signing.signPlan(general, id, { version: on.version });
    expect((await cases.getCase(general, id)).stage).toBe("SIGNED");
  });

  it("writes the name, designation, state and date under the signature", async () => {
    const { id, general } = await atSigning();
    await addSignature(general.id);
    await sign(general, id, await version(id));
    const signed = await prisma.ossgSignedDocument.findUniqueOrThrow({
      where: { caseId: id },
    });
    // The one moment is on the record: the printed date is read from it.
    expect(signedDateText(signed.signedAt)).toMatch(
      /^[A-Z][a-z]+ \d{1,2}, \d{4}$/
    );

    // Dark marks in the strip below the signature box (72-95% across, from 91% down),
    // and in the same strip on the other side of the page, where nothing is written.
    const { renderOnlyPage } = await import("@/ossg/host/pdfRender");
    const page = await renderOnlyPage(files.get(signed.key)!, () => 1);
    if (!("canvas" in page)) throw new Error("expected one page");
    const { width, height } = page.canvas;
    const dark = (fromPct: number) => {
      const { data } = page.canvas
        .getContext("2d")
        .getImageData(
          Math.round((fromPct / 100) * width),
          Math.round(0.91 * height),
          Math.round(0.23 * width),
          Math.round(0.09 * height)
        );
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] < 110) count++;
      return count;
    };
    // The serif strokes are thinner than the plain face first used here.
    expect(dark(72)).toBeGreaterThan(80);
    expect(dark(5)).toBeLessThan(dark(72) / 5);
  });

  it("signs once, with a password and a signature, and then nothing changes", async () => {
    const { id, saved, examiner, general } = await atSigning();
    await askForPassword(true);
    const now = await version(id);
    await expect(sign(general, id, now)).rejects.toThrow(/not set up/);
    await addSignature(general.id);
    await expect(
      signing.signPlan(general, id, { version: now })
    ).rejects.toThrow(/Type your password/);
    await expect(sign(general, id, now, "wrong")).rejects.toThrow(
      /not your password/
    );
    await expect(sign(examiner, id, now)).rejects.toThrow(/not with you/);

    const { verifyUrl } = await sign(general, id, now);
    expect(verifyUrl).toMatch(
      /^https:\/\/lagos\.surveyorgeneral\.org\/verify\/[\w-]{22}$/
    );

    const signed = await prisma.ossgSignedDocument.findUniqueOrThrow({
      where: { caseId: id },
    });
    const file = files.get(signed.key)!;
    expect(file.subarray(0, 5).toString()).toBe("%PDF-");
    expect(signed.sizeBytes).toBe(file.length);
    // The page is the same size, now as one picture.
    const { renderOnlyPage } = await import("@/ossg/host/pdfRender");
    const page = await renderOnlyPage(file, () => 1);
    expect(page).toMatchObject({ widthPt: 600, heightPt: 800 });

    const detail = await cases.getCase(examiner, id);
    expect(detail.stage).toBe("SIGNED");
    expect(detail.signed).toMatchObject({ verifyUrl, canDownload: true });
    expect((await cases.getCase(north, id)).signed?.canDownload).toBe(false);
    expect(detail.can).toEqual({
      changeCoordinates: false,
      changePlanNumber: false,
      changeName: false,
      upload: false,
      submit: false,
      approve: false,
      sign: false,
      returnTo: [],
    });
    await expect(sign(general, id, detail.version)).rejects.toThrow(
      /not with you/
    );
    expect(await titles(north)).toContain("A plan was signed");

    const shown = await signing.publicPlan(signed.publicId);
    expect(Object.keys(shown).sort()).toEqual([
      "areaSqm",
      "nameOnPlan",
      "planNumber",
      "ring",
      "signatoryName",
      "signedAt",
    ]);
    expect(shown.planNumber).toBe(saved.planNumber);
    expect(shown.ring).toHaveLength(5);
    await expect(signing.publicPlan("no-such-plan")).rejects.toThrow();
  });

  it("stops password guessing, while the Office asks for the password", async () => {
    const { id, general } = await atSigning();
    await addSignature(general.id);
    await askForPassword(true);
    const now = await version(id);
    for (let i = 0; i < 5; i++) {
      await expect(sign(general, id, now, "wrong")).rejects.toThrow(
        /not your password/
      );
    }
    await expect(sign(general, id, now)).rejects.toThrow(/Too many/);
  });

  it("draws every plan on the map, whatever the officer's area", async () => {
    const saved = await create(north, plot(540000, 720000));
    const map = await maps.caseMap();
    expect(map.total).toBe(1);
    const [plan] = map.plans;
    expect(plan).toMatchObject({ id: saved.id, stage: "ZONAL" });
    expect(plan.ring).toHaveLength(5);
    expect(plan.ring[0]).toEqual(plan.ring[4]);
    expect(plan.pillars.map((p) => p.label)).toEqual(labels(saved));
    expect(plan.pillars[0].at).toEqual(plan.ring[0]);
    // In Nigeria, not swapped round.
    expect(plan.ring[0][0]).toBeGreaterThan(2);
    expect(plan.ring[0][1]).toBeLessThan(14);
  });

  describe("the name on the plan", () => {
    const titleBlock = (name: string) => [
      "PLAN SHEWING PROPERTY",
      "SAID TO BELONG TO",
      name,
      "BEING",
      "PLOT 1 OF SOMEWHERE",
    ];
    /** A plan made the way the screen now makes it: no name. */
    const bare = async () => {
      const saved = await cases.createCase(north, {
        crs: "EPSG:26331",
        coordinates: plot(540000, 720000),
      });
      await upload(north, saved.id, "CAD", Buffer.from("0\nSECTION"));
      return saved;
    };

    it("is not asked for when the plan is made, and holds the plan back", async () => {
      const saved = await bare();
      const plan = await cases.getCase(north, saved.id);
      expect(plan.nameOnPlan).toBe("");
      expect(plan.can.changeName).toBe(true);
      await expect(
        submission.submitPlan(north, saved.id, plan.version)
      ).rejects.toThrow(/name on the plan has not been read/);
    });

    it("is read from the PDF's title block, once", async () => {
      const saved = await bare();
      await upload(
        north,
        saved.id,
        "PDF",
        await drawing([
          ...good(saved.planNumber!, labels(saved)),
          ...titleBlock("EXAMPLE FAMILY LTD."),
        ])
      );
      const plan = await cases.getCase(north, saved.id);
      expect(plan.nameOnPlan).toBe("EXAMPLE FAMILY LTD.");
      expect(plan.events.map((e) => e.action)).toContain("NAME_READ");

      // A later drawing never replaces a name already there.
      await upload(
        north,
        saved.id,
        "PDF",
        await drawing([
          ...good(saved.planNumber!, labels(saved)),
          ...titleBlock("SOMEONE ELSE"),
        ])
      );
      expect((await cases.getCase(north, saved.id)).nameOnPlan).toBe(
        "EXAMPLE FAMILY LTD."
      );
      const before = await cases.getCase(north, saved.id);
      expect(
        await submission.submitPlan(north, saved.id, before.version)
      ).toMatchObject({ sent: true });
    });

    it("is read by position when the drawing has no wording round it", async () => {
      const saved = await bare();
      await upload(
        north,
        saved.id,
        "PDF",
        await drawing(
          good(saved.planNumber!, labels(saved)),
          "MR . TEST OWNERONE"
        )
      );
      const plan = await cases.getCase(north, saved.id);
      expect(plan.nameOnPlan).toBe("MR . TEST OWNERONE");
      expect(plan.events.map((e) => e.action)).toContain("NAME_READ");
    });

    it("is typed by the officer when the PDF does not give it", async () => {
      const { changeNameOnPlan } =
        await import("@/ossg/server/services/planName");
      const saved = await bare();
      await upload(
        north,
        saved.id,
        "PDF",
        await drawing(good(saved.planNumber!, labels(saved)))
      );
      const plan = await cases.getCase(north, saved.id);
      expect(plan.nameOnPlan).toBe("");

      // Only the officer holding the plan, and only on the version they saw.
      await expect(
        changeNameOnPlan(south, saved.id, {
          nameOnPlan: "X",
          version: plan.version,
        })
      ).rejects.toThrow(/not with you/);
      await expect(
        changeNameOnPlan(north, saved.id, {
          nameOnPlan: "X",
          version: plan.version + 1,
        })
      ).rejects.toThrow(/Someone else changed/);

      await changeNameOnPlan(north, saved.id, {
        nameOnPlan: "  Typed Name  ",
        version: plan.version,
      });
      const after = await cases.getCase(north, saved.id);
      expect(after.nameOnPlan).toBe("Typed Name");
      expect(after.version).toBe(plan.version + 1);
      expect(after.events.map((e) => e.action)).toContain("NAME_CHANGED");
      expect(
        await submission.submitPlan(north, saved.id, after.version)
      ).toMatchObject({ sent: true });
    });
  });
});
