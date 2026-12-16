"use client";

/** The public page a signed plan’s QR code opens. */
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import type { PublicPlan } from "@/ossg/domain/signing";
import { OssgApiError, ossgFetch } from "@/ossg/web/apiClient";
import { PlanMap } from "@/ossg/web/components/map/PlanMap";

type State = { plan?: PublicPlan; problem?: "unknown" | "unavailable" };

export function VerifyPlan() {
  const { publicId } = useParams<{ publicId: string }>();
  const [{ plan, problem }, setState] = useState<State>({});
  const [shown, setShown] = useState(true);

  useEffect(() => {
    ossgFetch<PublicPlan>(`/verify/${encodeURIComponent(publicId)}`)
      .then((found) => setState({ plan: found }))
      .catch((e) =>
        setState({
          problem:
            e instanceof OssgApiError && e.status === 404
              ? "unknown"
              : "unavailable",
        })
      );
  }, [publicId]);

  const shapes = useMemo(
    () => (plan ? [{ id: publicId, ring: plan.ring, color: "#0F6B4F" }] : []),
    [plan, publicId]
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-[#0B3B2C] text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={OSSG_CONFIG.logoPath}
            alt=""
            className="h-11 w-11 shrink-0 rounded-full bg-white object-contain p-0.5"
          />
          <p className="text-sm font-semibold leading-tight">
            Office of the State Surveyor-General
            <span className="block text-xs font-normal text-white/70">
              Survey plan verification
            </span>
          </p>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-6">
        {!plan && !problem && (
          <p className="text-sm text-muted-foreground">Checking…</p>
        )}
        {problem && (
          <Card className="p-5">
            <h1 className="text-lg font-bold">
              {problem === "unknown"
                ? "No signed plan has this address"
                : "The plan could not be checked"}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {problem === "unknown"
                ? "Scan the code on the plan again. If you still see this, do not rely on the document; ask the Office."
                : "Try again in a few minutes."}
            </p>
          </Card>
        )}
        {plan && (
          <Card className="space-y-4 p-5">
            <div>
              <h1 className="text-lg font-bold text-[#0F6B4F] dark:text-emerald-300">
                This plan was signed by the Surveyor-General
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Compare these details with the document you are holding.
              </p>
            </div>
            <dl className="divide-y divide-border rounded-md border border-border text-sm">
              {[
                ["Plan number", plan.planNumber ?? "None"],
                ["Name on the plan", plan.nameOnPlan],
                [
                  "Area",
                  `${plan.areaSqm.toLocaleString(undefined, { maximumFractionDigits: 3 })} sqm`,
                ],
                [
                  "Signed on",
                  new Date(plan.signedAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "Africa/Lagos",
                  }),
                ],
                ["Signed by", plan.signatoryName],
              ].map(([term, value]) => (
                <div
                  key={term}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-2"
                >
                  <dt className="text-muted-foreground">{term}</dt>
                  <dd className="break-words text-right font-semibold">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <Button variant="outline" onClick={() => setShown(!shown)}>
              {shown ? "Hide the area on the map" : "Show the area on the map"}
            </Button>
            <PlanMap
              shapes={shapes}
              visible={shown}
              label="Where the land is"
              className="h-80"
            />
          </Card>
        )}
      </div>
    </div>
  );
}
