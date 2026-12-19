/**
 * The search boxes and filters of the lists, against a real database. It EMPTIES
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

vi.mock("@/ossg/server/inviteEmail", () => ({
  sendInviteEmail: async () => ({ success: true }),
}));

describe.skipIf(!url)("OSSG list search and filters", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let cases: typeof import("@/ossg/server/services/caseService");
  let clearances: typeof import("@/ossg/server/services/clearanceService");
  let review: typeof import("@/ossg/server/services/applicationReview");
  let audit: typeof import("@/ossg/server/services/auditService");

  type Actor = Parameters<typeof cases.listCases>[0];
  let director: Actor;
  let clearanceOfficer: Actor;
  let otherClearanceOfficer: Actor;
  let admin: Actor;
  let wardId: string;
  let otherWardId: string;

  const officer = async (
    name: string,
    extra: {
      roles?: ("SURVEYOR_GENERAL" | "CLEARANCE_OFFICER")[];
      isSuperAdmin?: boolean;
      directRoute?: boolean;
    } = {}
  ): Promise<Actor> => {
    const row = await prisma.ossgOfficer.create({
      data: {
        email: `${name.toLowerCase()}@test.local`,
        firstName: name,
        lastName: "Tester",
        isSuperAdmin: extra.isSuperAdmin ?? false,
        directRoute: extra.directRoute ?? false,
        roles: { create: (extra.roles ?? []).map((role) => ({ role })) },
      },
    });
    return { ...row, roles: extra.roles ?? [] };
  };

  const plan = (
    stage: "ZONAL" | "SURVEYOR_GENERAL",
    planNumber: string | null,
    nameOnPlan: string,
    areaId = wardId
  ) =>
    prisma.ossgCase.create({
      data: {
        service: "REGULARIZATION",
        stateId: "state",
        stage,
        nameOnPlan,
        areaId,
        crs: "EPSG:26331",
        corners: [],
        areaSqm: 600,
        pillarLabels: [],
        planNumber,
        createdById: director.id,
        createdByName: "Test",
      },
    });

  const clearance = (
    data: Partial<{
      number: string;
      surveyorName: string;
      surveyorCompany: string;
      surconNumber: string;
      status: "DRAFT" | "APPROVED" | "SUBMITTED";
      source: "DIRECT" | "SURFBOARD";
      createdById: string;
      planNumber: string;
    }> = {}
  ) =>
    prisma.ossgClearance.create({
      data: {
        source: data.source ?? "DIRECT",
        status: data.status ?? "APPROVED",
        number: data.number,
        surconNumber: data.surconNumber ?? "1000",
        surveyorName: data.surveyorName,
        surveyorCompany: data.surveyorCompany,
        createdById: data.createdById ?? clearanceOfficer.id,
        createdByName: "Test",
        approvedAt: data.status === "DRAFT" ? null : new Date(),
        ...(data.planNumber
          ? {
              plans: {
                create: {
                  position: 1,
                  propertyType: "PLOT",
                  values: [],
                  crs: "EPSG:26331",
                  corners: [],
                  areaSqm: 100,
                  areaId: wardId,
                  pillarLabels: [],
                  planNumber: data.planNumber,
                },
              },
            }
          : {}),
      },
    });

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    cases = await import("@/ossg/server/services/caseService");
    clearances = await import("@/ossg/server/services/clearanceService");
    review = await import("@/ossg/server/services/applicationReview");
    audit = await import("@/ossg/server/services/auditService");
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgOfficerRole", "OssgOfficerArea", "OssgAdminArea", "OssgCase", "OssgClearance", "OssgAuditLog" CASCADE`
    );
    const state = await prisma.ossgAdminArea.create({
      data: {
        level: "STATE",
        name: "Lagos",
        key: "STATE:lagos",
        stateId: "pending",
      },
    });
    const ward = (name: string) =>
      prisma.ossgAdminArea.create({
        data: {
          level: "WARD",
          name,
          key: `STATE:lagos|WARD:${name.toLowerCase()}`,
          stateId: state.id,
          parentId: state.id,
        },
      });
    wardId = (await ward("Ibeju II")).id;
    otherWardId = (await ward("Agege")).id;
    director = await officer("Surveyor", { roles: ["SURVEYOR_GENERAL"] });
    clearanceOfficer = await officer("Clara", {
      roles: ["CLEARANCE_OFFICER"],
      directRoute: true,
    });
    otherClearanceOfficer = await officer("Dayo", {
      roles: ["CLEARANCE_OFFICER"],
      directRoute: true,
    });
    admin = await officer("Admin", { isSuperAdmin: true });
  });

  describe("plans", () => {
    beforeEach(async () => {
      await plan("SURVEYOR_GENERAL", "LS/D/RG/LA/537", "MR A B OKONKWO");
      await plan(
        "SURVEYOR_GENERAL",
        "LS/D/RG/LA/541",
        "MRS C D BELLO",
        otherWardId
      );
      await plan("ZONAL", "LS/D/RG/LA/544", "CHIEF E F ADEBAYO");
    });

    it("finds plans by number, name or area, in any letter case", async () => {
      const find = async (q: string) =>
        (
          await cases.listCases(director, "all", 1, "REGULARIZATION", { q })
        ).rows
          .map((r) => r.planNumber)
          .sort();
      expect(await find("la/537")).toEqual(["LS/D/RG/LA/537"]);
      expect(await find("bello")).toEqual(["LS/D/RG/LA/541"]);
      expect(await find("agege")).toEqual(["LS/D/RG/LA/541"]);
      expect(await find("  IBEJU ")).toEqual([
        "LS/D/RG/LA/537",
        "LS/D/RG/LA/544",
      ]);
      expect(await find("nothing like this")).toEqual([]);
      expect(await find("")).toHaveLength(3);
    });

    it("counts only what matches, so the pages add up", async () => {
      const page = await cases.listCases(director, "all", 1, "REGULARIZATION", {
        q: "bello",
      });
      expect(page.total).toBe(1);
    });

    it("filters by stage", async () => {
      const zonal = await cases.listCases(
        director,
        "all",
        1,
        "REGULARIZATION",
        {
          stage: "ZONAL",
        }
      );
      expect(zonal.rows.map((r) => r.planNumber)).toEqual(["LS/D/RG/LA/544"]);
    });

    it("never reaches past the officer's own queue", async () => {
      // The Surveyor General waits only for plans at their stage.
      const waiting = (q: string) =>
        cases.listCases(director, "waiting", 1, "REGULARIZATION", { q });
      expect((await waiting("")).total).toBe(2);
      expect((await waiting("adebayo")).total).toBe(0);
      expect((await waiting("okonkwo")).total).toBe(1);
    });

    it("treats % and _ in the text as plain characters", async () => {
      const page = await cases.listCases(director, "all", 1, "REGULARIZATION", {
        q: "%",
      });
      expect(page.total).toBe(0);
    });
  });

  describe("direct Clearances", () => {
    beforeEach(async () => {
      await clearance({
        number: "LS/CL/AAAA1111",
        surveyorName: "Tunde Bakare",
        surveyorCompany: "BAKARE SURVEYS",
        planNumber: "LS/D/SN/LI/658/C/87",
      });
      await clearance({ number: "LS/CL/BBBB2222", surveyorName: "Amaka Obi" });
      await clearance({
        status: "DRAFT",
        surveyorName: "Tunde Draft",
        surconNumber: "7777",
      });
    });

    it("finds Clearances by number, surveyor, company, SURCON number or a plan number", async () => {
      const find = async (q: string) =>
        (await clearances.listClearances(clearanceOfficer, 1, { q })).total;
      expect(await find("aaaa1111")).toBe(1);
      expect(await find("amaka")).toBe(1);
      expect(await find("bakare surveys")).toBe(1);
      expect(await find("7777")).toBe(1);
      expect(await find("658/c/87")).toBe(1);
      expect(await find("tunde")).toBe(2);
      expect(await find("nobody")).toBe(0);
    });

    it("filters by status", async () => {
      const status = async (s: "APPROVED" | "DRAFT") =>
        (await clearances.listClearances(clearanceOfficer, 1, { status: s }))
          .total;
      expect(await status("APPROVED")).toBe(2);
      expect(await status("DRAFT")).toBe(1);
    });

    it("never shows another officer's draft, even when the text matches it", async () => {
      const theirs = await clearances.listClearances(otherClearanceOfficer, 1, {
        q: "tunde",
      });
      // Their own list holds the approved ones; the first officer's draft stays hidden.
      expect(theirs.rows.map((r) => r.surveyorName)).toEqual(["Tunde Bakare"]);
    });
  });

  describe("Clearance applications", () => {
    it("finds applications by surveyor within the chosen view", async () => {
      await clearance({
        source: "SURFBOARD",
        status: "SUBMITTED",
        surveyorName: "Halima Musa",
        surconNumber: "5150",
      });
      await clearance({
        source: "SURFBOARD",
        status: "SUBMITTED",
        surveyorName: "Segun Adeleke",
      });
      await clearance({
        source: "SURFBOARD",
        status: "APPROVED",
        surveyorName: "Halima Other",
      });
      const find = async (q: string) =>
        (await review.reviewQueue(admin, "waiting", 1, q)).rows.length;
      expect(await find("halima")).toBe(1);
      expect(await find("5150")).toBe(1);
      expect(await find("")).toBe(2);
      expect(await find("zzz")).toBe(0);
    });
  });

  describe("audit log", () => {
    beforeEach(async () => {
      await prisma.ossgAuditLog.createMany({
        data: [
          {
            actorEmail: "ada@test.local",
            action: "OFFICER_CREATED",
            entity: "Officer",
            entityId: "o1",
          },
          {
            actorEmail: "bola@test.local",
            action: "SETTING_CHANGED",
            entity: "Setting",
            entityId: "plan.format",
          },
        ],
      });
    });

    it("finds entries by the words of the action, the record or the officer", async () => {
      const find = async (q: string) =>
        (await audit.listAudit(1, { q })).rows.map((r) => r.action);
      expect(await find("officer created")).toEqual(["OFFICER_CREATED"]);
      expect(await find("plan.format")).toEqual(["SETTING_CHANGED"]);
      expect(await find("BOLA@")).toEqual(["SETTING_CHANGED"]);
      expect(await find("")).toHaveLength(2);
    });

    it("filters by kind of record and offers the kinds the log holds", async () => {
      const page = await audit.listAudit(1, { entity: "Setting" });
      expect(page.rows.map((r) => r.action)).toEqual(["SETTING_CHANGED"]);
      expect(page.total).toBe(1);
      expect(page.entities).toEqual(["Officer", "Setting"]);
    });
  });
});
