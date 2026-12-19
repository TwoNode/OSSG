/**
 * The officers' side of a Clearance application from Surfboard: the queue, the
 * detail, the Charting and Clearance approvals, queries and closing. The last
 * approval gives the official numbers and writes them back onto the plans.
 */
import { randomBytes } from "crypto";
import { prisma, type Prisma } from "@/ossg/host/db";
import { ConflictError, ForbiddenError, NotFoundError } from "@/ossg/host/http";
import {
  completeHold,
  planFileLink,
  releaseHold,
  setHoldState,
  type OfficialNumbers,
} from "@/ossg/host/surfboardPlans";
import {
  FORMAT_OF_PROPERTY,
  mayAmendApproved,
  mayClearDirectly,
  noNameText,
  type PropertyType,
} from "@/ossg/domain/clearance";
import type { Point } from "@/ossg/domain/matching";
import {
  applicationStage,
  type ApplicationDetail,
  type ApplicationPage,
} from "@/ossg/domain/applicationViews";
import {
  approvalRefusal,
  approvalRolesOf,
  DIRECT_CLEARANCE_COLOUR,
  mayReviewApplications,
  maySeeClearanceMap,
  type ApplicationStatus,
  type ApprovalRole,
} from "@/ossg/domain/surfboardClearance";
import { OSSG_ROLE_LABELS } from "@/ossg/domain/roles";
import type { OssgActor } from "@/ossg/server/withOssg";
import { sendApplicationEmail } from "@/ossg/server/applicationEmail";
import { askedAll } from "@/ossg/server/services/clearanceService";
import { readApplicationNames } from "@/ossg/server/services/clearanceAmend";
import { resultSheetUrl } from "@/ossg/server/resultLink";
import { writeAudit } from "@/ossg/server/services/auditService";
import { APPLICATION_PAGE_SIZE } from "@/ossg/server/services/applicationService";
import { parcelOnMap } from "@/ossg/server/services/mapService";
import {
  buildDetail,
  CALLS_SURFBOARD,
  loadApplication,
  toRow,
  type PlanSnapshot,
} from "@/ossg/server/services/applicationView";
import { invalid } from "@/ossg/server/services/caseRules";
import { notify } from "@/ossg/server/services/notificationService";
import { issuePlanNumber } from "@/ossg/server/services/planNumberService";
import {
  AmbiguousCornersError,
  numberCorners,
  numberingTransaction,
} from "@/ossg/server/services/registerService";
import { getSetting } from "@/ossg/server/services/settingsService";
import { clearanceSearch } from "@/ossg/server/services/listFilters";

export type ReviewView = "waiting" | "queried" | "approved" | "closed";

const STATUS_OF_VIEW: Record<ReviewView, ApplicationStatus[]> = {
  waiting: ["SUBMITTED"],
  queried: ["QUERIED"],
  approved: ["APPROVED"],
  closed: ["CLOSED"],
};

/** Reading and acting needs a Clearance role (or the Super Admin). */
function mustReview(actor: OssgActor) {
  if (!mayReviewApplications(actor)) throw new ForbiddenError();
}

const surveyorPath = (id: string) => `/surfboard/dashboard/clearance/${id}`;

/** The older submission first, as officers work through the queue in turn. */
export async function reviewQueue(
  actor: OssgActor,
  view: ReviewView,
  page: number,
  q?: string
): Promise<ApplicationPage> {
  mustReview(actor);
  const where: Prisma.OssgClearanceWhereInput = {
    AND: [
      { source: "SURFBOARD", status: { in: STATUS_OF_VIEW[view] } },
      ...clearanceSearch(q),
    ],
  };
  const [rows, total] = await Promise.all([
    prisma.ossgClearance.findMany({
      where,
      orderBy:
        view === "approved" || view === "closed"
          ? { updatedAt: "desc" }
          : { submittedAt: "asc" },
      skip: (page - 1) * APPLICATION_PAGE_SIZE,
      take: APPLICATION_PAGE_SIZE,
      include: {
        plans: { orderBy: { position: "asc" } },
        queries: true,
        approvals: true,
        payments: true,
      },
    }),
    prisma.ossgClearance.count({ where }),
  ]);
  return {
    rows: rows.map(toRow),
    total,
    page,
    pageSize: APPLICATION_PAGE_SIZE,
  };
}

