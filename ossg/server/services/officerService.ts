import { prisma } from "@/ossg/host/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/ossg/host/http";
import type { OfficerView } from "@/ossg/domain/officers";
import { revokeSessions } from "@/ossg/host/authTables";
import { sendInviteEmail } from "@/ossg/server/inviteEmail";
import { createSetPasswordLink } from "@/ossg/server/invites";
import { Prisma } from "@/ossg/host/db";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { AREA_ROLES, type OssgRoleName } from "@/ossg/domain/roles";
import {
  accessMessages,
  areaMessages,
  officerAddedMessage,
} from "@/ossg/domain/notifications";
import {
  notify,
  notifySuperAdmins,
} from "@/ossg/server/services/notificationService";

const officerSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  phone: true,
  isSuperAdmin: true,
  directRoute: true,
  isActive: true,
  passwordHash: true,
  createdAt: true,
  roles: { select: { role: true } },
  areas: {
    select: {
      role: true,
      area: { select: { id: true, name: true, level: true } },
    },
  },
} satisfies Prisma.OssgOfficerSelect;

type OfficerRow = Prisma.OssgOfficerGetPayload<{
  select: typeof officerSelect;
}>;

/** What leaves the server: never the password hash, only whether one is set. */
function view({ passwordHash, roles, ...officer }: OfficerRow): OfficerView {
  return {
    ...officer,
    roles: roles.map((r) => r.role as OssgRoleName),
    hasPassword: !!passwordHash,
  };
}

export async function listOfficers(): Promise<OfficerView[]> {
  const rows = await prisma.ossgOfficer.findMany({
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: officerSelect,
  });
  return rows.map(view);
}

async function findOfficer(tx: Prisma.TransactionClient, id: string) {
  const row = await tx.ossgOfficer.findUnique({
    where: { id },
    select: officerSelect,
  });
  if (!row) throw new NotFoundError("Officer");
  return view(row);
}

/**
 * Emails a link to set a password. Returns whether the email left: the account
 * exists either way, and the link can be sent again.
 */
async function emailInvite(officer: {
  id: string;
  email: string;
  firstName: string;
}): Promise<boolean> {
  const url = await createSetPasswordLink(officer.id);
  if (process.env.NODE_ENV !== "production") {
    console.log(`[dev] OSSG set-password link for ${officer.email}: ${url}`);
  }
  const result = await sendInviteEmail({
    to: officer.email,
    firstName: officer.firstName,
    url,
  });
  return result.success;
}

export type NewOfficer = {
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  isSuperAdmin: boolean;
  directRoute: boolean;
  roles: OssgRoleName[];
};

const nameOf = (actor: OssgActor) =>
  `${actor.firstName} ${actor.lastName}`.trim();

const NO_ACCESS = { isSuperAdmin: false, directRoute: false, roles: [] };

const directRouteFor = (wanted: boolean, roles: OssgRoleName[]) =>
  wanted && roles.includes("CLEARANCE_OFFICER");

export async function createOfficer(actor: OssgActor, input: NewOfficer) {
  const email = input.email.trim().toLowerCase();
  const roles = [...new Set(input.roles)];

  const officer = await prisma.$transaction(async (tx) => {
    const taken = await tx.ossgOfficer.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    if (taken)
      throw new ConflictError("An officer with this email already exists");

    const created = await tx.ossgOfficer.create({
      data: {
        email,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        phone: input.phone?.trim() || null,
        isSuperAdmin: input.isSuperAdmin,
        directRoute: directRouteFor(input.directRoute, roles),
        // The Super Admin vouches for the address; only it receives the link.
        emailVerified: true,
        emailVerifiedVia: "LINK",
        roles: { create: roles.map((role) => ({ role })) },
      },
      select: officerSelect,
    });
    await writeAudit(tx, actor, {
      action: "OFFICER_CREATED",
      entity: "Officer",
      entityId: created.id,
      after: view(created),
    });
    // Waiting for them at their first sign-in.
    await notify(
      tx,
      actor,
      [created.id],
      accessMessages(NO_ACCESS, view(created), nameOf(actor))
    );
    // The other Super Admins are told who was added, and with what. A new Super
    // Admin already has their own message above.
    await notifySuperAdmins(
      tx,
      actor,
      [officerAddedMessage(view(created), nameOf(actor))],
      [created.id]
    );
    return view(created);
  });

  const emailSent = await emailInvite(officer);
  return { officer, emailSent };
}

export type OfficerChange = Partial<Omit<NewOfficer, "email">> & {
  isActive?: boolean;
};

