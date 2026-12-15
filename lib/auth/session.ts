import crypto from "crypto";
import prisma from "@/lib/prisma";
import { Platform } from "@/utils/platform";
import { verifyToken, signAccessToken, type JWTPayload } from "@/lib/auth/jwt";
import {
  getAccessTokenCookie,
  clearAuthCookies,
  setAccessTokenCookie,
  setAuthCookies,
} from "@/lib/auth/cookies";
import { findUserById } from "@/lib/auth/userLookup";

/** The signed-in officer's token payload, or null. Only this platform's cookie counts. */
export async function getServerSession(
  platform: Platform
): Promise<JWTPayload | null> {
  const token = await getAccessTokenCookie(platform);
  if (!token) return null;
  const payload = await verifyToken(token);
  if (!payload || payload.platform !== platform) return null;
  return payload;
}

const sha256 = (value: string) =>
  crypto.createHash("sha256").update(value).digest("hex");

/**
 * Starts a session: a new refresh-token family, its first access token, both
 * set as cookies. Only a hash of the refresh token is stored.
 */
export async function issueSession(
  userId: string,
  role: string,
  platform: Platform,
  refreshMaxAgeSeconds: number
): Promise<void> {
  const raw = crypto.randomBytes(32).toString("hex");
  await prisma.refreshToken.create({
    data: {
      userId,
      platform,
      tokenHash: sha256(raw),
      familyId: crypto.randomUUID(),
      expiresAt: new Date(Date.now() + refreshMaxAgeSeconds * 1000),
    },
  });
  const accessToken = await signAccessToken({ sub: userId, role, platform });
  await setAuthCookies(platform, accessToken, raw, refreshMaxAgeSeconds);
}

export type RefreshResult =
  { ok: true } | { ok: false; reason: "invalid" | "inactive" };

const GRACE_PERIOD_MS = 30 * 1000;

/**
 * Swaps a refresh token for a new access and refresh token. A token used twice
 * is theft, so replaying one that was already swapped revokes its whole family,
 * except within 30 seconds of the swap (a response lost on the way). The new
 * token keeps the old one's expiry: swapping does not extend a session.
 */
export async function rotateRefreshToken(
  platform: Platform,
  rawRefreshToken: string
): Promise<RefreshResult> {
  const tokenHash = sha256(rawRefreshToken);
  const newRaw = crypto.randomBytes(32).toString("hex");
  const newHash = sha256(newRaw);

  const claimed = await prisma.$transaction(async (tx) => {
    const claim = await tx.refreshToken.updateMany({
      where: {
        tokenHash,
        platform,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date(), replacedBy: newHash },
    });
    if (claim.count === 0) return null;
    const current = await tx.refreshToken.findUnique({ where: { tokenHash } });
    if (!current) return null;
    await tx.refreshToken.create({
      data: {
        userId: current.userId,
        platform,
        tokenHash: newHash,
        familyId: current.familyId,
        expiresAt: current.expiresAt,
      },
    });
    return current;
  });

  if (!claimed) {
    const existing = await prisma.refreshToken.findUnique({
      where: { tokenHash },
    });
    if (
      existing &&
      existing.platform === platform &&
      existing.revokedAt &&
      existing.replacedBy &&
      Date.now() - existing.revokedAt.getTime() < GRACE_PERIOD_MS
    ) {
      const successor = await prisma.refreshToken.findUnique({
        where: { tokenHash: existing.replacedBy },
      });
      const user =
        successor && !successor.revokedAt && successor.expiresAt > new Date()
          ? await findUserById(successor.userId)
          : null;
      if (user?.isActive) {
        await setAccessTokenCookie(
          platform,
          await signAccessToken({ sub: user.id, role: user.role, platform })
        );
        return { ok: true };
      }
    }
    if (existing?.revokedAt) {
      await prisma.refreshToken.updateMany({
        where: { familyId: existing.familyId },
        data: { revokedAt: new Date() },
      });
    }
    await clearAuthCookies(platform);
    return { ok: false, reason: "invalid" };
  }

  const user = await findUserById(claimed.userId);
  if (!user || !user.isActive) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash: newHash },
      data: { revokedAt: new Date() },
    });
    await clearAuthCookies(platform);
    return { ok: false, reason: "inactive" };
  }

  await setAuthCookies(
    platform,
    await signAccessToken({ sub: user.id, role: user.role, platform }),
    newRaw,
    Math.max(0, Math.floor((claimed.expiresAt.getTime() - Date.now()) / 1000))
  );
  return { ok: true };
}

/** Ends every session of an officer and clears this browser's cookies. */
export async function revokeUserSession(
  platform: Platform,
  userId?: string | null
): Promise<void> {
  if (userId) {
    await prisma.refreshToken
      .updateMany({
        where: { userId, platform, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => {});
  }
  await clearAuthCookies(platform);
}
