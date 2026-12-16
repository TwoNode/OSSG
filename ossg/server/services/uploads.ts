/**
 * Taking a file from the browser. It uploads to a temporary key with a signed
 * link; the server then reads the bytes, checks them and writes them under a key
 * no link was ever given for, so what was checked is what is kept.
 */
import { createHash, randomUUID } from "crypto";
import {
  fileSize,
  readFile,
  removeFile,
  signUpload,
  writeFile,
} from "@/ossg/host/storage";
import {
  contentTypeOf,
  extensionOf,
  ruleMatches,
  ruleProblem,
  type FileRule,
} from "@/ossg/domain/documents";
import { invalid } from "@/ossg/server/services/caseRules";

const incoming = (folder: string) => `ossg/incoming/${folder}/`;

/** A link for one upload. `folder` is whatever the file is for, such as a plan's id. */
export async function openUpload(
  folder: string,
  rule: FileRule,
  input: { fileName: string; size: number }
) {
  const problem = ruleProblem(rule, input.fileName, input.size);
  if (problem) throw invalid("file", problem);

  const uploadKey = `${incoming(folder)}${randomUUID()}.${extensionOf(input.fileName)}`;
  const contentType = contentTypeOf(rule, input.fileName);
  return {
    uploadKey,
    contentType,
    uploadUrl: await signUpload(uploadKey, contentType),
  };
}

/** What arrived, checked. `keep` stores it for good; `done` clears the temporary copy. */
export async function takeUpload(
  folder: string,
  rule: FileRule,
  input: { fileName: string; uploadKey: string }
) {
  const { fileName, uploadKey } = input;
  // Only a key this folder was given; never another file of the bucket.
  if (
    !uploadKey.startsWith(incoming(folder)) ||
    !/^[a-z0-9-]+\.[a-z0-9]+$/.test(uploadKey.slice(incoming(folder).length))
  ) {
    throw invalid("file", "That upload does not belong here.");
  }
  const size = await fileSize(uploadKey);
  if (size === null) {
    throw invalid("file", "The file did not arrive. Try again.");
  }
  const problem = ruleProblem(rule, fileName, size);
  const bytes = problem ? null : await readFile(uploadKey);
  if (!bytes || !ruleMatches(rule, fileName, bytes)) {
    await removeFile(uploadKey);
    throw invalid(
      "file",
      problem ?? `That is not a real .${extensionOf(fileName)} file.`
    );
  }

  return {
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    fileName: fileName.slice(0, 200),
    /** Stores the bytes as `<name>-<random>.<extension>` and returns that key. */
    async keep(name: string) {
      const key = `${name}-${randomUUID()}.${extensionOf(fileName)}`;
      await writeFile(key, bytes, contentTypeOf(rule, fileName));
      return key;
    },
    done: () => removeFile(uploadKey),
  };
}
