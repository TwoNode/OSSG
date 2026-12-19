import type { CaseService } from "@/ossg/domain/cases";
import { z } from "zod";
import { OSSG_ROLES } from "@/ossg/domain/roles";

export const officerFields = {
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  phone: z.string().trim().max(30).nullish(),
  isSuperAdmin: z.boolean(),
  directRoute: z.boolean(),
  roles: z.array(z.enum(OSSG_ROLES)).max(OSSG_ROLES.length),
};

/** The `page` of a list request: 1 unless a positive whole number is given. */
export function pageOf(params: URLSearchParams): number {
  const page = Number(params.get("page"));
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** The `q` of a list request: the search text, trimmed; "" when none is given. */
export const searchOf = (params: URLSearchParams): string =>
  (params.get("q") ?? "").trim();

/** `?service=` on the plan lists; Regularization when not said. */
export const serviceOf = (params: URLSearchParams): CaseService =>
  params.get("service") === "REVOCATION" ? "REVOCATION" : "REGULARIZATION";