/**
 * Applications where it is this officer's turn to approve: the count on the sidebar.
 * Not the whole "waiting" view, which also holds the ones they have approved already
 * or that wait for the Charting Officer.
 */
export async function applicationsWaitingFor(
  actor: OssgActor
): Promise<number> {
  if (approvalRolesOf(actor.roles).length === 0) return 0;
  const rows = await prisma.ossgClearance.findMany({
    where: { source: "SURFBOARD", status: "SUBMITTED" },
    select: {
      status: true,
      approvals: { where: { voidedAt: null }, select: { role: true } },
    },
  });
  return rows.filter((row) => turnOf(actor, row).role !== null).length;
}

/** The role this officer approves as now, or why they cannot. */
function turnOf(
  actor: OssgActor,
  found: { status: string; approvals: { role: string }[] }
): { role: ApprovalRole | null; refusal: string | null } {
  const mine = approvalRolesOf(actor.roles);
  if (mine.length === 0) {
    return { role: null, refusal: "You do not hold a Clearance role." };
  }
  let refusal: string | null = null;
  for (const role of mine) {
    const why = approvalRefusal({
      role,
      officer: { roles: actor.roles, directRoute: actor.directRoute },
      status: found.status as ApplicationStatus,
      approved: found.approvals.map((a) => a.role as ApprovalRole),
    });
    if (!why) return { role, refusal: null };
    refusal ??= why;
  }
  return { role: null, refusal };
}

async function foundOrThrow(id: string) {
  const found = await loadApplication(id);
  if (!found || found.source !== "SURFBOARD") {
    throw new NotFoundError("Application");
  }
  return found;
}

export async function reviewDetail(
  actor: OssgActor,
  id: string
): Promise<ApplicationDetail> {
  mustReview(actor);
  const found = await foundOrThrow(id);
  const detail = await buildDetail(found);
  const open = found.status === "SUBMITTED" || found.status === "QUERIED";
  const turn = turnOf(actor, found);
  detail.can = {
    pay: false,
    delete: false,
    answer: false,
    approveAs: turn.role,
    refusal: turn.refusal,
    query:
      found.status === "SUBMITTED" && approvalRolesOf(actor.roles).length > 0,
    close: actor.isSuperAdmin && open,
    amend:
      found.status === "APPROVED" && mayAmendApproved(actor)
        ? { asks: await askedAll() }
        : null,
    name: open && mayAmendApproved(actor),
  };
  detail.resultUrl =
    found.status === "APPROVED" && mayAmendApproved(actor)
      ? resultSheetUrl(found.id)
      : null;
  return detail;
}

/**
 * A short link to one file of one plan. Only files the application kept when it
 * was submitted can be asked for: what the surveyor sees now is not what the
 * officers are deciding on.
 */
export async function fileLink(
  actor: OssgActor,
  id: string,
  planId: string,
  kind: "PDF" | "CAD",
  index: number
): Promise<{ url: string }> {
  mustReview(actor);
  const found = await foundOrThrow(id);
  const plan = found.plans.find((p) => p.id === planId);
  const snapshot = plan?.snapshot as unknown as PlanSnapshot | undefined;
  const stored = (kind === "PDF" ? snapshot?.pdfFiles : snapshot?.cadFiles)?.[
    index
  ];
  if (!plan || !snapshot || !stored) throw new NotFoundError("File");
  const name = `${snapshot.planNumber.replace(/[\\/]/g, "_")}-${index + 1}`;
  return { url: await planFileLink(stored, name) };
}

async function freshNumber(tx: Prisma.TransactionClient, prefix: string) {
  for (let tries = 0; tries < 5; tries++) {
    const number = prefix + randomBytes(4).toString("hex").toUpperCase();
    const taken = await tx.ossgClearance.findUnique({
      where: { number },
      select: { id: true },
    });
    if (!taken) return number;
  }
  throw new ConflictError("No free Clearance Number was found. Try again.");
}

