import { z } from "zod";

/**
 * The shortest SETUP_TOKEN that opens the setup page. A shorter value counts as
 * "not set", so a weak token can never be what stands between the internet and
 * the first Super Admin account.
 */
export const MIN_SETUP_TOKEN_LENGTH = 32;

export const MIN_PASSWORD_LENGTH = 10;
/** bcrypt reads only the first 72 bytes, so a longer password would be cut without a word. */
export const MAX_PASSWORD_LENGTH = 72;

/** What the setup page sends. */
export const setupSchema = z.object({
  token: z.string().trim().min(1, "Enter the setup token."),
  firstName: z.string().trim().min(1, "Enter the first name.").max(80),
  lastName: z.string().trim().min(1, "Enter the last name.").max(80),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address.")
    .max(254),
  password: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(MAX_PASSWORD_LENGTH, `Use at most ${MAX_PASSWORD_LENGTH} characters.`),
});

export type SetupInput = z.infer<typeof setupSchema>;

/** What the page is told before it shows the form. */
export type SetupStatus = { open: boolean };
