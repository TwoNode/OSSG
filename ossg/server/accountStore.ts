/**
 * OSSG's side of the host's shared sign-in (login, password reset, sessions).
 * The host's lib/auth/userLookup.ts calls this for Platform.OSSG, so officer
 * data is only ever touched by code in this folder.
 */
import { prisma } from "@/ossg/host/db";
import { OssgSessionRole, type NativeAuthUser } from "@/ossg/host/platform";

type Officer = NonNullable<
  Awaited<ReturnType<typeof prisma.ossgOfficer.findUnique>>
>;

const toAuthUser = (u: Officer): NativeAuthUser => ({
  id: u.id,
  email: u.email,
  firstName: u.firstName,
  lastName: u.lastName,
  passwordHash: u.passwordHash,
  // What an officer may do is read per request (server/withOssg.ts).
  role: u.isSuperAdmin ? OssgSessionRole.SUPERADMIN : OssgSessionRole.OFFICER,
  isActive: u.isActive,
  emailVerified: u.emailVerified,
  emailVerifiedVia: u.emailVerifiedVia,
  createdAt: u.createdAt,
  phone: u.phone,
});

const insensitive = (email: string) => ({
  equals: email,
  mode: "insensitive" as const,
});

export const ossgAccounts = {
  async findByEmail(email: string): Promise<NativeAuthUser | null> {
    const officer =
      (await prisma.ossgOfficer.findUnique({ where: { email } })) ??
      (await prisma.ossgOfficer.findFirst({
        where: { email: insensitive(email) },
      }));
    return officer ? toAuthUser(officer) : null;
  },

  async findById(id: string): Promise<NativeAuthUser | null> {
    const officer = await prisma.ossgOfficer.findUnique({ where: { id } });
    return officer ? toAuthUser(officer) : null;
  },

  async setPasswordHash(id: string, passwordHash: string | null) {
    await prisma.ossgOfficer.update({ where: { id }, data: { passwordHash } });
  },

  async emailInUse(email: string): Promise<boolean> {
    return !!(await prisma.ossgOfficer.findFirst({
      where: { email: insensitive(email) },
      select: { id: true },
    }));
  },
};
