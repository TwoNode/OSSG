/**
 * Who is told about a change, against a real database. It EMPTIES Ossg tables,
 * so it runs only against a database on this machine:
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

describe.skipIf(!url)("OSSG notifications", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let officers: typeof import("@/ossg/server/services/officerService");
  let settings: typeof import("@/ossg/server/services/settingsService");
  let notifications: typeof import("@/ossg/server/services/notificationService");

  type Actor = Parameters<typeof officers.createOfficer>[0];
  let ada: Actor;
  let bola: Actor;

  const admin = async (firstName: string): Promise<Actor> => {
    const row = await prisma.ossgOfficer.create({
      data: {
        email: `${firstName.toLowerCase()}@test.local`,
        firstName,
        lastName: "Admin",
        isSuperAdmin: true,
      },
    });
    return { ...row, roles: [] };
  };

  const titlesFor = async (officerId: string) =>
    (await notifications.listNotifications(officerId, 1)).rows
      .map((row) => row.title)
      .sort();

  const newOfficer = async () =>
    (
      await officers.createOfficer(ada, {
        email: "new@test.local",
        firstName: "New",
        lastName: "Officer",
        isSuperAdmin: false,
        directRoute: false,
        roles: ["ZONAL_OFFICER"],
      })
    ).officer;

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    officers = await import("@/ossg/server/services/officerService");
    settings = await import("@/ossg/server/services/settingsService");
    notifications = await import("@/ossg/server/services/notificationService");
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgOfficerRole", "OssgOfficerArea", "OssgAdminArea", "OssgSetting", "OssgAuditLog", "OssgNotification" CASCADE`
    );
    ada = await admin("Ada");
    bola = await admin("Bola");
  });

  it("tells a new officer their role, and not the person who added them", async () => {
    const officer = await newOfficer();
    expect(await titlesFor(officer.id)).toEqual(["New role"]);
    expect(await titlesFor(ada.id)).toEqual([]);
  });

  it("tells an officer about role and area changes", async () => {
    const officer = await newOfficer();
    const area = await prisma.ossgAdminArea.create({
      data: { level: "LGA", name: "Ikeja", key: "x|ikeja", stateId: "x" },
    });
    await officers.setOfficerAreas(ada, officer.id, "ZONAL_OFFICER", [area.id]);
    await officers.updateOfficer(ada, officer.id, {
      roles: ["CLEARANCE_OFFICER"],
    });
    expect(await titlesFor(officer.id)).toEqual(
      ["New area", "New role", "New role", "Role removed"].sort()
    );
  });

  it("says nothing for a change that leaves access as it was", async () => {
    const officer = await newOfficer();
    await officers.updateOfficer(ada, officer.id, { phone: "0800" });
    expect(await titlesFor(officer.id)).toEqual(["New role"]);
  });

  it("tells the other Super Admins about a saved setting", async () => {
    await settings.updateSetting(ada, "clearance.revenueCode", "4020099", 0);
    expect(await titlesFor(bola.id)).toEqual(["Setting changed"]);
    expect(await titlesFor(ada.id)).toEqual([]);
  });

  it("tells nobody when the change is refused", async () => {
    await expect(
      settings.updateSetting(ada, "clearance.revenueCode", "4020099", 7)
    ).rejects.toThrow();
    expect(await titlesFor(bola.id)).toEqual([]);
  });

  it("lets an officer mark only their own as read", async () => {
    const officer = await newOfficer();
    const [row] = (await notifications.listNotifications(officer.id, 1)).rows;

    await expect(notifications.markRead(bola.id, row.id)).rejects.toThrow();
    await notifications.markAllRead(bola.id);
    expect((await notifications.listNotifications(officer.id, 1)).unread).toBe(
      1
    );

    await notifications.markRead(officer.id, row.id);
    await notifications.markRead(officer.id, row.id);
    expect((await notifications.listNotifications(officer.id, 1)).unread).toBe(
      0
    );
  });
});
