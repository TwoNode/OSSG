/**
 * An in-memory Surfboard for the tests: the same promises as the real one
 * (ossg/docs/surfboard-link.md), none of its database. The tests mock
 * `@/ossg/host/surfboardPlans`, `receipts`, `surveyors` and `plans` with the
 * parts below and look at `fake` afterwards to see what OSSG asked for.
 */
import { ConflictError, ValidationError } from "@/ossg/host/http";
import type {
  HoldInput,
  OfficialNumbers,
  SurfboardPlanRow,
} from "@/ossg/host/surfboardPlans";

type Hold = {
  applicationId: string;
  surveyorUserId: string;
  layoutPlanId: string;
  planIds: string[];
  rrrs: string[];
  state: "SUBMITTED" | "QUERIED";
  completed: boolean;
};

export const fake = {
  plans: new Map<string, SurfboardPlanRow>(),
  holds: new Map<string, Hold>(),
  surveyors: new Map<
    string,
    { name: string; email: string; surconNumber: string | null }
  >(),
  /** References Surfboard itself has already spent (a batch, a query fee). */
  spentRrrs: new Set<string>(),
  /** What the receipt check answers next. */
  receipt: { rrr: "RRR-1", amount: 0 },
  /** When true, no PDF can be read, so the officer has to type the names. */
  unreadablePdfs: false,
  /** Set to make the next call of this name fail, to test the compensation. */
  failNext: null as
    null | "holdPlans" | "completeHold" | "releaseHold" | "markLinked",
  /** Plans marked CLEARED by a link-back (a plan cleared by a hold is in `holds`). */
  cleared: new Set<string>(),
  calls: [] as string[],

  reset() {
    this.plans.clear();
    this.holds.clear();
    this.cleared.clear();
    this.surveyors.clear();
    this.spentRrrs.clear();
    this.receipt = { rrr: "RRR-1", amount: 0 };
    this.failNext = null;
    this.unreadablePdfs = false;
    this.calls = [];
  },
  touch(id: string) {
    const plan = this.plans.get(id);
    if (plan) plan.updatedAt = new Date(plan.updatedAt.getTime() + 1);
  },
};

const failIf = (name: NonNullable<typeof fake.failNext>) => {
  if (fake.failNext === name) {
    fake.failNext = null;
    throw new Error(`${name} failed`);
  }
};

const taken = (rrr: string) =>
  fake.spentRrrs.has(rrr) ||
  [...fake.holds.values()].some((h) => h.rrrs.includes(rrr));

