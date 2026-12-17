"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/ossg/host/web/ui";
import {
  nextStage,
  type CaseDetail,
  type CaseSent,
  type CaseStage,
} from "@/ossg/domain/cases";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import { fieldClass, Notice, Panel } from "@/ossg/web/components/ui";

const TARGETS: Partial<Record<CaseStage, string>> = {
  ZONAL: "Zonal Officer",
  EXAMINATION: "Examination Officer",
  REVOCATION_1: "Revocation Officer 1",
  REVOCATION_2: "Revocation Officer 2",
  DIRECTOR_CADASTRAL: "Director Cadastral",
};

/** "Sent to …", by the stage it goes to. */
const SENT_TO: Partial<Record<CaseStage, string>> = {
  EXAMINATION: "examination",
  REVOCATION_2: "Revocation Officer 2",
  DIRECTOR_CADASTRAL: "the Director Cadastral",
  SURVEYOR_GENERAL: "the Surveyor General",
};

/** "the Zonal Officer", but "Revocation Officer 1". */
const toOfficer = (stage: CaseStage) =>
  `${stage.startsWith("REVOCATION") ? "" : "the "}${TARGETS[stage]}`;

type Props = {
  plan: CaseDetail;
  /** Says what happened and loads the plan again. */
  onDone: (outcome: { done?: string; error?: string }) => Promise<unknown>;
};

/** Sending a plan forward: to examination, or on to the Surveyor General. */
export function SendPanel({ plan, onDone }: Props) {
  const [sending, setSending] = useState(false);
  const approving = plan.can.approve;
  const stage = nextStage(plan.service, plan.stage)!;
  const next = SENT_TO[stage]!;
  const unnumbered = plan.service === "REVOCATION" && !plan.planNumber;
  const filesReady = ["PDF", "CAD"].every((kind) =>
    plan.documents.some((d) => d.kind === kind)
  );

  async function send() {
    setSending(true);
    try {
      const result = await ossgFetch<CaseSent>(
        `/cases/${plan.id}/${approving ? "approve" : "submit"}`,
        { method: "POST", body: { version: plan.version } }
      );
      await onDone(
        result.sent
          ? {
              done: result.nobodyAssigned
                ? `Sent to ${next}. Nobody is assigned there yet; the Super Admin has been told.`
                : `Sent to ${next}.`,
            }
          : { error: "Not sent: the drawing failed the check." }
      );
    } catch (e) {
      await onDone({ error: errorText(e) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Panel
      title={approving ? "Approve" : `Send to ${next}`}
      description={
        approving
          ? `Check the drawing and the plan number on it first. It goes to ${next}.`
          : unnumbered
            ? "Enter the plan number, and upload the CAD file and the PDF."
            : "The CAD file and the PDF are needed, and the drawing must not fail the check."
      }
    >
      <Button disabled={sending || !filesReady || unnumbered} onClick={send}>
        {sending
          ? "Checking and sending…"
          : approving
            ? "Approve and send"
            : "Check and send"}
      </Button>
    </Panel>
  );
}

export function ReturnPanel({ plan, onDone }: Props) {
  const [to, setTo] = useState<CaseStage>(plan.can.returnTo[0]);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);

  async function send(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    try {
      const result = await ossgFetch<{ nobodyAssigned: boolean }>(
        `/cases/${plan.id}/return`,
        { method: "POST", body: { version: plan.version, to, comment } }
      );
      setComment("");
      await onDone({
        done: result.nobodyAssigned
          ? "Returned. Nobody is assigned to take it; the Super Admin has been told."
          : `Returned to ${toOfficer(to)}.`,
      });
    } catch (e) {
      await onDone({ error: errorText(e) });
    } finally {
      setSending(false);
    }
  }

  return (
    <Panel
      title="Return with a comment"
      description="Say what has to be put right."
    >
      <form onSubmit={send} className="space-y-3">
        {plan.can.returnTo.length > 1 && (
          <label className="block text-sm">
            Return to
            <select
              className={`${fieldClass} mt-1 w-full`}
              value={to}
              onChange={(e) => setTo(e.target.value as CaseStage)}
            >
              {plan.can.returnTo.map((stage) => (
                <option key={stage} value={stage}>
                  {TARGETS[stage]}
                </option>
              ))}
            </select>
          </label>
        )}
        {plan.savedComments.length > 0 && (
          <select
            className={`${fieldClass} w-full`}
            aria-label="Add a saved comment"
            value=""
            onChange={(e) => {
              const picked = e.target.value;
              setComment((now) =>
                (now ? `${now}\n${picked}` : picked).slice(0, 1000)
              );
            }}
          >
            <option value="" disabled>
              Add a saved comment…
            </option>
            {plan.savedComments.map((saved, i) => (
              <option key={i} value={saved}>
                {saved}
              </option>
            ))}
          </select>
        )}
        <textarea
          rows={4}
          required
          maxLength={1000}
          aria-label="Comment"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={sending || !comment.trim()}
        >
          {sending ? "Returning…" : "Return"}
        </Button>
      </form>
    </Panel>
  );
}

export function SignPanel({ plan, onDone }: Props) {
  const [password, setPassword] = useState("");
  const [signing, setSigning] = useState(false);

  async function sign(event: FormEvent) {
    event.preventDefault();
    setSigning(true);
    try {
      await ossgFetch(`/cases/${plan.id}/sign`, {
        method: "POST",
        body: {
          version: plan.version,
          password: plan.signNeedsPassword ? password : undefined,
        },
      });
      await onDone({ done: "Signed." });
    } catch (e) {
      await onDone({ error: errorText(e) });
    } finally {
      setPassword("");
      setSigning(false);
    }
  }

  return (
    <Panel
      title="Sign the plan"
      description="Your signature and a QR code go onto the drawing. A signed plan cannot be changed."
    >
      {plan.hasSignature ? (
        <form onSubmit={sign} className="space-y-3">
          {plan.signNeedsPassword && (
            <label className="block text-sm">
              Your password
              <input
                type="password"
                autoComplete="current-password"
                required
                className={`${fieldClass} mt-1 w-full`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          <Button
            type="submit"
            disabled={signing || (plan.signNeedsPassword && !password)}
          >
            {signing ? "Signing…" : "Sign"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">
          Your signature is not set up. Ask the Super Admin to add it.
        </p>
      )}
    </Panel>
  );
}

export function SignedPanel({ plan }: { plan: CaseDetail }) {
  const [error, setError] = useState("");
  const signed = plan.signed!;

  async function download() {
    setError("");
    try {
      const { url } = await ossgFetch<{ url: string }>(
        `/cases/${plan.id}/signed`
      );
      window.location.assign(url);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <Panel
      title="Signed"
      description={`By ${signed.signatoryName} on ${new Date(signed.signedAt).toLocaleDateString()}.`}
    >
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap items-center gap-3">
        {signed.canDownload && (
          <Button onClick={download}>Download signed plan</Button>
        )}
        <a
          href={signed.verifyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all text-sm underline"
        >
          Open the public page
        </a>
      </div>
    </Panel>
  );
}
