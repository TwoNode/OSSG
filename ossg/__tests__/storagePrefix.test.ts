/**
 * The storage adapter with the S3 library stubbed: which key does the bucket
 * actually receive, with and without OSSG_S3_PREFIX?
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sent = vi.hoisted(
  () => [] as { name: string; input: Record<string, unknown> }[]
);

vi.mock("@aws-sdk/client-s3", () => {
  const command = (name: string) =>
    class {
      input: Record<string, unknown>;
      constructor(input: Record<string, unknown>) {
        this.input = input;
        (this as unknown as { name: string }).name = name;
      }
    };
  return {
    S3Client: class {
      async send(c: { name: string; input: Record<string, unknown> }) {
        sent.push({ name: c.name, input: c.input });
        return {
          ContentLength: 3,
          Body: { transformToByteArray: async () => [1] },
        };
      }
    },
    PutObjectCommand: command("Put"),
    GetObjectCommand: command("Get"),
    HeadObjectCommand: command("Head"),
    DeleteObjectCommand: command("Delete"),
  };
});
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: async (_c: unknown, c: { input: Record<string, unknown> }) =>
    `https://signed.test/${c.input.Bucket}/${c.input.Key}`,
}));

const KEY = "ossg/cases/abc/pdf";

describe("storage with OSSG_S3_PREFIX", () => {
  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("AWS_BUCKET_NAME", "one-bucket");
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllEnvs());

  const every = async () => {
    const s = await import("@/ossg/host/storage");
    const links = [
      await s.signUpload(KEY, "application/pdf"),
      await s.signDownload(KEY, "plan.pdf"),
    ];
    await s.fileSize(KEY);
    await s.readFile(KEY);
    await s.writeFile(KEY, Buffer.from("x"), "application/pdf");
    await s.removeFile(KEY);
    return links;
  };

  it("uses the keys as they are when no folder is set", async () => {
    vi.stubEnv("OSSG_S3_PREFIX", "");
    const links = await every();
    expect(new Set(sent.map((c) => c.input.Key))).toEqual(new Set([KEY]));
    expect(links.every((l) => l.endsWith(`one-bucket/${KEY}`))).toBe(true);
  });

  it("puts every read, write, delete and signed link in the named folder", async () => {
    vi.stubEnv("OSSG_S3_PREFIX", "ossg-staging");
    const links = await every();
    const inFolder = "ossg-staging/cases/abc/pdf";
    expect(sent.map((c) => c.name)).toEqual(["Head", "Get", "Put", "Delete"]);
    expect(new Set(sent.map((c) => c.input.Key))).toEqual(new Set([inFolder]));
    expect(links.every((l) => l.endsWith(`one-bucket/${inFolder}`))).toBe(true);
  });

  it("refuses a setting that is not a plain folder name, before touching the bucket", async () => {
    vi.stubEnv("OSSG_S3_PREFIX", "../elsewhere");
    const s = await import("@/ossg/host/storage");
    await expect(s.readFile(KEY)).rejects.toThrow(/plain folder name/);
    expect(sent).toHaveLength(0);
  });
});