const changed = () =>
  new ConflictError("This application changed. Reload and try again.");

async function officersOf(tx: Prisma.TransactionClient, role: ApprovalRole) {
  const found = await tx.ossgOfficerRole.findMany({
    where: { role, officer: { isActive: true } },
    select: { officerId: true },
  });
  return found.map((f) => f.officerId);
}

/**
 * Records this officer's approval. The Charting Officer's goes first and only
 * hands the application on; the Clearance Officer's finishes it, giving every
 * pillar number, plan number and the Clearance Number together, or none.
 */
export async function approveApplication(
  actor: OssgActor,
  id: string,
  input: { version: number; picks?: Record<string, Record<string, string>> }
): Promise<{ id: string; number: string | null; finished: boolean }> {
  mustReview(actor);
  // Read before the transaction: it asks Surfboard for the files.
  if (mayAmendApproved(actor)) await readApplicationNames(actor, id);
  const result = await numberingTransaction(async (tx) => {
    const found = await tx.ossgClearance.findUnique({
      where: { id },
      include: {
        plans: { orderBy: { position: "asc" } },
        approvals: { where: { voidedAt: null } },
      },
    });
    if (!found || found.source !== "SURFBOARD") {
      throw new NotFoundError("Application");
    }
    if (found.version !== input.version) throw changed();
    const turn = turnOf(actor, found);
    if (!turn.role) throw new ConflictError(turn.refusal!);
    if (turn.role === "CLEARANCE_OFFICER") {
      const unnamed = found.plans.filter((p) => !p.nameOnPlan.trim());
      if (unnamed.length)
        throw new ConflictError(noNameText(unnamed[0].position));
    }
    // Holds the application still while the officer decides.
    const held = await tx.ossgClearance.updateMany({
      where: { id, status: "SUBMITTED", version: input.version },
      data: { version: { increment: 1 } },
    });
    if (held.count === 0) throw changed();

    const name = `${actor.firstName} ${actor.lastName}`.trim();
    await tx.ossgClearanceApproval.create({
      data: {
        clearanceId: id,
        role: turn.role,
        officerId: actor.id,
        officerName: name,
      },
    });

    if (turn.role === "CLEARANCE_CHARTING") {
      await writeAudit(tx, actor, {
        action: "APPLICATION_CHARTING_APPROVED",
        entity: "Clearance",
        entityId: id,
        after: { surconNumber: found.surconNumber },
      });
      await notify(tx, actor, await officersOf(tx, "CLEARANCE_OFFICER"), [
        {
          title: "Ready for the Clearance Officer",
          body: `${found.surconNumber}: charting approved by ${name}.`,
          link: `/ossg/clearance-applications/${id}`,
        },
      ]);
      return { number: null, finished: false, found, given: [] };
    }

    const fees = await getSetting("clearance.fees", tx);
    const prefix = await getSetting("clearance.numberPrefix", tx);
    let versions = { tolerance: 0, numbering: 0 };
    const official: OfficialNumbers[] = [];
    /** What the surveyor is told: each survey with its new numbers. */
    const given: string[] = [];
    for (const plan of found.plans) {
      const picks = {
        ...((plan.picks ?? {}) as Record<string, string>),
        ...(input.picks?.[plan.id] ?? {}),
      };
      let numbered;
      try {
        numbered = await numberCorners(tx, actor, {
          stateId: found.stateId!,
          series: "CLEARANCE",
          planRef: plan.id,
          crs: plan.crs,
          corners: plan.corners as unknown as Point[],
          picks: picks as unknown as Record<number, string>,
        });
      } catch (err) {
        if (!(err instanceof AmbiguousCornersError)) throw err;
        // The officer chooses: each corner says which plan it belongs to.
        throw new AmbiguousCornersError(
          err.corners.map((c) => ({
            ...c,
            planId: plan.id,
            position: plan.position,
          })) as never
        );
      }
      const planNumber = await issuePlanNumber(tx, actor, {
        stateId: found.stateId!,
        format: FORMAT_OF_PROPERTY[plan.propertyType as PropertyType],
        areaId: plan.areaId,
        planRef: plan.id,
        values: Object.fromEntries(
          (plan.values as { label: string; value: string }[]).map((v) => [
            v.label,
            v.value,
          ])
        ),
      });
      const snapshot = plan.snapshot as unknown as PlanSnapshot;
      const labels = numbered.pillars.map((p) => p.label);
      given.push(
        `${snapshot.surveyTitle}: plan number ${planNumber?.number ?? snapshot.planNumber}. Pillar numbers ${labels.join(", ")}.`
      );
      if (plan.surfboardPlanId) {
        official.push({
          planId: plan.surfboardPlanId,
          planNumber: planNumber?.number ?? null,
          pillarLabels: snapshot.fromPillars ? labels : null,
        });
      }
      await tx.ossgClearancePlan.update({
        where: { id: plan.id },
        data: {
          pillarLabels: labels,
          planNumber: planNumber?.number ?? null,
          allKnown: numbered.pillars.every((p) => !p.isNew),
          previousPlanNumber: snapshot.planNumber,
        },
      });
      versions = numbered.versions;
    }
    // The numbers go onto the Surfboard plans in one call, before this commits:
    // if Surfboard refuses (a number is taken) nothing here is saved, and
    // asking again with the same numbers is safe.
    const before = await completeHold(id, official);
    for (const plan of found.plans) {
      const previous = plan.surfboardPlanId
        ? before[plan.surfboardPlanId]
        : undefined;
      if (previous) {
        await tx.ossgClearancePlan.update({
          where: { id: plan.id },
          data: { previousPlanNumber: previous },
        });
      }
    }

    const number = await freshNumber(tx, prefix.value);
    await tx.ossgClearance.update({
      where: { id },
      data: {
        status: "APPROVED",
        number,
        approvedAt: new Date(),
        feeVersion: found.feeVersion ?? fees.version,
        toleranceVersion: versions.tolerance,
        numberingVersion: versions.numbering,
      },
    });
    await writeAudit(tx, actor, {
      action: "APPLICATION_APPROVED",
      entity: "Clearance",
      entityId: id,
      after: {
        number,
        surconNumber: found.surconNumber,
        plans: found.plans.length,
        chartingSkipped: !found.approvals.some(
          (a) => a.role === "CLEARANCE_CHARTING"
        ),
      },
    });
    return { number, finished: true, found, given };
  });

  if (result.finished) {
    await sendApplicationEmail({
      to: result.found.surveyorEmail ?? "",
      name: result.found.surveyorName ?? "",
      subject: `Clearance approved: ${result.number}`,
      lines: [
        `Your Clearance application was approved. Its Clearance Number is ${result.number}.`,
        ...result.given,
        "The official plan numbers are now on your plans.",
        "Your Result sheet is ready. Open it with the button below and save it as a PDF.",
      ],
      path: surveyorPath(id),
      resultUrl: resultSheetUrl(id),
    });
  }
  return { id, number: result.number, finished: result.finished };
}

