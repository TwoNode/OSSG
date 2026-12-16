"use client";

/** The Surveyor General signatures that go onto signed plans. */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button, Card } from "@/ossg/host/web/ui";
import {
  imageKind,
  SIGNATURE_RULES,
  type SignaturePage,
} from "@/ossg/domain/signing";
import { errorText, ossgFetch } from "@/ossg/web/apiClient";
import {
  fieldClass,
  Notice,
  PageHeading,
  Panel,
} from "@/ossg/web/components/ui";

async function base64(file: File) {
  if (file.size > SIGNATURE_RULES.maxBytes) {
    throw new Error("The image is larger than 1 MB.");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!imageKind(bytes)) throw new Error("Choose a PNG or JPG image.");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export default function SignaturesScreen() {
  const [data, setData] = useState<SignaturePage>();
  const [error, setError] = useState("");

  const load = useCallback(
    () =>
      ossgFetch<SignaturePage>("/signatures")
        .then(setData)
        .catch((e) => setError(errorText(e))),
    []
  );
  useEffect(() => void load(), [load]);

  async function retire(id: string) {
    if (
      !window.confirm(
        "Retire this signature? Plans already signed with it do not change."
      )
    ) {
      return;
    }
    setError("");
    try {
      await ossgFetch(`/signatures/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div>
      <PageHeading
        title="Signatures"
        description="What goes onto a plan when the Surveyor General signs. The newest one that has taken effect is used."
      />
      {error && <Notice>{error}</Notice>}
      {!data && !error && (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
      {data && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Card>
            {data.signatures.length === 0 ? (
              <p className="p-4 text-sm text-muted-foreground">
                No signature yet. Plans cannot be signed until one is added.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.signatures.map((s) => (
                  <li key={s.id} className="flex flex-wrap gap-3 p-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={s.imageUrl}
                      alt={`Signature of ${s.name}`}
                      className="h-14 w-28 rounded-md border border-border bg-white object-contain p-1"
                    />
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-semibold">{s.name}</p>
                      <p className="text-muted-foreground">{s.designation}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.officerName} · from {s.effectiveFrom}
                      </p>
                      <p className="text-xs font-medium">
                        {s.retired
                          ? "Retired"
                          : s.inUse
                            ? "In use"
                            : "Not in use"}
                      </p>
                    </div>
                    {!s.retired && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => retire(s.id)}
                      >
                        Retire
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <AddSignature signers={data.signers} onAdded={load} />
        </div>
      )}
    </div>
  );
}

function AddSignature({
  signers,
  onAdded,
}: {
  signers: SignaturePage["signers"];
  onAdded: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string }>();

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setStatus(undefined);
    try {
      await ossgFetch("/signatures", {
        method: "POST",
        body: {
          officerId: fields.get("officerId"),
          name: fields.get("name"),
          designation: fields.get("designation"),
          effectiveFrom: fields.get("effectiveFrom"),
          image: await base64(fields.get("image") as File),
        },
      });
      form.reset();
      await onAdded();
      setStatus({ ok: true, text: "Added." });
    } catch (e) {
      setStatus({ ok: false, text: errorText(e) });
    }
    setBusy(false);
  }

  const input = `${fieldClass} mt-1 w-full`;

  return (
    <Panel
      title="Add a signature"
      description="A PNG or JPG of the signature alone, up to 1 MB."
    >
      {status && (
        <Notice tone={status.ok ? "success" : "error"}>{status.text}</Notice>
      )}
      {signers.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Give an officer the Surveyor General role first.
        </p>
      ) : (
        <form onSubmit={add} className="space-y-3">
          <label className="block text-sm">
            Officer
            <select name="officerId" required className={input}>
              {signers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Name as signed
            <input name="name" required maxLength={120} className={input} />
          </label>
          <label className="block text-sm">
            Designation
            <input
              name="designation"
              required
              maxLength={120}
              defaultValue="Surveyor-General"
              className={input}
            />
          </label>
          <label className="block text-sm">
            Takes effect
            <input
              type="date"
              name="effectiveFrom"
              required
              className={input}
            />
          </label>
          <label className="block text-sm">
            Signature image
            <input
              type="file"
              name="image"
              required
              accept="image/png,image/jpeg"
              className="mt-1 block w-full text-sm"
            />
          </label>
          <Button type="submit" disabled={busy}>
            {busy ? "Adding…" : "Add signature"}
          </Button>
        </form>
      )}
    </Panel>
  );
}
