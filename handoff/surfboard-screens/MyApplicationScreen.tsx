"use client";

/** One of the surveyor's applications, and the answer to an open query. */
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/ossg/host/web/ui";
import type { ApplicationDetail } from "@/ossg/domain/applicationViews";
import { errorText, surveyorFetch } from "@/ossg/web/apiClient";
import { ApplicationBody } from "@/ossg/web/components/application/ApplicationBody";
import {
  Notice,
  PageHeading,
  Panel,
  fieldClass,
} from "@/ossg/web/components/ui";

export default function MyApplicationScreen() {
  const { applicationId: id } = useParams<{ applicationId: string }>();
  const [detail, setDetail] = useState<ApplicationDetail>();
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [lasg, setLasg] = useState("");
  const [remita, setRemita] = useState("");
  const [needPayment, setNeedPayment] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDetail(await surveyorFetch<ApplicationDetail>(`/${id}`));
    } catch (e) {
      setError(errorText(e));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  async function answer() {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      const filled = Object.fromEntries(
        Object.entries(replacements).filter(([, v]) => v.trim())
      );
      await surveyorFetch(`/${id}/answer`, {
        method: "POST",
        body: {
          text,
          version: detail.version,
          replacements: Object.keys(filled).length ? filled : undefined,
          receipts:
            lasg.trim() && remita.trim()
              ? { lasgReceiptUrl: lasg.trim(), remitaReceiptUrl: remita.trim() }
              : undefined,
        },
      });
      setText("");
      setReplacements({});
      setNeedPayment(false);
      await load();
    } catch (e) {
      const message = errorText(e);
      setError(message);
      if (/Pay the extra/.test(message)) setNeedPayment(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl p-4">
      <PageHeading
        title="Clearance application"
        action={
          <Button asChild variant="outline">
            <Link href="/surfboard/dashboard/clearance">All applications</Link>
          </Button>
        }
      />
      {error && <Notice>{error}</Notice>}
      {!detail ? (
        !error && <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <ApplicationBody detail={detail}>
          {detail.can.answer && (
            <Panel
              title="Answer the query"
              description="Your plans stay locked, but you may correct them in Surfboard first. If a plan's coordinates were wrong, paste the right ones below. Both officers then approve again."
            >
              <textarea
                className="min-h-24 w-full rounded-md border border-border bg-background p-2 text-sm"
                aria-label="Your answer"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              {detail.plans.map((plan) => (
                <label key={plan.id} className="mt-3 block text-sm">
                  New coordinates for {plan.originalPlanNumber} (optional)
                  <textarea
                    className="mt-1 min-h-16 w-full rounded-md border border-border bg-background p-2 font-mono text-xs"
                    value={replacements[plan.surfboardPlanId ?? ""] ?? ""}
                    onChange={(e) =>
                      setReplacements({
                        ...replacements,
                        [plan.surfboardPlanId ?? ""]: e.target.value,
                      })
                    }
                  />
                </label>
              ))}
              {needPayment && (
                <div className="mt-3 space-y-2">
                  <input
                    className={`${fieldClass} w-full`}
                    aria-label="LASG receipt link for the extra fee"
                    placeholder="LASG receipt link"
                    value={lasg}
                    onChange={(e) => setLasg(e.target.value)}
                  />
                  <input
                    className={`${fieldClass} w-full`}
                    aria-label="Remita receipt link for the extra fee"
                    placeholder="Remita receipt link"
                    value={remita}
                    onChange={(e) => setRemita(e.target.value)}
                  />
                </div>
              )}
              <Button
                className="mt-3"
                type="button"
                disabled={busy || !text.trim()}
                onClick={answer}
              >
                {busy ? "Sending…" : "Send the answer"}
              </Button>
            </Panel>
          )}
        </ApplicationBody>
      )}
    </div>
  );
}
