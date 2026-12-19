"use client";

/** One application for an officer: the plans, the files, and the decision. */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { ApplicationDetail } from "@/ossg/domain/applicationViews";
import { errorText, ossgFetch, OssgApiError } from "@/ossg/web/apiClient";
import { ApplicationBody } from "@/ossg/web/components/application/ApplicationBody";
import { AmendPlanPanel } from "@/ossg/web/components/clearance/AmendPlanPanel";
import { PlanNameBox } from "@/ossg/web/components/clearance/PlanNameBox";
import { ConfirmButton } from "@/ossg/web/components/ConfirmButton";
import { Notice, PageHeading, Panel } from "@/ossg/web/components/ui";

type Choice = {
  corner: number;
  planId: string;
  position: number;
  candidates: { id: string; label: string }[];
};

export default function ReviewScreen() {
  const { applicationId: id } = useParams<{ applicationId: string }>();
  const [detail, setDetail] = useState<ApplicationDetail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState("");
  const [reason, setReason] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);
  const [picks, setPicks] = useState<Record<string, Record<string, string>>>(
    {}
  );

  const load = useCallback(async () => {
    try {
      setDetail(
        await ossgFetch<ApplicationDetail>(`/surfboard-clearance/${id}`)
      );
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  async function run(path: string, body: object) {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      await ossgFetch(`/surfboard-clearance/${id}/${path}`, {
        method: "POST",
        body: { version: detail.version, ...body },
      });
      setChoices([]);
      setPicks({});
      setQuestion("");
      setReason("");
      await load();
    } catch (e) {
      setError(errorText(e));
      const corners = (e as OssgApiError).details as
        { corners?: Choice[] } | undefined;
      if (corners?.corners?.length) setChoices(corners.corners);
    } finally {
      setBusy(false);
    }
  }

  /** Does it, shows what went wrong if it did, and reads the application again. */
  async function act(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      await load();
      setBusy(false);
    }
  }

  async function open(planId: string, kind: "PDF" | "CAD", index: number) {
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `/surfboard-clearance/${id}/file?plan=${planId}&kind=${kind}&index=${index}`
      );
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError(errorText(e));
    }
  }

  const can = detail?.can;
  return (
    <div>
      <PageHeading
        title="Clearance application"
        action={
          <div className="flex flex-wrap gap-2">
            {detail?.resultUrl && (
              <Button asChild>
                <a href={detail.resultUrl} target="_blank" rel="noreferrer">
                  Result sheet
                </a>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/ossg/clearance-applications">All applications</Link>
            </Button>
          </div>
        }
      />
      {error && <Notice>{error}</Notice>}
      {!detail ? (
        !error && <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <ApplicationBody
          detail={detail}
          onFile={open}
          planExtra={(plan) => (
            <>
              {can?.name && (
                <PlanNameBox
                  key={plan.nameOnPlan}
                  position={plan.position}
                  current={plan.nameOnPlan}
                  disabled={busy}
                  onSave={(nameOnPlan) =>
                    void act(() =>
                      ossgFetch(
                        `/surfboard-clearance/${id}/plans/${plan.id}/name`,
                        { method: "PUT", body: { nameOnPlan } }
                      )
                    )
                  }
                />
              )}
              {can?.amend && detail.resultUrl && (
                <AmendPlanPanel
                  key={plan.id}
                  plan={plan}
                  asks={can.amend.asks}
                  version={detail.version}
                  base={`/surfboard-clearance/${id}`}
                  resultHref={detail.resultUrl}
                  onSaved={load}
                />
              )}
            </>
          )}
        >
          {(detail.status === "SUBMITTED" || detail.status === "QUERIED") &&
            (can?.approveAs || can?.query || can?.close || can?.refusal) && (
              <Panel title="Your decision">
                {can?.refusal && !can.approveAs && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    {can.refusal}
                  </p>
                )}
                {choices.length > 0 && (
                  <div className="mb-3 space-y-2 rounded-md border border-border p-3">
                    <p className="text-sm font-medium">
                      A corner matches more than one pillar. Choose the right
                      one.
                    </p>
                    {choices.map((c) => (
                      <label
                        key={`${c.planId}-${c.corner}`}
                        className="block text-sm"
                      >
                        Plan {c.position}, corner {c.corner + 1}
                        <select
                          className="ml-2 h-9 rounded-md border border-border bg-background px-2"
                          value={picks[c.planId]?.[String(c.corner)] ?? ""}
                          onChange={(e) =>
                            setPicks({
                              ...picks,
                              [c.planId]: {
                                ...picks[c.planId],
                                [String(c.corner)]: e.target.value,
                              },
                            })
                          }
                        >
                          <option value="">Choose</option>
                          {c.candidates.map((cand) => (
                            <option key={cand.id} value={cand.id}>
                              {cand.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                )}
                {can?.approveAs && (
                  <ConfirmButton
                    variant="default"
                    label={
                      can.approveAs === "CLEARANCE_CHARTING"
                        ? "Approve as Charting Officer"
                        : "Approve and give the numbers"
                    }
                    question={
                      can.approveAs === "CLEARANCE_CHARTING"
                        ? "Approve the charting of these plans?"
                        : "Give the pillar, plan and Clearance numbers now? This cannot be undone."
                    }
                    confirmLabel="Yes, approve"
                    disabled={busy}
                    onConfirm={() => run("approve", { picks })}
                  />
                )}
                {can?.query && (
                  <div className="mt-4 space-y-2">
                    <textarea
                      className="min-h-20 w-full rounded-md border border-border bg-background p-2 text-sm"
                      aria-label="Your question to the surveyor"
                      placeholder="A question for the surveyor. The application stops for both officers until it is answered."
                      value={question}
                      onChange={(e) => setQuestion(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || !question.trim()}
                      onClick={() => run("query", { text: question })}
                    >
                      Send the query
                    </Button>
                  </div>
                )}
                {can?.close && (
                  <div className="mt-4 space-y-2 border-t border-border pt-3">
                    <textarea
                      className="min-h-16 w-full rounded-md border border-border bg-background p-2 text-sm"
                      aria-label="Why it is closed"
                      placeholder="Why this application is closed. The fee is not refunded."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <ConfirmButton
                      label="Close the application"
                      question="Close it and free the surveyor's plans?"
                      confirmLabel="Yes, close"
                      disabled={busy || !reason.trim()}
                      onConfirm={() => run("close", { reason })}
                    />
                  </div>
                )}
              </Panel>
            )}
        </ApplicationBody>
      )}
    </div>
  );
}