export const surfboardPlansModule = {
  readPlans: async (ids: string[]) =>
    ids.flatMap((id) =>
      fake.plans.has(id) ? [{ ...fake.plans.get(id)! }] : []
    ),

  plansForApplication: async (userId: string, search: string) =>
    [...fake.plans.values()].filter(
      (p) =>
        !p.deleted &&
        (p.ownerId === userId || p.sharedWith.includes(userId)) &&
        (!search || p.planNumber.toLowerCase().includes(search.toLowerCase()))
    ),

  planFileLink: async (stored: string) => `https://files.test/${stored}`,

  /** A drawing that carries a name a test can read: see `titleBlockOf`. */
  planPdfBytes: async (stored: string): Promise<Buffer | null> =>
    fake.unreadablePdfs ? null : Buffer.from(`%PDF ${stored}\nNAME: Ada Owner`),

  surveyorContact: async (userId: string) => fake.surveyors.get(userId) ?? null,

  holdPlans: async (input: HoldInput) => {
    fake.calls.push("holdPlans");
    failIf("holdPlans");
    if (taken(input.rrr)) {
      throw new ConflictError("This payment was already used.");
    }
    const changed = (wanted: { id: string; updatedAt: Date }) => {
      const plan = fake.plans.get(wanted.id);
      return !plan || plan.updatedAt.getTime() !== wanted.updatedAt.getTime();
    };
    if ([...input.plans, input.layout].some(changed)) {
      throw new ConflictError(
        "A plan changed after it was checked. Check it again."
      );
    }
    const ids = input.plans.map((p) => p.id);
    if (
      [...fake.holds.values()].some((h) =>
        h.planIds.some((id) => ids.includes(id))
      )
    ) {
      throw new ConflictError("A plan is already in an application.");
    }
    fake.holds.set(input.applicationId, {
      applicationId: input.applicationId,
      surveyorUserId: input.surveyorUserId,
      layoutPlanId: input.layout.id,
      planIds: ids,
      rrrs: [input.rrr],
      state: "SUBMITTED",
      completed: false,
    });
  },

  releaseHold: async (applicationId: string) => {
    fake.calls.push("releaseHold");
    failIf("releaseHold");
    fake.holds.delete(applicationId);
  },

  setHoldState: async (
    applicationId: string,
    state: "SUBMITTED" | "QUERIED"
  ) => {
    fake.calls.push(`setHoldState:${state}`);
    const hold = fake.holds.get(applicationId);
    if (hold) hold.state = state;
  },

  claimPayment: async (applicationId: string, rrr: string) => {
    fake.calls.push("claimPayment");
    if (taken(rrr)) throw new ConflictError("This payment was already used.");
    fake.holds.get(applicationId)?.rrrs.push(rrr);
  },

  completeHold: async (applicationId: string, numbers: OfficialNumbers[]) => {
    fake.calls.push("completeHold");
    failIf("completeHold");
    const hold = fake.holds.get(applicationId);
    if (!hold) throw new ConflictError("There is no hold on these plans.");
    const previous: Record<string, string> = {};
    for (const n of numbers) {
      const plan = fake.plans.get(n.planId)!;
      if (
        n.planNumber &&
        [...fake.plans.values()].some(
          (p) => p.id !== n.planId && p.planNumber === n.planNumber
        )
      ) {
        throw new ConflictError(
          `Another Surfboard plan already holds the number ${n.planNumber}.`
        );
      }
    }
    for (const n of numbers) {
      const plan = fake.plans.get(n.planId)!;
      previous[n.planId] = plan.planNumber;
      if (n.planNumber) plan.planNumber = n.planNumber;
      if (n.pillarLabels && Array.isArray(plan.pillars)) {
        plan.pillars = (plan.pillars as object[]).map((p, i) => ({
          ...p,
          pillarNumber: n.pillarLabels![i],
        }));
      }
    }
    hold.completed = true;
    return previous;
  },

  markLinked: async (input: {
    planId: string;
    surveyorUserId: string;
    clearanceNumber: string;
    planNumber: string;
    pillarLabels: string[] | null;
  }) => {
    fake.calls.push("markLinked");
    failIf("markLinked");
    const plan = fake.plans.get(input.planId);
    if (!plan || plan.deleted || plan.ownerId !== input.surveyorUserId) {
      throw new ConflictError("This plan is not yours any more.");
    }
    if (
      fake.cleared.has(plan.id) ||
      [...fake.holds.values()].some((h) => h.planIds.includes(plan.id))
    ) {
      throw new ConflictError("This plan already has a Clearance.");
    }
    if (
      [...fake.plans.values()].some(
        (p) => p.id !== plan.id && p.planNumber === input.planNumber
      )
    ) {
      throw new ConflictError(
        `Another Surfboard plan already holds the number ${input.planNumber}.`
      );
    }
    plan.planNumber = input.planNumber;
    if (input.pillarLabels && Array.isArray(plan.pillars)) {
      plan.pillars = (plan.pillars as object[]).map((p, i) => ({
        ...p,
        pillarNumber: input.pillarLabels![i],
      }));
    }
    fake.cleared.add(plan.id);
  },

  surveyorHasOpenHolds: async (userId: string) =>
    [...fake.holds.values()].some(
      (h) => h.surveyorUserId === userId && !h.completed
    ),
};

export const receiptsModule = {
  checkReceiptPair: async (userId: string) => {
    if (!fake.surveyors.has(userId)) {
      throw new ValidationError({ lasgReceiptUrl: "Unknown payer" });
    }
    return {
      remitaData: {
        rrr: fake.receipt.rrr,
        amountBeforeFee: fake.receipt.amount,
      },
      rrrUsedInSurfboard: fake.spentRrrs.has(fake.receipt.rrr),
    };
  },
};

/**
 * A stand-in for reading the title block: a test drawing carries its name as a
 * line "NAME: ...". Anything else cannot be read.
 */
export const titleBlockOf = async (pdf: Buffer) => {
  const found = /NAME: ([^\n]+)/.exec(pdf.toString());
  return { text: "", name: found ? found[1].trim() : null, planNumber: null };
};
