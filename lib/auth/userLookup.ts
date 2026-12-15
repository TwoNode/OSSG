import { ossgAccounts } from "@/ossg/server/accountStore";

/** What the sign-in routes need to know about an account. */
export type NativeAuthUser = {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  passwordHash: string | null;
  role: string;
  isActive: boolean;
  emailVerified: boolean;
  emailVerifiedVia: string | null;
  createdAt: Date;
  phone: string | null;
};

/** Officers are the only accounts here; the `platform` argument is the sign-in routes' own. */
export const findUserByEmail = (email: string) =>
  ossgAccounts.findByEmail(email.trim());

export const findUserById = (id: string) => ossgAccounts.findById(id);

export const updatePasswordHash = (id: string, passwordHash: string | null) =>
  ossgAccounts.setPasswordHash(id, passwordHash);
