/** Surveyor General signatures, kept by the Super Admin. */
import crypto from "node:crypto";
import { prisma } from "@/ossg/host/db";
import { NotFoundError } from "@/ossg/host/http";
import { signDownload, writeFile } from "@/ossg/host/storage";
import {
  imageKind,
  SIGNATURE_RULES,
  type SignaturePage,
} from "@/ossg/domain/signing";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { invalid, nameOf } from "@/ossg/server/services/caseRules";

const day = (date: Date) => date.toISOString().slice(0, 10);

/** The one an officer signs with today: the newest that has taken effect. */
export function signatureInUse(officerId: string, today = new Date()) {
  return prisma.ossgSignature.findFirst({
    where: {
      officerId,
      retiredAt: null,
      effectiveFrom: { lte: new Date(day(today)) },
    },
    orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
  });
}

export async function listSignatures(): Promise<SignaturePage> {
  const [rows, signers] = await Promise.all([
    prisma.ossgSignature.findMany({
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }],
      include: { officer: { select: { firstName: true, lastName: true } } },
    }),
    prisma.ossgOfficer.findMany({
      where: {
        isActive: true,
        roles: { some: { role: "SURVEYOR_GENERAL" } },
      },
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    }),
  ]);
  const officers = [...new Set(rows.map((r) => r.officerId))];
  const inUse = new Set(
    await Promise.all(
      officers.map(async (id) => (await signatureInUse(id))?.id)
    )
  );
  const links = await Promise.all(
    rows.map((r) => signDownload(r.imageKey, "signature"))
  );
  return {
    signatures: rows.map((r, i) => ({
      imageUrl: links[i],
      id: r.id,
      officerId: r.officerId,
      officerName: `${r.officer.firstName} ${r.officer.lastName}`.trim(),
      name: r.name,
      designation: r.designation,
      effectiveFrom: day(r.effectiveFrom),
      retired: !!r.retiredAt,
      inUse: inUse.has(r.id),
      createdByName: r.createdByName,
    })),
    signers: signers.map((o) => ({
      id: o.id,
      name: `${o.firstName} ${o.lastName}`.trim(),
    })),
  };
}

export async function addSignature(
  actor: OssgActor,
  input: {
    officerId: string;
    name: string;
    designation: string;
    effectiveFrom: string;
    /** The image, base64. */
    image: string;
  }
): Promise<{ id: string }> {
  const bytes = Buffer.from(input.image, "base64");
  const kind = imageKind(bytes);
  if (!kind) throw invalid("image", "Choose a PNG or JPG image.");
  if (bytes.length > SIGNATURE_RULES.maxBytes) {
    throw invalid("image", "The image is larger than 1 MB.");
  }
  const { loadImage } = await import("@napi-rs/canvas");
  await loadImage(bytes).catch(() => {
    throw invalid("image", "That image cannot be read.");
  });

  const signer = await prisma.ossgOfficer.findFirst({
    where: {
      id: input.officerId,
      isActive: true,
      roles: { some: { role: "SURVEYOR_GENERAL" } },
    },
  });
  if (!signer) {
    throw invalid("officerId", "Choose an officer who is a Surveyor General.");
  }

  const key = `ossg/signatures/${crypto.randomUUID()}.${kind}`;
  await writeFile(key, bytes, kind === "png" ? "image/png" : "image/jpeg");

  return prisma.$transaction(async (tx) => {
    const { id } = await tx.ossgSignature.create({
      data: {
        officerId: input.officerId,
        name: input.name,
        designation: input.designation,
        effectiveFrom: new Date(input.effectiveFrom),
        imageKey: key,
        sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
        createdByName: nameOf(actor),
      },
    });
    await writeAudit(tx, actor, {
      action: "SIGNATURE_ADDED",
      entity: "Signature",
      entityId: id,
      after: {
        officerId: input.officerId,
        name: input.name,
        designation: input.designation,
        effectiveFrom: input.effectiveFrom,
      },
    });
    return { id };
  });
}

export async function retireSignature(actor: OssgActor, id: string) {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.ossgSignature.updateMany({
      where: { id, retiredAt: null },
      data: { retiredAt: new Date() },
    });
    if (count === 0) throw new NotFoundError("Signature");
    await writeAudit(tx, actor, {
      action: "SIGNATURE_RETIRED",
      entity: "Signature",
      entityId: id,
    });
  });
}
