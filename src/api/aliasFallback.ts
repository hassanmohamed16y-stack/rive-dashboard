/**
 * P2d-5: the backend serves some admin routes under more than one prefix. A write may be tried on the alias prefix only
 * when the first prefix answered "404 not found" (the route does not exist there, so nothing was applied). A timeout,
 * a 5xx or a 403 says nothing about whether the first request was applied, so it must never be re-sent: approving an
 * action or switching a workflow to auto-execute could otherwise run twice.
 */
export const isRouteNotFound = (error: unknown): boolean =>
  typeof error === "object" && error !== null && (error as { response?: { status?: number } }).response?.status === 404;