/** An officer asks the surveyor a question; the application stops until it is answered. */
export async function raiseQuery(
  actor: OssgActor,
  id: string,
  input: { version: number; text: string }
): Promise<void> {
  mustReview(actor);
  const text = input.text.trim();
  if (!text) throw invalid("text", "Write the question.");
  if (text.length > 2000) {
    throw invalid("text", "Keep the question under 2,000 characters.");
  }
  const roles = approvalRolesOf(actor.roles);
  const role = roles.includes("CLEARANCE_OFFICER")
    ? "CLEARANCE_OFFICER"
    : roles[0];
  if (!role) throw new ForbiddenError();
  const name = `${actor.firstName} ${actor.lastName}`.trim();

  const found = await prisma.$transaction(async (tx) => {
    const current = await tx.ossgClearance.findUnique({ where: { id } });
    if (!current || current.source !== "SURFBOARD") {
      throw new NotFoundError("Application");
    }
    const updated = await tx.ossgClearance.updateMany({
      where: { id, status: "SUBMITTED", version: input.version },
      data: { status: "QUERIED", version: { increment: 1 } },
    });
    if (updated.count === 0) throw changed();
    // While queried, Surfboard lets the surveyor edit the plans to answer.
    await setHoldState(id, "QUERIED");
    await tx.ossgClearanceQuery.create({
      data: {
        clearanceId: id,
        raisedByRole: role,
        officerId: actor.id,
        officerName: name,
        text,
      },
    });
    await writeAudit(tx, actor, {
      action: "APPLICATION_QUERIED",
      entity: "Clearance",
      entityId: id,
      after: { role, text },
    });
    const others = [
      ...(await officersOf(tx, "CLEARANCE_CHARTING")),
      ...(await officersOf(tx, "CLEARANCE_OFFICER")),
    ];
    await notify(
      tx,
      actor,
      [...new Set(others)],
      [
        {
          title: "Application queried",
          body: `${current.surconNumber}: ${OSSG_ROLE_LABELS[role]} ${name} raised a query.`,
          link: `/ossg/clearance-applications/${id}`,
        },
      ]
    );
    return current;
  }, CALLS_SURFBOARD);
  await sendApplicationEmail({
    to: found.surveyorEmail ?? "",
    name: found.surveyorName ?? "",
    subject: "A query on your Clearance application",
    lines: [
      "An officer has a question about your Clearance application:",
      text,
      "Answer it from your application. Your plans stay locked until you do.",
    ],
    path: surveyorPath(id),
  });
}

