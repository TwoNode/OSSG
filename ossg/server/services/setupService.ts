import bcrypt from "bcryptjs";
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError, ValidationError } from "@/ossg/host/http";
import type { SetupInput } from "@/ossg/domain/setup";
import { writeAudit } from "@/ossg/server/services/auditService";
import { configuredSetupToken, isSetupToken } from "@/ossg/server/setupToken";

type Reader = Pick<Prisma.TransactionClient, "ossgOfficer">;

const CLOSED = "Setup is closed. Sign in instead.";

const hasSuperAdmin = async (db: Reader) =>
  (await db.ossgOfficer.count({
    where: { isSuperAdmin: true, isActive: true },
  })) > 0;

/**
 * Whether the setup page can be used: a setup token is set and no Super Admin
 * can sign in yet. Once one can, the page is closed for good.
 */
export async function setupIsOpen(): Promise<boolean> {
  return configuredSetupToken() !== null && !(await hasSuperAdmin(prisma));
}

/**
 * Creates the first Super Admin, with the password they chose, so they can sign
 * in at once. Whoever holds the setup token vouches for the address, so it is
 * marked verified. Refused when no token is set, when a Super Admin already
 * exists, and when the token is wrong. Two requests at the same moment cannot
 * both succeed: the second waits on a lock, then sees the first one's account.
 */
export async function createFirstSuperAdmin(
  input: SetupInput,
  ip?: string
): Promise<{ email: string }> {
  const expected = configuredSetupToken();
  if (!expected || (await hasSuperAdmin(prisma))) {
    throw new ConflictError(CLOSED);
  }
  if (!isSetupToken(input.token, expected)) {
    throw new ValidationError({
      token: { _errors: ["The setup token is not correct."] },
    });
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ossg-setup'))`;
    if (await hasSuperAdmin(tx)) throw new ConflictError(CLOSED);

    // An officer left over from before (for example a Super Admin who was switched off) is reused.
    const existing = await tx.ossgOfficer.findFirst({
      where: { email: { equals: input.email, mode: "insensitive" } },
      select: { id: true },
    });
    const data = {
      firstName: input.firstName,
      lastName: input.lastName,
      passwordHash,
      isSuperAdmin: true,
      isActive: true,
      emailVerified: true,
      emailVerifiedVia: "LINK",
    };
    const officer = existing
      ? await tx.ossgOfficer.update({ where: { id: existing.id }, data })
      : await tx.ossgOfficer.create({ data: { email: input.email, ...data } });

    await writeAudit(
      tx,
      {
        id: officer.id,
        email: officer.email,
        roles: [],
        isSuperAdmin: true,
        ip,
      },
      {
        action: "SUPER_ADMIN_SETUP",
        entity: "Officer",
        entityId: officer.id,
        after: {
          email: officer.email,
          firstName: officer.firstName,
          lastName: officer.lastName,
        },
      }
    );
    return { email: officer.email };
  });
}
