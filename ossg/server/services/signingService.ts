/**
 * The Surveyor General’s signature on a plan: the page is drawn as a picture,
 * the QR code, the signature and the writing under it (name, designation, state
 * and date) are drawn on it, and that picture is the signed PDF.
 * The signature is recorded only once the file is stored. The Surveyor General is
 * asked for their password only while the Office has turned that on in Settings.
 */
import crypto from "node:crypto";
import path from "node:path";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import { prisma } from "@/ossg/host/db";
import {
  ConflictError,
  consumeRateLimit,
  countAttempts,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  recordAttempt,
} from "@/ossg/host/http";
import { renderOnlyPage } from "@/ossg/host/pdfRender";
import {
  readFile,
  removeFile,
  signDownload,
  writeFile,
} from "@/ossg/host/storage";
import { DOWNLOAD_ROLES, FLOWS, STAGE_ROLES } from "@/ossg/domain/cases";
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { AREA_ROLES } from "@/ossg/domain/roles";
import type { CrsCode } from "@/ossg/domain/geometry";
import type { Point } from "@/ossg/domain/matching";
import { jpegPdf } from "@/ossg/domain/imagePdf";
import { planSignedMessage } from "@/ossg/domain/notifications";
import {
  placeOnPage,
  placeSignatureText,
  renderScale,
  signatureLines,
  signatureRegion,
  type Placement,
  type PublicPlan,
} from "@/ossg/domain/signing";
import type { OssgActor } from "@/ossg/server/withOssg";
import { writeAudit } from "@/ossg/server/services/auditService";
import { officerFor } from "@/ossg/server/services/caseAccess";
import {
  changedElsewhere,
  findCase,
  holds,
  invalid,
  nameOf,
} from "@/ossg/server/services/caseRules";
import { latestPdf } from "@/ossg/server/services/caseVerification";
import { parcelOnMap } from "@/ossg/server/services/mapService";
import { notify } from "@/ossg/server/services/notificationService";
import { getSetting } from "@/ossg/server/services/settingsService";
import { signatureInUse } from "@/ossg/server/services/signatureService";

const WINDOW_MS = 15 * 60 * 1000;
const WRONG_PASSWORDS = 5;

const sha256 = (bytes: Uint8Array) =>
  crypto.createHash("sha256").update(bytes).digest("hex");

/** Signing asks for the password again; wrong guesses are limited. */
async function confirmPassword(officerId: string, password: string) {
  const failures = `ossg-sign-failed:${officerId}`;
  if (
    !(await consumeRateLimit(`ossg-sign:${officerId}`, undefined, {
      max: 60,
      windowMs: WINDOW_MS,
    })) ||
    (await countAttempts(failures, WINDOW_MS)) >= WRONG_PASSWORDS
  ) {
    throw new RateLimitError();
  }
  const officer = await prisma.ossgOfficer.findUnique({
    where: { id: officerId },
    select: { passwordHash: true },
  });
  if (
    !officer?.passwordHash ||
    !(await bcrypt.compare(password, officer.passwordHash))
  ) {
    await recordAttempt(failures);
    throw invalid("password", "That is not your password.");
  }
}

/**
 * The typeface the lines under the signature are written in: Liberation Serif, the
 * licence-free twin of Times New Roman (same letter widths, so a line takes the same
 * room). Times New Roman itself is Microsoft's and cannot be shipped. The files sit
 * beside the fonts the host already ships for reading drawings
 * (public/pdfjs/standard_fonts), a folder next.config.mjs names for the signing
 * route. Registered once.
 */
const FONT_FOLDER = path.join(
  process.cwd(),
  "public",
  "pdfjs",
  "standard_fonts"
);
let fontsRegistered = false;
function registerFonts(fonts: {
  registerFromPath(file: string, alias: string): unknown;
}) {
  if (fontsRegistered) return;
  fonts.registerFromPath(
    path.join(FONT_FOLDER, "LiberationSerif-Regular.ttf"),
    "OssgSerif"
  );
  fonts.registerFromPath(
    path.join(FONT_FOLDER, "LiberationSerif-Bold.ttf"),
    "OssgSerifBold"
  );
  fontsRegistered = true;
}

/** The page with the QR code, the signature and the writing under it, as a PDF. */
async function stamp(
  source: Buffer,
  signature: Buffer,
  url: string,
  placement: Placement,
  lines: string[]
) {
  const page = await renderOnlyPage(source, renderScale);
  if (!("canvas" in page)) {
    throw invalid(
      "file",
      `The drawing has ${page.pages} pages. Return it for a single page.`
    );
  }
  const { loadImage, GlobalFonts } = await import("@napi-rs/canvas");
  registerFonts(GlobalFonts);
  const image = await loadImage(signature);
  const { canvas, pxPerPt } = page;
  const at = placeOnPage(canvas, pxPerPt, placement, image);
  const context = canvas.getContext("2d");

  // White paper in a signature scan lets the drawing show through.
  context.globalCompositeOperation = "multiply";
  context.drawImage(
    image,
    at.signature.x,
    at.signature.y,
    at.signature.width,
    at.signature.height
  );
  context.globalCompositeOperation = "source-over";

  // Name, designation, state and date, under the signature.
  const font = (px: number, bold: boolean) =>
    `${px}px ${bold ? "OssgSerifBold" : "OssgSerif"}, "Times New Roman", serif`;
  const written = placeSignatureText(
    canvas,
    signatureRegion(canvas, placement),
    lines,
    (text, px, bold) => {
      context.font = font(px, bold);
      return context.measureText(text).width;
    }
  );
  context.fillStyle = "#000000";
  context.textAlign = "left";
  context.textBaseline = "top";
  for (const line of written.lines) {
    context.font = font(written.fontPx, line.bold);
    context.fillText(line.text, written.x, line.y);
  }

  const code = await loadImage(
    await QRCode.toBuffer(url, {
      width: Math.round(at.qr.width),
      margin: 2,
      errorCorrectionLevel: "M",
    })
  );
  context.drawImage(code, at.qr.x, at.qr.y, at.qr.width, at.qr.height);

  const jpeg = await canvas.encode("jpeg", 90);
  return Buffer.from(
    jpegPdf(jpeg, canvas, { width: page.widthPt, height: page.heightPt })
  );
}

