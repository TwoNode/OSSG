/** HOST ADAPTER: sign-in screens and session renewal. See ossg/README.md "Dependencies on the host". */
export { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
export { NativeAuthCard } from "@/components/auth/NativeAuthCard";
export { ResetPasswordCard } from "@/components/auth/ResetPasswordCard";
export { useNativeAuthRefresh } from "@/hooks/useNativeAuthRefresh";
export { clientRefreshManager } from "@/lib/auth/clientRefreshManager";
export { requestPasswordReset } from "@/lib/auth/authApiClient";

/** The host's sign-out endpoint; it takes `{ platform }`. */
export const LOGOUT_URL = "/api/v1/auth/logout";
