/**
 * Revocation\u2019s four stages against a real database with PostGIS. It EMPTIES
 * Ossg tables, so it runs only against a database on this machine (see
 * cases.integration.test.ts).
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

const files = vi.hoisted(() => new Map<string, Buffer>());
vi.mock("@/ossg/host/storage", () => ({
  signUpload: async (key: string) => `https://storage.test/${key}`,
  signDownload: async (key: string) => `https://storage.test/${key}?signed`,
  fileSize: async (key: string) => files.get(key)?.length ?? null,
  readFile: async (key: string) => files.get(key)!,
  writeFile: async (key: string, bytes: Buffer) => void files.set(key, bytes),
  removeFile: async (key: string) => void files.delete(key),
}));

/** The AI service, answering as told. */
const ai = vi.hoisted(() => ({
  planNumber: null as string | null,
  rows: null as null | { pillar: string; easting: string; northing: string }[],
}));
vi.mock("@/ossg/host/planReader", () => ({
  aiPlanNumber: async () => ai.planNumber,
  aiPillarRows: async () => ai.rows,
}));

const EDGE = 540100;
const PASSWORD = "Local-check-2026!";

describe.skipIf(!url)("OSSG Revocation", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let cases: typeof import("@/ossg/server/services/caseService");
  let revocation: typeof import("@/ossg/server/services/revocationService");
  let documents: typeof import("@/ossg/server/services/documentService");
  let submission: typeof import("@/ossg/server/services/stageService");
  let signing: typeof import("@/ossg/server/services/signingService");
  let signatures: typeof import("@/ossg/server/services/signatureService");
  let maps: typeof import("@/ossg/server/services/mapService");

  type Actor = Parameters<typeof cases.getCase>[0];
  let first: Actor;
  let second: Actor;
  let director: Actor;
  let general: Actor;

  const officer = async (
    name: string,
    lga: string | null,
    role: Actor["roles"][number]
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

  /** The 20 m by 30 m plot, with its offline numbers. */
  const rows = (prefix = "OFF", east = 540000, width = 20) =>
    [
      [east, 720000],
      [east + width, 720000],
      [east + width, 720030],
      [east, 720030],
    ].map(([easting, northing], i) => ({
      label: `${prefix}${i + 1}`,
      easting,
      northing,
    }));

  const create = (actor: Actor, table = rows(), planNumber?: string) =>
    revocation.createRevocation(actor, {
      crs: "EPSG:26331",
      rows: table,
      nameOnPlan: "R. Client",
      planNumber,
    });

  const version = async (id: string) =>
    (await prisma.ossgCase.findUniqueOrThrow({ where: { id } })).version;

  const drawing = async () => {
    const { PDFDocument } = await import("@napi-rs/canvas");
    const pdf = new PDFDocument();
    const page = pdf.beginPage(600, 800);
    page.font = "12px sans-serif";
    // No plan number or pillar numbers: Revocation checks the shape only.
    [
      "540000.000mE",
      "720000.000mN",
      "90\u00b0 00' 20.00 m",
      "0\u00b0 00' 30.00 m",
      "270\u00b0 00' 20.00 m",
      "180\u00b0 00' 30.00 m",
      "AREA: 600.000 SQ.M",
    ].forEach((line, i) => page.fillText(line, 40, 40 + i * 24));
    pdf.endPage();
    return pdf.close();
  };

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

  const prepared = async (planNumber: string | undefined = "REV/7") => {
    const saved = await create(first, rows(), planNumber);
    await upload(first, saved.id, "CAD", Buffer.from("0\nSECTION"));
    await upload(first, saved.id, "PDF", await drawing());
    return saved.id;
  };

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    cases = await import("@/ossg/server/services/caseService");
    revocation = await import("@/ossg/server/services/revocationService");
    documents = await import("@/ossg/server/services/documentService");
    submission = await import("@/ossg/server/services/stageService");
    signing = await import("@/ossg/server/services/signingService");
    signatures = await import("@/ossg/server/services/signatureService");
    maps = await import("@/ossg/server/services/mapService");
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
    ai.planNumber = null;
    ai.rows = null;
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
    first = await officer("First", "West", "REVOCATION_OFFICER_1");
    second = await officer("Second", "West", "REVOCATION_OFFICER_2");
    director = await officer("Director", null, "DIRECTOR_CADASTRAL");
    general = await officer("General", null, "SURVEYOR_GENERAL");
  });

  it("keeps offline numbers apart from the register and makes none", async () => {
    const saved = await create(first, rows(), "REV/7");
    expect(saved.pillars.map((p) => p.label)).toEqual([
      "OFF1",
      "OFF2",
      "OFF3",
      "OFF4",
    ]);
    expect(await prisma.ossgPillar.count()).toBe(0);
    expect(await prisma.ossgPlanNumber.count()).toBe(0);
    expect(await prisma.ossgOfflinePillar.count()).toBe(4);
    const detail = await cases.getCase(first, saved.id);
    expect(detail).toMatchObject({
      service: "REVOCATION",
      stage: "REVOCATION_1",
      planNumber: "REV/7",
      flags: [],
      can: { changeCoordinates: true, submit: true, approve: false },
    });
  });

  it("refuses a corner without a number, and another officer's area", async () => {
    const table = rows();
    table[2].label = " ";
    await expect(create(first, table)).rejects.toThrow(/Corner 3/);
    await expect(create(first, rows("E", 540200))).rejects.toThrow(
      /not in your area/
    );
    expect(await prisma.ossgCase.count()).toBe(0);
  });

  it("flags a number that disagrees with another plan, and changes neither", async () => {
    const one = await create(first, rows(), "REV/1");
    const two = await create(first, rows("NEW"), "REV/2");
    const flags = (await cases.getCase(first, two.id)).flags;
    expect(flags).toHaveLength(4);
    expect(flags[0]).toEqual({
      label: "NEW1",
      kind: "number",
      otherLabel: "OFF1",
      where: "plan REV/1",
    });
    expect((await cases.getCase(first, one.id)).pillarLabels[0]).toBe("OFF1");

    const preview = await revocation.previewTable(first, {
      crs: "EPSG:26331",
      rows: rows("OFF", 540040),
    });
    expect(preview.flags.map((f) => f.kind)).toContain("place");
    expect(preview.yours).toBe(true);
  });

  it("takes only coordinates from the AI that the text really holds", async () => {
    ai.rows = [
      { pillar: "X1", easting: "540000.000", northing: "720000.000" },
      { pillar: "X2", easting: "540020.000", northing: "720000.000" },
      { pillar: "X3", easting: "540020.000", northing: "720030.000" },
      { pillar: "X4", easting: "540000.000", northing: "729999.000" },
    ];
    const preview = await revocation.previewTable(first, {
      crs: "EPSG:26331",
      useAi: true,
      text: "beacons X1 540 000.000 720 000.000, X2 540 020.000 720 000.000, X3 540 020.000 720 030.000",
    });
    expect(preview.rows.map((r) => r.label)).toEqual(["X1", "X2", "X3"]);
  });

  it("reads the plan number from the PDF only when none was typed", async () => {
    ai.planNumber = "AI/2";
    const id = await prepared("");
    expect((await cases.getCase(first, id)).planNumber).toBe("AI/2");
    const typed = await prepared("REV/7");
    expect((await cases.getCase(first, typed)).planNumber).toBe("REV/7");
  });

  it("does not send a plan on without its number", async () => {
    const id = await prepared("");
    await expect(
      submission.submitPlan(first, id, await version(id))
    ).rejects.toThrow(/plan number/);
    await revocation.changePlanNumber(first, id, {
      planNumber: "REV/9",
      version: await version(id),
    });
    expect(
      await submission.submitPlan(first, id, await version(id))
    ).toMatchObject({ sent: true, verification: { status: "PASSED" } });
  });

  it("goes through the four stages, returns, and is signed", async () => {
    const id = await prepared();
    const send = async (actor: Actor, how: "submitPlan" | "approvePlan") =>
      submission[how](actor, id, await version(id));
    const back = async (actor: Actor, to: "REVOCATION_1" | "REVOCATION_2") =>
      submission.returnCase(actor, id, {
        version: await version(id),
        to,
        comment: "Look again.",
      });

    await send(first, "submitPlan");
    await expect(send(director, "approvePlan")).rejects.toThrow(/not with you/);
    expect((await cases.getCase(second, id)).can).toMatchObject({
      upload: false,
      approve: true,
      returnTo: ["REVOCATION_1"],
    });
    await send(second, "approvePlan");
    await expect(back(director, "REVOCATION_1")).rejects.toThrow(
      /cannot be returned there/
    );
    await back(director, "REVOCATION_2");
    await send(second, "approvePlan");
    await send(director, "approvePlan");
    expect((await cases.getCase(general, id)).can).toMatchObject({
      sign: true,
      returnTo: ["REVOCATION_1", "REVOCATION_2", "DIRECTOR_CADASTRAL"],
    });
    expect(
      (await cases.listCases(general, "waiting", 1, "REVOCATION")).total
    ).toBe(1);
    expect((await cases.listCases(general, "waiting", 1)).total).toBe(0);

    await back(general, "REVOCATION_1");
    expect((await cases.getCase(first, id)).returned).toBe(true);
    await send(first, "submitPlan");
    await send(second, "approvePlan");
    await send(director, "approvePlan");

    const bcrypt = (await import("bcryptjs")).default;
    await prisma.ossgOfficer.update({
      where: { id: general.id },
      data: { passwordHash: await bcrypt.hash(PASSWORD, 4) },
    });
    const { createCanvas } = await import("@napi-rs/canvas");
    const canvas = createCanvas(300, 100);
    canvas.getContext("2d").fillRect(20, 40, 260, 20);
    await signatures.addSignature(first, {
      officerId: general.id,
      name: "G. Adeyemi",
      designation: "Surveyor-General",
      effectiveFrom: "2026-01-01",
      image: (await canvas.encode("png")).toString("base64"),
    });
    await signing.signPlan(general, id, {
      version: await version(id),
      password: PASSWORD,
    });

    for (const actor of [second, director, general]) {
      expect((await signing.signedLink(actor, id)).url).toContain("signed");
    }
    await expect(signing.signedLink(first, id)).rejects.toThrow();
    expect(
      (
        await prisma.ossgNotification.findFirst({
          where: { officerId: second.id, title: "A plan was signed" },
        })
      )?.link
    ).toBe(`/ossg/revocation/${id}`);
  });

  it("keeps the two services' plans apart", async () => {
    await create(first, rows(), "REV/7");
    expect((await maps.caseMap("REVOCATION")).total).toBe(1);
    expect((await maps.caseMap()).total).toBe(0);
    const zonal = await officer("Zonal", "East", "ZONAL_OFFICER");
    const { id } = await prisma.ossgCase.findFirstOrThrow();
    await expect(cases.getCase(zonal, id)).rejects.toThrow();
    await expect(
      cases.listCases(zonal, "all", 1, "REVOCATION")
    ).rejects.toThrow();
    await expect(cases.listCases(first, "all", 1)).rejects.toThrow();
    await expect(documents.downloadLink(zonal, id, "x")).rejects.toThrow();
  });
});