export async function signPlan(
  actor: OssgActor,
  caseId: string,
  input: { version: number; password?: string }
): Promise<{ verifyUrl: string }> {
  const plan = await findCase(caseId);
  if (!(await holds(prisma, actor, plan, "SURVEYOR_GENERAL"))) {
    throw new ConflictError("This plan is not with you.");
  }
  if (plan.version !== input.version) throw changedElsewhere();
  // The password is asked for only while the Office has turned that on in Settings.
  if ((await getSetting("signing.requirePassword")).value) {
    if (!input.password) {
      throw invalid("password", "Type your password to sign.");
    }
    await confirmPassword(actor.id, input.password);
  }

  const signature = await signatureInUse(actor.id);
  if (!signature) {
    throw invalid(
      "signature",
      "Your signature is not set up. Ask the Super Admin to add it."
    );
  }
  const document = await latestPdf(caseId);
  if (!document) throw new NotFoundError("Drawing");

  const [placement, base, source, image] = await Promise.all([
    getSetting("signing.placement"),
    getSetting("verification.baseUrl"),
    readFile(document.key),
    readFile(signature.imageKey),
  ]);
  const publicId = crypto.randomBytes(16).toString("base64url");
  const verifyUrl = `${base.value}${publicId}`;
  // One moment for the printed date and for the record.
  const signedAt = new Date();
  const lines = signatureLines({
    name: signature.name,
    designation: signature.designation,
    state: `${OSSG_CONFIG.homeState} State`,
    signedAt,
  });
  const signed = await stamp(source, image, verifyUrl, placement.value, lines);
  const key = `ossg/signed/${caseId}/${publicId}.pdf`;
  await writeFile(key, signed, "application/pdf");

  try {
    await prisma.$transaction(async (tx) => {
      const moved = await tx.ossgCase.updateMany({
        where: {
          id: caseId,
          version: plan.version,
          stage: "SURVEYOR_GENERAL",
        },
        data: {
          stage: "SIGNED",
          returned: false,
          version: { increment: 1 },
        },
      });
      if (moved.count === 0) throw changedElsewhere();
      await tx.ossgSignedDocument.create({
        data: {
          publicId,
          caseId,
          planNumber: plan.planNumber,
          nameOnPlan: plan.nameOnPlan,
          areaSqm: plan.areaSqm,
          signedAt,
          crs: plan.crs,
          corners: plan.corners as object,
          signatureId: signature.id,
          signatureSha256: signature.sha256,
          signatoryName: signature.name,
          designation: signature.designation,
          signedById: actor.id,
          verifyUrl,
          key,
          sizeBytes: signed.length,
          sha256: sha256(signed),
          sourceSha256: sha256(source),
        },
      });
      await tx.ossgCaseEvent.create({
        data: {
          caseId,
          action: "SIGNED",
          stage: "SIGNED",
          actorId: actor.id,
          actorName: nameOf(actor),
        },
      });
      await writeAudit(tx, actor, {
        action: "CASE_SIGNED",
        entity: "Case",
        entityId: caseId,
        before: { stage: "SURVEYOR_GENERAL" },
        after: { stage: "SIGNED", sha256: sha256(signed) },
      });
      // Everyone who handled it from the plan's area.
      const officers = await Promise.all(
        FLOWS[plan.service]
          .map((stage) => STAGE_ROLES[stage])
          .filter((role) => role !== null && AREA_ROLES.includes(role))
          .map((role) => officerFor(tx, role!, plan.areaId))
      );
      await notify(
        tx,
        actor,
        [...new Set(officers.filter((id) => id !== null))],
        [
          planSignedMessage(
            caseId,
            plan.planNumber ?? plan.nameOnPlan,
            signature.name,
            plan.service
          ),
        ]
      );
    });
  } catch (error) {
    await removeFile(key);
    throw error;
  }
  return { verifyUrl };
}

/** A short-lived link to the signed file. */
export async function signedLink(
  actor: OssgActor,
  caseId: string
): Promise<{ url: string }> {
  const plan = await findCase(caseId);
  if (!DOWNLOAD_ROLES[plan.service].some((r) => actor.roles.includes(r))) {
    throw new ForbiddenError();
  }
  const found = await prisma.ossgSignedDocument.findUnique({
    where: { caseId },
    select: { key: true, planNumber: true },
  });
  if (!found) throw new NotFoundError("Signed plan");
  const name = (found.planNumber ?? "plan").replace(/\//g, "-");
  return { url: await signDownload(found.key, `${name}-signed.pdf`) };
}

/** What anyone holding the QR code’s address may see. */
export async function publicPlan(publicId: string): Promise<PublicPlan> {
  const found = await prisma.ossgSignedDocument.findUnique({
    where: { publicId },
  });
  if (!found) throw new NotFoundError("Plan");
  const corners = found.corners as unknown as Point[];
  return {
    planNumber: found.planNumber,
    nameOnPlan: found.nameOnPlan,
    areaSqm: found.areaSqm,
    signedAt: found.signedAt.toISOString(),
    signatoryName: found.signatoryName,
    ring: parcelOnMap(found.crs as CrsCode, corners, []).ring,
  };
}
