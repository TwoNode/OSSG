/**
 * Phase 0 against a real database. It EMPTIES the Ossg tables, so it runs only
 * against a database on this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

const mail = vi.hoisted(() => ({
  sendMail: vi.fn(async (_message: { to: string; text: string }) => ({
    success: true,
  })),
}));
vi.mock("@/ossg/host/mail", () => ({
  sendMail: mail.sendMail,
  getSiteUrl: () => "http://localhost:3000",
}));

const session = vi.hoisted(() => ({
  getServerSession: vi.fn<(platform: string) => Promise<unknown>>(),
}));
vi.mock("@/lib/auth/session", () => session);

describe.skipIf(!url)("OSSG phase 0", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let officers: typeof import("@/ossg/server/services/officerService");
  let areas: typeof import("@/ossg/server/services/areaService");
  let settings: typeof import("@/ossg/server/services/settingsService");
  let admin: import("@/ossg/server/withOssg").OssgActor;

  const newOfficer = (email: string, roles: any[] = []) => ({
    email,
    firstName: "Test",
    lastName: email.split("@")[0],
    isSuperAdmin: false,
    directRoute: false,
    roles,
  });
  const actions = async () =>
    (await prisma.ossgAuditLog.findMany()).map((r) => r.action);
  const signedInAs = (id: string) =>
    session.getServerSession.mockResolvedValue({
      sub: id,
      role: "OFFICER",
      platform: "ossg",
      emailVerified: true,
      mustVerifyNow: false,
    });
  const request = (
    path: string,
    method = "GET",
    body?: unknown,
    origin?: string
  ) =>
    new NextRequest(`http://localhost:3000${path}`, {
      method,
      headers: {
        host: "localhost:3000",
        origin: origin ?? "http://localhost:3000",
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    officers = await import("@/ossg/server/services/officerService");
    areas = await import("@/ossg/server/services/areaService");
    settings = await import("@/ossg/server/services/settingsService");

    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgAdminArea", "OssgSetting", "OssgAuditLog" CASCADE`
    );
    await prisma.passwordResetToken.deleteMany({ where: { platform: "ossg" } });
    await prisma.$executeRawUnsafe(
      `DELETE FROM "nigeria_ward_admin_boundaries" WHERE statename = 'Testland'`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO "nigeria_ward_admin_boundaries" (statename, lganame, lcdaname, wardname)
       VALUES ('Testland','North','Upper','W1'), ('Testland','North',NULL,'W2'), ('Testland','South',NULL,'W3')`
    );
    const row = await prisma.ossgOfficer.create({
      data: {
        email: "admin@test.local",
        firstName: "Ada",
        lastName: "Admin",
        isSuperAdmin: true,
        emailVerified: true,
      },
    });
    admin = {
      id: row.id,
      email: row.email,
      firstName: "Ada",
      lastName: "Admin",
      isSuperAdmin: true,
      directRoute: false,
      roles: [],
    };
  });

  it("creates an officer, emails a link and records it", async () => {
    const { officer, emailSent } = await officers.createOfficer(
      admin,
      newOfficer("Zonal@Test.local", ["ZONAL_OFFICER"])
    );
    expect(emailSent).toBe(true);
    expect(officer.email).toBe("zonal@test.local");
    expect(officer).not.toHaveProperty("passwordHash");
    expect(await actions()).toContain("OFFICER_CREATED");
    await expect(
      officers.createOfficer(admin, newOfficer("ZONAL@test.local"))
    ).rejects.toThrow(/already exists/);
  });

  it("lets the invited officer set a password through the host's route", async () => {
    mail.sendMail.mockClear();
    const { officer } = await officers.createOfficer(
      admin,
      newOfficer("invitee@test.local")
    );
    const token = /token=([0-9a-f]+)/.exec(
      mail.sendMail.mock.calls[0][0].text
    )![1];
    const { POST } = await import("@/app/api/v1/auth/reset-password/route");
    const set = () =>
      POST(
        request("/api/v1/auth/reset-password", "POST", {
          platform: "ossg",
          token,
          newPassword: "a-long-password",
        })
      );
    expect((await set()).status).toBe(200);
    const { findUserByEmail } = await import("@/lib/auth/userLookup");
    const account = await findUserByEmail("INVITEE@test.local");
    expect(account?.id).toBe(officer.id);
    expect(
      await bcrypt.compare("a-long-password", account!.passwordHash!)
    ).toBe(true);
    // A link works once.
    expect((await set()).status).toBe(400);
  });

  it("protects the last Super Admin and your own access", async () => {
    await expect(
      officers.updateOfficer(admin, admin.id, { isSuperAdmin: false })
    ).rejects.toThrow(/your own/);
    const other = { ...admin, id: "someone-else" };
    await expect(
      officers.updateOfficer(other, admin.id, { isActive: false })
    ).rejects.toThrow(/at least one/);
  });

  it("loads areas once and keeps abbreviations unique", async () => {
    const first = await areas.syncAreas(admin, "testland");
    expect(first.added).toBe(first.total);
    expect((await areas.syncAreas(admin, "Testland")).added).toBe(0);
    const all = await areas.listAreas();
    const id = (name: string) => all.find((a) => a.name === name)!.id;
    await areas.setAbbreviation(admin, id("North"), "nth");
    await expect(
      areas.setAbbreviation(admin, id("Upper"), "NTH")
    ).rejects.toThrow(/already used/);
  });

  it("gives an area to one officer per role, and frees it when they are switched off", async () => {
    const zonal = (await officers.listOfficers()).find(
      (o) => o.email === "zonal@test.local"
    )!;
    const { officer: second } = await officers.createOfficer(
      admin,
      newOfficer("second@test.local", ["ZONAL_OFFICER", "EXAMINATION_OFFICER"])
    );
    const north = (await areas.listAreas()).find((a) => a.name === "North")!.id;
    await officers.setOfficerAreas(admin, zonal.id, "ZONAL_OFFICER", [north]);
    await expect(
      officers.setOfficerAreas(admin, second.id, "ZONAL_OFFICER", [north])
    ).rejects.toThrow(/Already assigned/);
    await officers.setOfficerAreas(admin, second.id, "EXAMINATION_OFFICER", [
      north,
    ]);

    await prisma.refreshToken.create({
      data: {
        userId: zonal.id,
        platform: "ossg",
        tokenHash: `test-${zonal.id}`,
        familyId: "test",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const off = await officers.updateOfficer(admin, zonal.id, {
      isActive: false,
    });
    expect(off.areas).toEqual([]);
    expect(
      await prisma.refreshToken.count({
        where: { userId: zonal.id, revokedAt: null },
      })
    ).toBe(0);
    await officers.setOfficerAreas(admin, second.id, "ZONAL_OFFICER", [north]);

    // Removing the role takes its areas with it.
    const after = await officers.updateOfficer(admin, second.id, {
      roles: ["EXAMINATION_OFFICER"],
    });
    expect(after.areas.map((a) => a.role)).toEqual(["EXAMINATION_OFFICER"]);
  });

  it("versions settings and refuses a stale save", async () => {
    const before = await settings.getSetting("clearance.revenueCode");
    expect(before.version).toBe(0);
    const saved = await settings.updateSetting(
      admin,
      "clearance.revenueCode",
      "4-REAL",
      0
    );
    expect(saved).toMatchObject({ version: 1, value: "4-REAL" });
    await expect(
      settings.updateSetting(admin, "clearance.revenueCode", "OTHER", 0)
    ).rejects.toThrow(/Someone else/);
    await expect(
      settings.updateSetting(admin, "clearance.revenueCode", "", 1)
    ).rejects.toThrow();
    const entry = await prisma.ossgAuditLog.findFirst({
      where: { action: "SETTING_CHANGED" },
    });
    expect(entry).toMatchObject({
      actorEmail: admin.email,
      before: "LSG-CL-001",
      after: "4-REAL",
    });
  });

  it("shows each officer only what they may do", async () => {
    const { GET: me } = await import("@/app/api/v1/ossg/me/route");
    const list = await import("@/app/api/v1/ossg/officers/route");
    const all = await officers.listOfficers();
    const second = all.find((o) => o.email === "second@test.local")!;
    const off = all.find((o) => o.email === "zonal@test.local")!;

    signedInAs(second.id);
    const body = await (await me(request("/api/v1/ossg/me"))).json();
    expect(body.data.roles).toEqual(["EXAMINATION_OFFICER"]);
    expect(body.data.areas).toHaveLength(1);
    expect((await list.GET(request("/api/v1/ossg/officers"))).status).toBe(403);

    signedInAs(off.id);
    expect((await me(request("/api/v1/ossg/me"))).status).toBe(401);

    signedInAs(admin.id);
    expect((await list.GET(request("/api/v1/ossg/officers"))).status).toBe(200);
    const foreign = request(
      "/api/v1/ossg/officers",
      "POST",
      newOfficer("evil@test.local"),
      "https://evil.example"
    );
    expect((await list.POST(foreign)).status).toBe(403);
  });
});