/** The Super Admin closes an application that cannot go on. The fee is not refunded. */
export async function closeApplication(
  actor: OssgActor,
  id: string,
  input: { version: number; reason: string }
): Promise<void> {
  if (!actor.isSuperAdmin) throw new ForbiddenError();
  const reason = input.reason.trim();
  if (!reason) throw invalid("reason", "Give the reason for closing it.");
  if (reason.length > 2000) {
    throw invalid("reason", "Keep the reason under 2,000 characters.");
  }
  const name = `${actor.firstName} ${actor.lastName}`.trim();
  const found = await prisma.$transaction(async (tx) => {
    const current = await tx.ossgClearance.findUnique({ where: { id } });
    if (!current || current.source !== "SURFBOARD") {
      throw new NotFoundError("Application");
    }
    const updated = await tx.ossgClearance.updateMany({
      where: {
        id,
        status: { in: ["SUBMITTED", "QUERIED"] },
        version: input.version,
      },
      data: {
        status: "CLOSED",
        closedAt: new Date(),
        closedReason: reason,
        closedByName: name,
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) throw changed();
    // Frees the plans in Surfboard; if that fails nothing here is saved.
    await releaseHold(id);
    await writeAudit(tx, actor, {
      action: "APPLICATION_CLOSED",
      entity: "Clearance",
      entityId: id,
      after: { reason },
    });
    return current;
  }, CALLS_SURFBOARD);
  await sendApplicationEmail({
    to: found.surveyorEmail ?? "",
    name: found.surveyorName ?? "",
    subject: "Your Clearance application was closed",
    lines: [
      "Your Clearance application was closed:",
      reason,
      "Your plans are free again. The fee is not refunded.",
    ],
    path: surveyorPath(id),
  });
}

/** Colours of the map: grey submitted, blue charting approved, green approved, red queried. */
export const STAGE_COLOURS = {
  grey: "#4B5563",
  blue: "#2563EB",
  green: "#15803D",
  red: "#DC2626",
} as const;

/** How many applications, and how many direct Clearances, one map draws. */
const MAP_LIMIT = 500;

export type ApplicationShape = {
  id: string;
  ring: [number, number][];
  color: string;
  outline?: boolean;
  label: string;
  /** The link is left out for an officer who may see the map but not open applications. */
  popup: { title: string; detail: string; href?: string; action?: string };
};

/**
 * Every application with the officers or approved, on one map. A Layout Plan
 * several applications share is drawn once, as an outline. The Surveyor General
 * sees it too, without the links into the applications.
 *
 * The Clearances approved by the direct route are drawn as well, in their own
 * colour, for those who may read them (a direct-route Clearance Officer and the
 * Super Admin); to everyone else the map is as it was.
 */
export async function applicationMap(
  actor: OssgActor
): Promise<ApplicationShape[]> {
  if (!maySeeClearanceMap(actor)) throw new ForbiddenError();
  const canOpen = mayReviewApplications(actor);
  const found = await prisma.ossgClearance.findMany({
    where: {
      source: "SURFBOARD",
      status: { in: ["SUBMITTED", "QUERIED", "APPROVED"] },
    },
    orderBy: { submittedAt: "desc" },
    take: MAP_LIMIT,
    include: {
      plans: { orderBy: { position: "asc" } },
      approvals: { where: { voidedAt: null } },
    },
  });
  const shapes: ApplicationShape[] = [];
  const layouts = new Set<string>();
  for (const application of found) {
    const stage = applicationStage({
      status: application.status as ApplicationStatus,
      approvals: application.approvals as { role: ApprovalRole }[],
      chartingSkipped:
        application.status === "APPROVED" &&
        !application.approvals.some((a) => a.role === "CLEARANCE_CHARTING"),
    });
    const href = `/ossg/clearance-applications/${application.id}`;
    for (const plan of application.plans) {
      shapes.push({
        id: plan.id,
        ring: parcelOnMap(
          plan.crs as never,
          plan.corners as unknown as Point[],
          plan.pillarLabels
        ).ring,
        color: STAGE_COLOURS[stage.colour],
        label:
          plan.planNumber ?? `${application.surconNumber} / ${plan.position}`,
        popup: {
          title: plan.planNumber ?? application.surconNumber,
          detail: `${stage.label} · ${application.surveyorName ?? application.surconNumber}`,
          ...(canOpen && { href, action: "Open the application" }),
        },
      });
    }
    const layout = application.layoutSnapshot as {
      planNumber: string;
      ring: [number, number][];
    } | null;
    if (
      layout?.ring.length &&
      application.layoutPlanId &&
      !layouts.has(application.layoutPlanId)
    ) {
      layouts.add(application.layoutPlanId);
      shapes.push({
        id: `layout:${application.layoutPlanId}`,
        ring: layout.ring,
        color: "#111827",
        outline: true,
        label: layout.planNumber,
        popup: {
          title: `Layout ${layout.planNumber}`,
          detail: "The Layout Plan these applications sit in",
          ...(canOpen && { href, action: "Open an application" }),
        },
      });
    }
  }
  shapes.push(...(await directClearanceShapes(actor)));
  return shapes;
}

/**
 * The Clearances approved by the direct route, one parcel for each plan. Only
 * those who may read a direct Clearance (a direct-route Clearance Officer and
 * the Super Admin, as in `findReadable`) are shown them, and each can open it.
 */
async function directClearanceShapes(
  actor: OssgActor
): Promise<ApplicationShape[]> {
  if (!actor.isSuperAdmin && !mayClearDirectly(actor)) return [];
  const found = await prisma.ossgClearance.findMany({
    where: { source: "DIRECT", status: "APPROVED" },
    orderBy: { approvedAt: "desc" },
    take: MAP_LIMIT,
    include: { plans: { orderBy: { position: "asc" } } },
  });
  return found.flatMap((clearance) =>
    clearance.plans.map((plan) => ({
      id: plan.id,
      ring: parcelOnMap(
        plan.crs as never,
        plan.corners as unknown as Point[],
        plan.pillarLabels
      ).ring,
      color: DIRECT_CLEARANCE_COLOUR,
      label: plan.planNumber ?? `${clearance.number} / ${plan.position}`,
      popup: {
        title: plan.planNumber ?? clearance.number ?? clearance.surconNumber,
        detail: [
          "Direct Clearance",
          clearance.number,
          clearance.surveyorName ?? clearance.surconNumber,
        ]
          .filter(Boolean)
          .join(" · "),
        href: `/ossg/clearance/${clearance.id}`,
        action: "Open the Clearance",
      },
    }))
  );
}
