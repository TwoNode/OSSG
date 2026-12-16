/**
 * Clearance payments. One Remita payment (its RRR) pays for one thing, whether a
 * Certificate of Deposit batch, a query fee or a Clearance. OSSG keeps the
 * references it has taken; Surfboard keeps its own and is told which one each
 * application used when the plans are held (ossg/host/surfboardPlans.ts).
 */
import { prisma, type Prisma } from "@/ossg/host/db";

type Db = Prisma.TransactionClient | typeof prisma;

/** Held until the transaction ends, so two requests cannot both spend one payment. */
export async function lockPaymentRef(
  tx: Prisma.TransactionClient,
  rrr: string
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ossg-payment-ref:${rrr}`}))`;
}

export async function isClearanceRrr(db: Db, rrr: string): Promise<boolean> {
  const found = await db.ossgClearancePayment.findUnique({
    where: { rrr },
    select: { id: true },
  });
  return found !== null;
}
