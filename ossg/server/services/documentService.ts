/**
 * A plan\u2019s files. The browser uploads to a temporary key with a signed link; the
 * server then reads the bytes, checks them and writes them under a key no link
 * was ever given for, so what was checked is what is kept.
 */
import { createHash, randomUUID } from "crypto";
import { prisma, Prisma } from "@/ossg/host/db";
import { NotFoundError } from "@/ossg/host/http";
import { removeFile, signDownload } from "@/ossg/host/storage";
import { DOCUMENT_RULES, type DocumentKind } from "@/ossg/domain/documents";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import {
  changedElsewhere,
  findForUpload,
  findReadable,
  nameOf,
} from "@/ossg/server/services/caseRules";
import { runVerification } from "@/ossg/server/services/caseVerification";
import { readNameOnPlan } from "@/ossg/server/services/planName";
import { readPlanNumber } from "@/ossg/server/services/revocationService";
import { openUpload, takeUpload } from "@/ossg/server/services/uploads";

export async function startUpload(
  actor: OssgActor,
  caseId: string,
  input: { kind: DocumentKind; fileName: string; size: number }
) {
  await findForUpload(actor, caseId);
  return openUpload(caseId, DOCUMENT_RULES[input.kind], input);
}

export async function finishUpload(
  actor: OssgActor,
  caseId: string,
  input: { kind: DocumentKind; fileName: string; uploadKey: string }
) {
  const plan = await findForUpload(actor, caseId);
  const { kind } = input;
  const file = await takeUpload(caseId, DOCUMENT_RULES[kind], input);
  const { bytes, sha256, fileName } = file;
  const key = await file.keep(`ossg/cases/${caseId}/${kind.toLowerCase()}`);

  let documentId: string;
  try {
    documentId = await prisma.$transaction(async (tx) => {
      const last = await tx.ossgDocument.aggregate({
        where: { caseId, kind },
        _max: { version: true },
      });
      const version = (last._max.version ?? 0) + 1;
      const created = await tx.ossgDocument.create({
        data: {
          caseId,
          kind,
          version,
          key,
          fileName,
          sizeBytes: bytes.length,
          sha256,
          uploadedById: actor.id,
          uploadedByName: nameOf(actor),
        },
      });
      await tx.ossgCaseEvent.create({
        data: {
          caseId,
          action: "FILE_UPLOADED",
          stage: plan.stage,
          comment: `${DOCUMENT_RULES[kind].label}, version ${version}: ${fileName}`,
          actorId: actor.id,
          actorName: nameOf(actor),
        },
      });
      await writeAudit(tx, actor, {
        action: "CASE_FILE_UPLOADED",
        entity: "Case",
        entityId: caseId,
        after: { kind, version, sha256, fileName },
      });
      return created.id;
    });
  } catch (err) {
    await removeFile(key);
    // Two uploads at once took the same version.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw changedElsewhere();
    }
    throw err;
  }
  await file.done();
  if (kind === "PDF") {
    await runVerification(plan, { id: documentId }, bytes);
    // The name, and for Revocation the plan number, are read as written.
    await readNameOnPlan(actor, caseId, bytes);
    if (plan.service === "REVOCATION") {
      await readPlanNumber(actor, caseId, bytes);
    }
  }
  return { id: documentId };
}

/** A short-lived link to a file; `inline` opens a PDF in the browser instead of saving it. */
export async function downloadLink(
  actor: OssgActor,
  caseId: string,
  documentId: string,
  inline = false
) {
  await findReadable(actor, caseId);
  const found = await prisma.ossgDocument.findFirst({
    where: { id: documentId, caseId },
    select: { key: true, fileName: true },
  });
  if (!found) throw new NotFoundError("File");
  return { url: await signDownload(found.key, found.fileName, inline) };
}
