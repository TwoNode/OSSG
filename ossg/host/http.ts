/** HOST ADAPTER: sessions, errors and request checks. See ossg/README.md "Dependencies on the host". */
export { withAuth } from "@/lib/api/withAuth";
export { validateBody } from "@/lib/api/validate";
export {
  ApiError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  RateLimitError,
  UnauthenticatedError,
  ValidationError,
} from "@/lib/api/errors";
export { validateCSRF } from "@/lib/auth/csrf";
export { handleApiError } from "@/lib/api/errors";
export {
  consumeRateLimit,
  countAttempts,
  getClientIp,
  recordAttempt,
} from "@/lib/auth/rateLimit";
