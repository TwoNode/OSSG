/** What is waiting for the signed-in officer, in one call (the counts on the sidebar). */
import type { WaitingCounts } from "@/ossg/domain/waiting";
import type { OssgActor } from "@/ossg/server/withOssg";
import { applicationsWaitingFor } from "@/ossg/server/services/applicationReview";
import { countWaiting } from "@/ossg/server/services/caseService";

export async function waitingCounts(actor: OssgActor): Promise<WaitingCounts> {
  const [regularization, revocation, clearanceApplications] = await Promise.all(
    [
      countWaiting(actor, "REGULARIZATION"),
      countWaiting(actor, "REVOCATION"),
      applicationsWaitingFor(actor),
    ]
  );
  return { regularization, revocation, clearanceApplications };
}
