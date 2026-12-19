/** The files of a direct Clearance: each plan's drawing, and the receipt. */
import { prisma, Prisma } from "@/ossg/host/db";
import { NotFoundError } from "@/ossg/host/http";
import { removeFile, signDownload } from "@/ossg/host/storage";
import type { ClearanceFileKind } from "@/ossg/domain/clearance";
import { DOCUMENT_RULES, RECEIPT_RULE } from "@/ossg/domain/documents";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { invalid, nameOf } from "@/ossg/server/services/caseRules";
import {
  changedDraft,
  findDraft,
  findReadable,
  touchDraft,
} from "@/ossg/server/services/clearanceAccess";
import { fillNameFromPdf } from "@/ossg/server/services/clearanceAmend";
import { openUpload, takeUpload } from "@/ossg/server/services/uploads";

export type FileTarget = { kind: ClearanceFileKind; planId?: string };

const ruleOf = (kind: ClearanceFileKind) =>
  kind === "RECEIPT" ? RECEIPT_RULE : DOCUMENT_RULES[kind];

/** The receipt belongs to the Clearance; a drawing to one of its plans. */
async function checkTarget(
  actor: OssgActor,
  clearanceId: string,
  { kind, planId }: FileTarget
) {
  await findDraft(actor, clearanceId);
  if (kind === "RECEIPT") {
    if (planId) throw invalid("file", "A receipt is not part of a plan.");
    return;
  }
  const plan = planId
    ? await prisma.ossgClearancePlan.findFirst({
        where: { id: planId, clearanceId },
        select: { id: true },
      })
    : null;
  if (!plan) throw new NotFoundError("Plan");
}

export async function startClearanceUpload(
  actor: OssgActor,
  clearanceId: string,
  input: FileTarget & { fileName: string; size: number }
) {
  await checkTarget(actor, clearanceId, input);
  return openUpload(clearanceId, ruleOf(input.kind), input);
}

const usedReceipt = () =>
  invalid(
    "file",
    "This receipt file is already attached to another Clearance."
  );

export async function finishClearanceUpload(
  actor: OssgActor,
  clearanceId: string,
  input: FileTarget & { fileName: string; uploadKey: string }
) {
  await checkTarget(actor, clearanceId, input);
  const { kind } = input;
  const planId = input.planId ?? null;
  const file = await takeUpload(clearanceId, ruleOf(kind), input);
  const { sha256, fileName } = file;

  if (kind === "RECEIPT") {
    const used = await prisma.ossgClearance.findFirst({
      where: { receiptSha256: sha256, id: { not: clearanceId } },
      select: { id: true },
    });
    if (used) {
      await file.done();
      throw usedReceipt();
    }
  }
  const key = await file.keep(
    `ossg/clearances/${clearanceId}/${kind.toLowerCase()}`
  );

  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      // First, so two uploads at once cannot take the same version.
      await touchDraft(
        tx,
        clearanceId,
        kind === "RECEIPT" ? { receiptSha256: sha256 } : {}
      );
      const last = await tx.ossgClearanceFile.aggregate({
        where: { clearanceId, planId, kind },
        _max: { version: true },
      });
      const version = (last._max.version ?? 0) + 1;
      const created = await tx.ossgClearanceFile.create({
        data: {
          clearanceId,
          planId,
          kind,
          version,
          key,
          fileName,
          sizeBytes: file.bytes.length,
          sha256,
          uploadedById: actor.id,
          uploadedByName: nameOf(actor),
        },
      });
      await writeAudit(tx, actor, {
        action: "CLEARANCE_FILE_UPLOADED",
        entity: "Clearance",
        entityId: clearanceId,
        after: { planId, kind, version, sha256, fileName },
      });
      return created.id;
    });
  } catch (err) {
    await removeFile(key);
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw kind === "RECEIPT" ? usedReceipt() : changedDraft();
    }
    throw err;
  }
  if (kind === "PDF" && planId) {
    // The name on the plan is read from its PDF; a PDF that cannot be read
    // leaves it for the officer to type, and never fails the upload.
    await fillNameFromPdf(actor, clearanceId, planId, file.bytes).catch(
      () => null
    );
  }
  await file.done();
  return { id };
}

export async function clearanceFileLink(
  actor: OssgActor,
  clearanceId: string,
  fileId: string
) {
  await findReadable(actor, clearanceId);
  const found = await prisma.ossgClearanceFile.findFirst({
    where: { id: fileId, clearanceId },
    select: { key: true, fileName: true },
  });
  if (!found) throw new NotFoundError("File");
  return { url: await signDownload(found.key, found.fileName) };
}
