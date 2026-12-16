/**
 * What keeps official numbers unique: one lock per state while numbering, and one
 * counter per series. Used by the register, plan numbers and the settings guard.
 */
import { Prisma } from "@/ossg/host/db";
import { ValidationError } from "@/ossg/host/http";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import {
  OSSG_SERIES,
  PILLAR_SETTING_KEY,
  pillarLabel,
  SERIES_LABELS,
  SERIES_OF_FORMAT,
  type OssgSeriesName,
  type PlanFormatName,
} from "@/ossg/domain/numbering";
import type { OssgSettingValue } from "@/ossg/domain/settings";

type Tx = Prisma.TransactionClient;

export type CounterKind = `PILLAR:${OssgSeriesName}` | `PLAN:${OssgSeriesName}`;

/**
 * One numbering at a time in a state, held until the transaction ends. It is per
 * state and not per series because both series share one pillar register.
 */
export async function lockRegister(tx: Tx, stateId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ossg-register:${stateId}`}))`;
}

/** The state the Office works in, once its areas are loaded. */
export function findHomeState(db: Tx) {
  return db.ossgAdminArea.findFirst({
    where: {
      level: "STATE",
      name: { equals: OSSG_CONFIG.homeState, mode: "insensitive" },
    },
    select: { id: true, name: true },
  });
}

/** The next number to try: never below the starting point in the settings. */
export async function nextCounter(
  db: Tx,
  stateId: string,
  kind: CounterKind,
  start: number
): Promise<number> {
  const row = await db.ossgNumberCounter.findUnique({
    where: { stateId_kind: { stateId, kind } },
  });
  return Math.max(row?.next ?? start, start);
}

export async function saveCounter(
  tx: Tx,
  stateId: string,
  kind: CounterKind,
  next: number
): Promise<void> {
  await tx.ossgNumberCounter.upsert({
    where: { stateId_kind: { stateId, kind } },
    create: { stateId, kind, next },
    update: { next },
  });
}

/**
 * Refuses a starting number that was moved back into numbers already issued.
 * Numbering would skip them anyway; this tells the person saving why.
 */
export async function assertStartsNotIssued(
  tx: Tx,
  change:
    | {
        key: "numbering.pillar";
        before: OssgSettingValue<"numbering.pillar">;
        after: OssgSettingValue<"numbering.pillar">;
      }
    | {
        key: "numbering.plan";
        before: OssgSettingValue<"numbering.plan">;
        after: OssgSettingValue<"numbering.plan">;
      }
): Promise<void> {
  const state = await findHomeState(tx);
  if (!state) return;
  await lockRegister(tx, state.id);

  const issuedUpTo = async (kind: CounterKind) => {
    const row = await tx.ossgNumberCounter.findUnique({
      where: { stateId_kind: { stateId: state.id, kind } },
    });
    return (row?.next ?? 1) - 1;
  };
  const refuse = (message: string) => {
    throw new ValidationError({ [change.key]: [message] }, message);
  };

  if (change.key === "numbering.pillar") {
    for (const series of OSSG_SERIES) {
      const name = PILLAR_SETTING_KEY[series];
      const { start, prefix } = change.after[name];
      if (start === change.before[name].start) continue;
      const issued = await issuedUpTo(`PILLAR:${series}`);
      if (start <= issued) {
        refuse(
          `${SERIES_LABELS[series]} pillar numbers up to ${pillarLabel(prefix, issued)} are issued. Start at ${issued + 1} or higher.`
        );
      }
    }
    return;
  }

  for (const format of Object.keys(SERIES_OF_FORMAT) as PlanFormatName[]) {
    const { start } = change.after[format];
    if (start === change.before[format].start) continue;
    const series = SERIES_OF_FORMAT[format];
    const issued = await issuedUpTo(`PLAN:${series}`);
    if (start <= issued) {
      refuse(
        `${SERIES_LABELS[series]} plan numbers up to ${issued} are issued. Start at ${issued + 1} or higher.`
      );
    }
  }
}
