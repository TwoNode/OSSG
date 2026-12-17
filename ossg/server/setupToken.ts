/** The setup token: where it is read and how a guess is compared. No database in here. */
import crypto from "crypto";
import { MIN_SETUP_TOKEN_LENGTH } from "@/ossg/domain/setup";

/** The SETUP_TOKEN setting, or null when it is missing or too short to trust. */
export function configuredSetupToken(): string | null {
  const token = process.env.SETUP_TOKEN?.trim();
  return token && token.length >= MIN_SETUP_TOKEN_LENGTH ? token : null;
}

/** Compares without stopping at the first wrong character, so the time taken says nothing about the token. */
export function isSetupToken(given: string, expected: string): boolean {
  const hash = (value: string) =>
    crypto.createHash("sha256").update(value).digest();
  return crypto.timingSafeEqual(hash(given), hash(expected));
}
