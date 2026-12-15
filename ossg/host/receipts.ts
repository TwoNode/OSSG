/**
 * HOST ADAPTER: the payment receipt check a Certificate of Deposit goes through
 * (LASG and Remita links, payer, reference, amount). Surfboard does the
 * reading; OSSG sends the two links and the amount due. See ossg/README.md.
 *
 * "One payment, one use" is kept on both sides: OSSG remembers the references
 * it has taken (ossg/server/services/payments.ts) and tells Surfboard which
 * reference an application used when it holds the plans, so Surfboard can
 * refuse it for a batch. `rrrUsedInSurfboard` is Surfboard's half of the check.
 */
import { callSurfboard } from "@/ossg/host/surfboardClient";

export type ReceiptCheck = {
  remitaData: { rrr: string; amountBeforeFee: number };
  rrrUsedInSurfboard: boolean;
};

export async function checkReceiptPair(
  userId: string,
  lasgReceiptUrl: string,
  remitaReceiptUrl: string,
  due: {
    label: string;
    amount: number;
    /** Naira the paid amount may differ from `amount` by. */
    tolerance: number;
    revenueCode?: string;
  }
): Promise<ReceiptCheck> {
  return callSurfboard<ReceiptCheck>("POST", "/receipts/check", {
    userId,
    lasgReceiptUrl,
    remitaReceiptUrl,
    ...due,
  });
}