export async function updateOfficer(
  actor: OssgActor,
  officerId: string,
  change: OfficerChange
) {
  if (officerId === actor.id) {
    if (change.isActive === false) {
      throw new ValidationError(
        { isActive: "own account" },
        "You cannot switch off your own account"
      );
    }
    if (change.isSuperAdmin === false) {
      throw new ValidationError(
        { isSuperAdmin: "own account" },
        "You cannot remove your own Super Admin access"
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    // One change to officers at a time, so two Super Admins cannot remove each other.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ossg-officers'))`;
    const before = await findOfficer(tx, officerId);
    const roles = change.roles ? [...new Set(change.roles)] : before.roles;
    const isSuperAdmin = change.isSuperAdmin ?? before.isSuperAdmin;
    const isActive = change.isActive ?? before.isActive;

    if (before.isSuperAdmin && (!isSuperAdmin || !isActive)) {
      const others = await tx.ossgOfficer.count({
        where: { id: { not: officerId }, isSuperAdmin: true, isActive: true },
      });
      if (others === 0) {
        throw new ConflictError(
          "There must be at least one active Super Admin"
        );
      }
    }

    if (change.roles) {
      await tx.ossgOfficerRole.deleteMany({
        where: { officerId, role: { notIn: roles } },
      });
      await tx.ossgOfficerRole.createMany({
        data: roles.map((role) => ({ officerId, role })),
        skipDuplicates: true,
      });
      // An area only means something with its role.
      await tx.ossgOfficerArea.deleteMany({
        where: { officerId, role: { notIn: roles } },
      });
    }
    // A switched-off officer keeps their roles but frees their areas for a successor.
    if (!isActive) {
      await tx.ossgOfficerArea.deleteMany({ where: { officerId } });
      await revokeSessions(tx, officerId);
    }

    await tx.ossgOfficer.update({
      where: { id: officerId },
      data: {
        firstName: change.firstName?.trim(),
        lastName: change.lastName?.trim(),
        phone:
          change.phone === undefined ? undefined : change.phone?.trim() || null,
        isSuperAdmin,
        isActive,
        directRoute: directRouteFor(
          change.directRoute ?? before.directRoute,
          roles
        ),
      },
    });

    const after = await findOfficer(tx, officerId);
    await writeAudit(tx, actor, {
      action: "OFFICER_CHANGED",
      entity: "Officer",
      entityId: officerId,
      before,
      after,
    });
    // Someone switched off cannot sign in to read it.
    if (after.isActive) {
      await notify(
        tx,
        actor,
        [officerId],
        accessMessages(before, after, nameOf(actor))
      );
    }
    return after;
  });
}

/** Replaces the areas an officer covers in one role. */
export async function setOfficerAreas(
  actor: OssgActor,
  officerId: string,
  role: OssgRoleName,
  areaIds: string[]
) {
  if (!AREA_ROLES.includes(role)) {
    throw new ValidationError(
      { role: "no areas" },
      "This role has no geographical areas"
    );
  }
  const wanted = [...new Set(areaIds)];

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('ossg-officers'))`;
    const before = await findOfficer(tx, officerId);
    if (!before.isActive) {
      throw new ValidationError({ officerId: "inactive" }, "Officer is off");
    }
    if (!before.roles.includes(role)) {
      throw new ValidationError(
        { role: "not held" },
        "Give the officer this role first"
      );
    }
    const known = await tx.ossgAdminArea.count({
      where: { id: { in: wanted } },
    });
    if (known !== wanted.length) throw new NotFoundError("Area");

    const taken = await tx.ossgOfficerArea.findMany({
      where: { role, areaId: { in: wanted }, officerId: { not: officerId } },
      select: {
        area: { select: { name: true } },
        officer: { select: { firstName: true, lastName: true } },
      },
    });
    if (taken.length > 0) {
      throw new ConflictError(
        `Already assigned: ${taken
          .map(
            (t) =>
              `${t.area.name} (${t.officer.firstName} ${t.officer.lastName})`
          )
          .join(", ")}`
      );
    }

    await tx.ossgOfficerArea.deleteMany({ where: { officerId, role } });
    await tx.ossgOfficerArea.createMany({
      data: wanted.map((areaId) => ({ officerId, role, areaId })),
    });

    const after = await findOfficer(tx, officerId);
    await writeAudit(tx, actor, {
      action: "OFFICER_AREAS_CHANGED",
      entity: "Officer",
      entityId: officerId,
      before: { role, areas: before.areas.filter((a) => a.role === role) },
      after: { role, areas: after.areas.filter((a) => a.role === role) },
    });
    const areasOf = (officer: OfficerView) =>
      officer.areas.filter((a) => a.role === role).map((a) => a.area);
    await notify(
      tx,
      actor,
      [officerId],
      areaMessages(role, areasOf(before), areasOf(after), nameOf(actor))
    );
    return after;
  });
}

export async function resendInvite(actor: OssgActor, officerId: string) {
  const officer = await prisma.ossgOfficer.findUnique({
    where: { id: officerId },
    select: { id: true, email: true, firstName: true, isActive: true },
  });
  if (!officer || !officer.isActive) throw new NotFoundError("Officer");
  await prisma.$transaction((tx) =>
    writeAudit(tx, actor, {
      action: "OFFICER_INVITE_SENT",
      entity: "Officer",
      entityId: officerId,
    })
  );
  return { emailSent: await emailInvite(officer) };
}
