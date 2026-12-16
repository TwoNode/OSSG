/**
 * Creates the first OSSG Super Admin, or gives an existing officer that access,
 * and prints a set-password link (valid 72 hours). Everyone after the first is
 * added on the Officers screen.
 *
 *   DATABASE_URL=... npx tsx ossg/scripts/create-super-admin.ts <email> <first> <last>
 */
import { prisma } from "../host/db";
import { createSetPasswordLink } from "../server/invites";

async function main() {
  const [email, firstName, lastName] = process.argv.slice(2);
  if (!email?.includes("@") || !firstName || !lastName) {
    console.error(
      "Usage: npx tsx ossg/scripts/create-super-admin.ts <email> <first> <last>"
    );
    process.exit(1);
  }
  try {
    const officer = await prisma.ossgOfficer.upsert({
      where: { email: email.toLowerCase() },
      update: { isSuperAdmin: true, isActive: true },
      create: {
        email: email.toLowerCase(),
        firstName,
        lastName,
        isSuperAdmin: true,
        emailVerified: true,
        emailVerifiedVia: "LINK",
      },
    });
    await prisma.ossgAuditLog.create({
      data: {
        actorEmail: "command line",
        actorRoles: [],
        action: "SUPER_ADMIN_BOOTSTRAPPED",
        entity: "Officer",
        entityId: officer.id,
      },
    });
    console.log(`Super Admin: ${officer.email}`);
    console.log(`Set a password: ${await createSetPasswordLink(officer.id)}`);
  } finally {
    await prisma.$disconnect();
  }
}

void main();
