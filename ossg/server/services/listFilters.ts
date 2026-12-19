/**
 * What a list's search box and filters ask the database. Each function turns the
 * text and the choices into conditions that are added to what the list already
 * shows, so a search can only narrow a list, never widen it past the officer's own.
 */
import type { Prisma } from "@/ossg/host/db";
import type { CaseStage } from "@/ossg/domain/cases";

/** The longest search text taken; the rest is cut. */
export const LIST_SEARCH_MAX = 100;

/**
 * Contains the text, in any letter case. The database reads % and _ as wildcards,
 * so they are escaped: a search for "50%" looks for those characters, not for "50".
 */
export const has = (text: string) => ({
  contains: text.replace(/[\\%_]/g, "\\$&"),
  mode: "insensitive" as const,
});

const clean = (q?: string) => (q ?? "").trim().slice(0, LIST_SEARCH_MAX);

/** Plans whose number, name on the plan or area holds the text, and/or that are at a stage. */
export function caseNarrowing(filter: {
  q?: string;
  stage?: CaseStage;
}): Prisma.OssgCaseWhereInput[] {
  const out: Prisma.OssgCaseWhereInput[] = [];
  const q = clean(filter.q);
  if (q) {
    out.push({
      OR: [
        { planNumber: has(q) },
        { nameOnPlan: has(q) },
        { area: { name: has(q) } },
      ],
    });
  }
  if (filter.stage) out.push({ stage: filter.stage });
  return out;
}

/** Clearances whose number, surveyor, SURCON number, company or any plan number holds the text. */
export function clearanceSearch(q?: string): Prisma.OssgClearanceWhereInput[] {
  const text = clean(q);
  if (!text) return [];
  return [
    {
      OR: [
        { number: has(text) },
        { surconNumber: has(text) },
        { surveyorName: has(text) },
        { surveyorCompany: has(text) },
        { plans: { some: { planNumber: has(text) } } },
      ],
    },
  ];
}

/** Log entries whose action, entity, record or officer's email holds the text, and/or of one entity. */
export function auditNarrowing(filter: {
  q?: string;
  entity?: string;
}): Prisma.OssgAuditLogWhereInput[] {
  const out: Prisma.OssgAuditLogWhereInput[] = [];
  const q = clean(filter.q);
  if (q) {
    out.push({
      OR: [
        { action: has(q.replace(/ /g, "_")) },
        { entity: has(q) },
        { entityId: has(q) },
        { actorEmail: has(q) },
      ],
    });
  }
  if (filter.entity) out.push({ entity: filter.entity });
  return out;
}
