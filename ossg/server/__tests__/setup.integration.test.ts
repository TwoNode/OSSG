/**
 * The first-run setup page against a real database. It EMPTIES the Ossg tables,
 * so it runs only against a database on this machine:
 *
 *   OSSG_TEST_DATABASE_URL=postgresql://... npx vitest run --project integration ossg
 */
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const url = process.env.OSSG_TEST_DATABASE_URL;
if (url) {
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) {
    throw new Error("OSSG_TEST_DATABASE_URL must point at this machine");
  }
  process.env.DATABASE_URL = url;
}

// The sign-in route sets its cookies through next/headers, which only works inside a real request.
const cookieJar = vi.hoisted(() => ({
  set: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => cookieJar,
  headers: async () => new Headers(),
}));

// Each account costs a few password hashes (cost 12), which is slow on a small machine.
vi.setConfig({ testTimeout: 30_000 });

const TOKEN = "0123456789abcdef".repeat(4);

describe.skipIf(!url)("OSSG first-run setup", () => {
  let prisma: typeof import("@/lib/prisma").default;
  let route: typeof import("@/app/api/v1/ossg/setup/route");

  const form = (over: Record<string, unknown> = {}) => ({
    token: TOKEN,
    firstName: "Ada",
    lastName: "Okoye",
    email: "Ada@Example.com",
    password: "a long enough password",
    ...over,
  });
  const request = (
    method: "GET" | "POST",
    body?: unknown,
    opts: { origin?: string | null; ip?: string } = {}
  ) =>
    new NextRequest("http://localhost:3000/api/v1/ossg/setup", {
      method,
      headers: {
        host: "localhost:3000",
        ...(opts.origin === null
          ? {}
          : { origin: opts.origin ?? "http://localhost:3000" }),
        "x-real-ip": opts.ip ?? "203.0.113.7",
        "content-type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const post = (body: unknown, opts?: Parameters<typeof request>[2]) =>
    route.POST(request("POST", body, opts));
  const open = async () =>
    (await (await route.GET(request("GET"))).json()).data.open as boolean;

  beforeAll(async () => {
    prisma = (await import("@/lib/prisma")).default;
    route = await import("@/app/api/v1/ossg/setup/route");
  });

  beforeEach(async () => {
    vi.stubEnv("SETUP_TOKEN", TOKEN);
    await prisma.$executeRawUnsafe(
      `TRUNCATE "OssgOfficer", "OssgAuditLog" CASCADE`
    );
    await prisma.loginAttempt.deleteMany({});
    await prisma.passwordResetToken.deleteMany({ where: { platform: "ossg" } });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("is open with a token set and no Super Admin", async () => {
    expect(await open()).toBe(true);
  });

  it("is closed without a token, and with one that is too short", async () => {
    vi.stubEnv("SETUP_TOKEN", "");
    expect(await open()).toBe(false);
    vi.stubEnv("SETUP_TOKEN", "short");
    expect(await open()).toBe(false);
    const res = await post(form({ token: "short" }));
    expect(res.status).toBe(409);
    expect(await prisma.ossgOfficer.count()).toBe(0);
  });

  it("creates the Super Admin, who can sign in with the chosen password", async () => {
    const res = await post(form());
    expect(res.status).toBe(201);
    expect((await res.json()).data).toEqual({ email: "ada@example.com" });

    const officer = await prisma.ossgOfficer.findUniqueOrThrow({
      where: { email: "ada@example.com" },
    });
    expect(officer).toMatchObject({
      firstName: "Ada",
      lastName: "Okoye",
      isSuperAdmin: true,
      isActive: true,
      emailVerified: true,
    });
    expect(officer.passwordHash).not.toBeNull();
    expect(officer.passwordHash).not.toContain("long enough");
    expect(
      await bcrypt.compare("a long enough password", officer.passwordHash!)
    ).toBe(true);

    const audit = await prisma.ossgAuditLog.findMany();
    expect(audit).toHaveLength(1);
    expect(audit[0]).toMatchObject({
      action: "SUPER_ADMIN_SETUP",
      actorId: officer.id,
      ip: "203.0.113.7",
    });
    expect(JSON.stringify(audit[0])).not.toContain("long enough");
    expect(JSON.stringify(audit[0])).not.toContain(TOKEN);

    const { POST: login } = await import("@/app/api/v1/auth/login/route");
    const signIn = (password: string) =>
      login(
        new NextRequest("http://localhost:3000/api/v1/auth/login", {
          method: "POST",
          headers: {
            host: "localhost:3000",
            origin: "http://localhost:3000",
            "content-type": "application/json",
            "x-real-ip": "203.0.113.50",
          },
          body: JSON.stringify({
            platform: "ossg",
            email: "ada@example.com",
            password,
          }),
        })
      );
    expect((await signIn("a long enough password")).status).toBe(200);
    expect((await signIn("not the password")).status).toBe(401);
  });

  it("refuses a wrong token and creates nothing", async () => {
    const res = await post(form({ token: TOKEN.replace("0", "1") }));
    expect(res.status).toBe(400);
    expect(JSON.stringify(await res.json())).toContain(
      "setup token is not correct"
    );
    expect(await prisma.ossgOfficer.count()).toBe(0);
    expect(await prisma.ossgAuditLog.count()).toBe(0);
  });

  it("refuses a form with a missing or invalid field", async () => {
    for (const bad of [
      { email: "nope" },
      { password: "short" },
      { firstName: "" },
    ]) {
      expect((await post(form(bad))).status).toBe(400);
    }
    expect(await prisma.ossgOfficer.count()).toBe(0);
  });

  it("closes for good once a Super Admin exists, even for the right token", async () => {
    expect((await post(form())).status).toBe(201);
    expect(await open()).toBe(false);
    const second = await post(form({ email: "other@example.com" }));
    expect(second.status).toBe(409);
    expect(await prisma.ossgOfficer.count()).toBe(1);
    expect(await prisma.ossgAuditLog.count()).toBe(1);
  });

  it("lets only one of two simultaneous submissions through", async () => {
    const results = await Promise.all([
      post(form({ email: "one@example.com" }), { ip: "203.0.113.1" }),
      post(form({ email: "two@example.com" }), { ip: "203.0.113.2" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await prisma.ossgOfficer.count({ where: { isSuperAdmin: true } })
    ).toBe(1);
  });

  it("opens again if every Super Admin is switched off, and reuses that officer", async () => {
    expect((await post(form())).status).toBe(201);
    await prisma.ossgOfficer.updateMany({ data: { isActive: false } });
    expect(await open()).toBe(true);
    const res = await post(form({ email: "ADA@example.com", lastName: "Eze" }));
    expect(res.status).toBe(201);
    const all = await prisma.ossgOfficer.findMany();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({
      isActive: true,
      isSuperAdmin: true,
      lastName: "Eze",
    });
  });

  it("blocks a request from another site", async () => {
    const res = await post(form(), { origin: "https://evil.example" });
    expect(res.status).toBe(403);
    const none = await post(form(), { origin: null });
    expect(none.status).toBe(403);
    expect(await prisma.ossgOfficer.count()).toBe(0);
  });

  it("limits wrong guesses from one address", async () => {
    const wrong = form({ token: "z".repeat(40) });
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      statuses.push((await post(wrong, { ip: "198.51.100.9" })).status);
    }
    expect(statuses.slice(0, 8)).toEqual(Array(8).fill(400));
    expect(statuses.slice(8)).toEqual([429, 429]);
    // The right token from that address is refused too while it is limited.
    expect((await post(form(), { ip: "198.51.100.9" })).status).toBe(429);
    // Another address is not affected.
    expect((await post(form(), { ip: "198.51.100.10" })).status).toBe(201);
  });
});
