"use client";

/** The browser's calls to /api/v1/ossg/*. A call refused for an expired session is renewed once and retried. */
import { OSSG_CONFIG } from "@/ossg/domain/config";
import { Platform, type ApiResult } from "@/ossg/host/platform";
import { clientRefreshManager } from "@/ossg/host/web/auth";

type Init = { method?: string; body?: unknown };

async function call<T>(
  base: string,
  platform: Platform,
  path: string,
  init?: Init,
  isRetry = false
): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    method: init?.method ?? "GET",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  if (res.status === 401 && !isRetry) {
    if (await clientRefreshManager.refresh(platform)) {
      return call<T>(base, platform, path, init, true);
    }
  }
  const result = (await res.json()) as ApiResult<T>;
  if (!result.success) {
    throw new OssgApiError(
      result.error || "Something went wrong",
      res.status,
      (result as { details?: unknown }).details
    );
  }
  return result.data as T;
}

export const ossgFetch = <T>(path: string, init?: Init) =>
  call<T>(OSSG_CONFIG.apiPath, Platform.OSSG, path, init);

export class OssgApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown
  ) {
    super(message);
  }
}

export const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong";
