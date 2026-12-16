"use client";

/** One file, straight to storage: ask for a link, send it, then have the server check it. */
import { ruleProblem, type FileRule } from "@/ossg/domain/documents";
import { ossgFetch } from "@/ossg/web/apiClient";

export async function uploadFile(
  file: File,
  rule: FileRule,
  to: { open: string; finish: string; fields: Record<string, string> }
) {
  const problem = ruleProblem(rule, file.name, file.size);
  if (problem) throw new Error(problem);
  const { uploadUrl, uploadKey, contentType } = await ossgFetch<{
    uploadUrl: string;
    uploadKey: string;
    contentType: string;
  }>(to.open, {
    method: "POST",
    body: { ...to.fields, fileName: file.name, size: file.size },
  });
  const sent = await fetch(uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });
  if (!sent.ok) throw new Error("The file did not upload. Try again.");
  await ossgFetch(to.finish, {
    method: "POST",
    body: { ...to.fields, fileName: file.name, uploadKey },
  });
}
