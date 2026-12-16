import { NextRequest, NextResponse } from "next/server";
import type { OssgRoleName } from "@/ossg/domain/roles";
import { prisma } from "@/ossg/host/db";
import {
  ForbiddenError,
  getClientIp,
  UnauthenticatedError,
  validateCSRF,
  withAuth,
} from "@/ossg/host/http";
import { OssgSessionRole, Platform } from "@/ossg/host/platform";

/** The officer behind a request, read from the database, never from the token. */
export type OssgActor = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSuperAdmin: boolean;
  directRoute: boolean;
  roles: OssgRoleName[];
  ip?: string;
};

type Handler = (
  req: NextRequest,
  ctx: { actor: OssgActor },
  routeCtx?: any
) => Promise<NextResponse>;

/**
 * Every OSSG API route goes through here: an OSSG session, an officer who is
 * still active, the permission the route asks for, and a same-origin check on
 * anything that changes data. A role removed or an account switched off takes
 * effect on the next request.
 */
export function withOssg(
  handler: Handler,
  opts: { superAdmin?: boolean; roles?: OssgRoleName[] } = {}
) {
  return withAuth<OssgSessionRole>(
    async (req, { session }, routeCtx) => {
      if (req.method !== "GET" && !validateCSRF(req)) {
        // A change sent from another site.
        throw new ForbiddenError();
      }

      const officer = await prisma.ossgOfficer.findUnique({
        where: { id: session.sub },
        include: { roles: { select: { role: true } } },
      });
      if (!officer || !officer.isActive) throw new UnauthenticatedError();

      const actor: OssgActor = {
        id: officer.id,
        email: officer.email,
        firstName: officer.firstName,
        lastName: officer.lastName,
        isSuperAdmin: officer.isSuperAdmin,
        directRoute: officer.directRoute,
        roles: officer.roles.map((r) => r.role),
        ip: getClientIp(req),
      };

      if (opts.superAdmin && !actor.isSuperAdmin) throw new ForbiddenError();
      if (opts.roles && !opts.roles.some((r) => actor.roles.includes(r))) {
        throw new ForbiddenError();
      }

      return handler(req, { actor }, routeCtx);
    },
    { platform: Platform.OSSG }
  );
}

export const ok = <T>(data: T) =>
  NextResponse.json({ success: true as const, data });
