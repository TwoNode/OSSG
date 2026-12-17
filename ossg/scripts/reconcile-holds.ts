/**
 * Finds plans Surfboard still holds for a Clearance application that OSSG does
 * not have (saving it failed and the release did not get through), and
 * releases them. Without --apply it only lists them.
 *
 *   npx tsx ossg/scripts/reconcile-holds.ts           # list
 *   npx tsx ossg/scripts/reconcile-holds.ts --apply   # release
 *
 * An application is "open" when it is SUBMITTED, QUERIED or APPROVED here. A
 * hold whose application was never saved at all gets its payment reference
 * freed too; one whose application exists here (closed) keeps it spent.
 */
import "dotenv/config";
import { prisma } from "@/ossg/host/db";
import { listHolds, releaseHold } from "@/ossg/host/surfboardPlans";

async function main() {
  const apply = process.argv.includes("--apply");
  const held = await listHolds();
  const open = new Set(
    (
      await prisma.ossgClearance.findMany({
        where: {
          source: "SURFBOARD",
          status: { in: ["SUBMITTED", "QUERIED", "APPROVED"] },
        },
        select: { id: true },
      })
    ).map((c) => c.id)
  );
  const orphans = held.filter((h) => !open.has(h.applicationId));
  const saved = new Set(
    (
      await prisma.ossgClearance.findMany({
        where: { id: { in: orphans.map((o) => o.applicationId) } },
        select: { id: true },
      })
    ).map((c) => c.id)
  );
  console.log(
    `${held.length} holds on the surveyors' portal, ${orphans.length} without an open application here.`
  );
  for (const { applicationId } of orphans) {
    console.log(
      apply ? `releasing ${applicationId}` : `orphan ${applicationId}`
    );
    if (apply) {
      await releaseHold(applicationId, { unspent: !saved.has(applicationId) });
    }
  }
  if (orphans.length && !apply)
    console.log("Run again with --apply to release them.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
