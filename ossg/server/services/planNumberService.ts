/**
 * Official plan numbers, written in the format the settings give
 * (ossg/docs/platform.md "Numbering"). Called inside the approving transaction.
 */
import type { Prisma } from "@/ossg/host/db";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/ossg/host/http";
import { isPlanNumberTaken } from "@/ossg/host/plans";
import {
  planNumberText,
  SERIES_OF_FORMAT,
  type PlanFormatName,
} from "@/ossg/domain/numbering";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  lockRegister,
  nextCounter,
  saveCounter,
} from "@/ossg/server/services/counters";
import { getSetting } from "@/ossg/server/services/settingsService";

type Tx = Prisma.TransactionClient;

/** How far to look past numbers that are already in use before giving up. */
const MAX_TRIES = 1000;

/**
 * A number names the LCDA when it has an abbreviation, and otherwise the LGA.
 * A ward uses the LCDA it sits in, or the LGA when it has no LCDA. A ward's own
 * abbreviation is not used. Only the state and the LGAs have to be set.
 */
async function abbreviations(tx: Tx, stateId: string, areaId: string) {
  const areas = await tx.ossgAdminArea.findMany({
    where: { stateId },
    select: { id: true, level: true, parentId: true, abbreviation: true },
  });
  const byId = new Map(areas.map((a) => [a.id, a]));
  const chain = [];
  for (
    let node = byId.get(areaId);
    node;
    node = node.parentId ? byId.get(node.parentId) : undefined
  ) {
    chain.push(node);
  }
  if (chain.length === 0) throw new NotFoundError("Area");

  const lcda = chain.find((a) => a.level === "LCDA");
  const lga = chain.find((a) => a.level === "LGA");
  return {
    state: byId.get(stateId)?.abbreviation ?? null,
    area: lcda?.abbreviation ?? lga?.abbreviation ?? null,
  };
}

export type IssuePlanNumberInput = {
  stateId: string;
  format: PlanFormatName;
  /** The ward, LCDA or LGA the parcel is in. */
  areaId: string;
  planRef: string;
  /** What the officer typed, keyed by the label in the format (for example "Plot Number"). */
  values: Record<string, string>;
};

/**
 * Gives a parcel its plan number, or returns the one it already has: a returned
 * plan keeps its number. Null when the format is switched off.
 */
export async function issuePlanNumber(
  tx: Tx,
  actor: OssgActor,
  input: IssuePlanNumberInput
) {
  const { stateId, format, areaId, planRef, values } = input;
  await lockRegister(tx, stateId);

  const existing = await tx.ossgPlanNumber.findUnique({ where: { planRef } });
  if (existing) return { number: existing.number, isNew: false };

  const setting = await getSetting("numbering.plan", tx);
  const rule = setting.value[format];
  if (!rule.enabled) return null;

  const series = SERIES_OF_FORMAT[format];
  const names = await abbreviations(tx, stateId, areaId);
  let counter = await nextCounter(tx, stateId, `PLAN:${series}`, rule.start);

  for (let tries = 0; tries < MAX_TRIES; tries++, counter++) {
    const text = planNumberText(rule.segments, { ...names, counter, values });
    if (!text.ok) {
      throw new ValidationError(
        { planNumber: text.problems },
        text.problems[0]
      );
    }
    const taken =
      (await tx.ossgPlanNumber.findUnique({
        where: { stateId_number: { stateId, number: text.number } },
        select: { id: true },
      })) || (await isPlanNumberTaken(tx, text.number));
    if (taken) continue;

    await tx.ossgPlanNumber.create({
      data: {
        stateId,
        series,
        counter,
        number: text.number,
        areaId,
        planRef,
      },
    });
    await saveCounter(tx, stateId, `PLAN:${series}`, counter + 1);
    await writeAudit(tx, actor, {
      action: "PLAN_NUMBER_ISSUED",
      entity: "Plan",
      entityId: planRef,
      after: { series, number: text.number },
    });
    return {
      number: text.number,
      isNew: true,
      formatVersion: setting.version,
    };
  }

  throw new ConflictError(
    "The next 1,000 plan numbers are all in use. Raise the starting number."
  );
}

/**
 * Writes a plan's number again after an officer changed its property type, its
 * values or where it lies. The counter stays: only what depends on those (the
 * values, and the LGA or LCDA abbreviation) is written again, in the format the
 * settings give now. A plan that never had a number is given one. Throws when the
 * new text is already another plan's number.
 */
export async function reissuePlanNumber(
  tx: Tx,
  actor: OssgActor,
  input: IssuePlanNumberInput
): Promise<{ number: string | null; before: string | null }> {
  const { stateId, format, areaId, planRef, values } = input;
  await lockRegister(tx, stateId);

  const existing = await tx.ossgPlanNumber.findUnique({ where: { planRef } });
  if (!existing) {
    const issued = await issuePlanNumber(tx, actor, input);
    return { number: issued?.number ?? null, before: null };
  }

  const setting = await getSetting("numbering.plan", tx);
  const rule = setting.value[format];
  if (!rule.enabled) {
    throw new ValidationError(
      { planNumber: ["This property type's plan number is switched off."] },
      "This property type's plan number is switched off."
    );
  }
  const names = await abbreviations(tx, stateId, areaId);
  const text = planNumberText(rule.segments, {
    ...names,
    counter: existing.counter,
    values,
  });
  if (!text.ok) {
    throw new ValidationError({ planNumber: text.problems }, text.problems[0]);
  }

  if (text.number !== existing.number) {
    const taken =
      (await tx.ossgPlanNumber.findFirst({
        where: { stateId, number: text.number, id: { not: existing.id } },
        select: { id: true },
      })) || (await isPlanNumberTaken(tx, text.number));
    if (taken) {
      throw new ConflictError(
        `The plan number ${text.number} is already in use.`
      );
    }
  }
  if (text.number !== existing.number || areaId !== existing.areaId) {
    await tx.ossgPlanNumber.update({
      where: { id: existing.id },
      data: { number: text.number, areaId },
    });
  }
  if (text.number !== existing.number) {
    await writeAudit(tx, actor, {
      action: "PLAN_NUMBER_AMENDED",
      entity: "Plan",
      entityId: planRef,
      before: { number: existing.number },
      after: { number: text.number },
    });
  }
  return { number: text.number, before: existing.number };
}
