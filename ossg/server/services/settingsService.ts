import { prisma } from "@/ossg/host/db";
import { ConflictError, ValidationError } from "@/ossg/host/http";
import { Prisma } from "@/ossg/host/db";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { notifySuperAdmins } from "@/ossg/server/services/notificationService";
import { settingMessage } from "@/ossg/domain/notifications";
import { assertStartsNotIssued } from "@/ossg/server/services/counters";
import {
  OSSG_SETTINGS,
  PLACEHOLDER_REVENUE_CODE,
  type OssgSettingKey,
  type OssgSettingValue,
  type SettingView,
} from "@/ossg/domain/settings";

const SCOPE = "lagos";

/** Inside a transaction pass its client, so the read uses the same connection. */
export async function getSetting<K extends OssgSettingKey>(
  key: K,
  db: Prisma.TransactionClient = prisma
): Promise<SettingView<K>> {
  const row = await db.ossgSetting.findFirst({
    where: { scope: SCOPE, key },
    orderBy: { version: "desc" },
  });
  const entry = OSSG_SETTINGS[key];
  return {
    key,
    label: entry.label,
    value: (row?.value ?? entry.initial) as OssgSettingValue<K>,
    version: row?.version ?? 0,
    updatedAt: row?.createdAt ?? null,
    updatedBy: row?.createdByEmail ?? null,
  };
}

export async function getAllSettings(): Promise<SettingView[]> {
  return Promise.all(
    (Object.keys(OSSG_SETTINGS) as OssgSettingKey[]).map((key) =>
      getSetting(key)
    )
  );
}

/**
 * Saves a new version. `expectedVersion` is the version the person was looking
 * at, so two people cannot silently overwrite each other.
 */
export async function updateSetting(
  actor: OssgActor,
  key: OssgSettingKey,
  value: unknown,
  expectedVersion: number
): Promise<SettingView> {
  const parsed = OSSG_SETTINGS[key].schema.safeParse(value);
  if (!parsed.success) {
    throw new ValidationError(
      { [key]: parsed.error.issues.map((i) => i.message) },
      parsed.error.issues[0]?.message
    );
  }

  const stale = () =>
    new ConflictError(
      "Someone else changed this setting. Reload and try again."
    );

  try {
    await prisma.$transaction(async (tx) => {
      const current = await tx.ossgSetting.findFirst({
        where: { scope: SCOPE, key },
        orderBy: { version: "desc" },
      });
      if ((current?.version ?? 0) !== expectedVersion) throw stale();
      const before = current?.value ?? OSSG_SETTINGS[key].initial;
      if (key === "numbering.pillar" || key === "numbering.plan") {
        await assertStartsNotIssued(tx, {
          key,
          before,
          after: parsed.data,
        } as Parameters<typeof assertStartsNotIssued>[1]);
      }
      await tx.ossgSetting.create({
        data: {
          scope: SCOPE,
          key,
          version: expectedVersion + 1,
          value: parsed.data as Prisma.InputJsonValue,
          createdById: actor.id,
          createdByEmail: actor.email,
        },
      });
      await writeAudit(tx, actor, {
        action: "SETTING_CHANGED",
        entity: "Setting",
        entityId: key,
        before,
        after: parsed.data,
      });
      await notifySuperAdmins(tx, actor, [
        settingMessage(
          OSSG_SETTINGS[key].label,
          `${actor.firstName} ${actor.lastName}`.trim()
        ),
      ]);
    });
  } catch (err) {
    // Two saves of the same version at once: the unique index lets one through.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw stale();
    }
    throw err;
  }
  return getSetting(key);
}

export async function getSettingHistory(key: OssgSettingKey) {
  return prisma.ossgSetting.findMany({
    where: { scope: SCOPE, key },
    orderBy: { version: "desc" },
    take: 50,
    select: {
      version: true,
      value: true,
      createdByEmail: true,
      createdAt: true,
    },
  });
}

/** What still has to be set before real applications are accepted. */
export async function getReadiness(): Promise<string[]> {
  const [code, address, missingAbbreviations, surveyorGenerals] =
    await Promise.all([
      getSetting("clearance.revenueCode"),
      getSetting("verification.baseUrl"),
      prisma.ossgAdminArea.count({
        // An LCDA or ward without one prints its LGA's, so only these must be set.
        where: { level: { in: ["STATE", "LGA"] }, abbreviation: null },
      }),
      prisma.ossgOfficerRole.count({
        where: { role: "SURVEYOR_GENERAL", officer: { isActive: true } },
      }),
    ]);
  const areas = await prisma.ossgAdminArea.count();

  const problems: string[] = [];
  if (code.value === PLACEHOLDER_REVENUE_CODE) {
    problems.push("The Clearance revenue code is still the placeholder.");
  }
  if (areas === 0) {
    problems.push("The administrative areas have not been loaded.");
  } else if (missingAbbreviations > 0) {
    problems.push(
      `${missingAbbreviations} state or LGA ${missingAbbreviations === 1 ? "abbreviation is" : "abbreviations are"} missing.`
    );
  }
  if (surveyorGenerals === 0) {
    problems.push("No officer has the Surveyor General role.");
  }
  // Not a bar to applications, but it cannot be corrected on a plan once signed.
  if (address.version === 0) {
    problems.push(
      "The public verification address has not been confirmed. Every signed plan carries it in its QR code."
    );
  }
  return problems;
}
