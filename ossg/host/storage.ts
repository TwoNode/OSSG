/**
 * HOST ADAPTER: file storage. OSSG keeps its files under `ossg/` in the host\u2019s
 * private bucket and reaches them only with short-lived signed links. It talks to
 * S3 itself, so it needs no host module. `OSSG_S3_ENDPOINT` points it at a
 * stand-in on a developer\u2019s machine. `OSSG_S3_PREFIX` names another folder
 * for this installation (`ossg-staging`) so that staging and production can share
 * a bucket: the keys OSSG keeps are unchanged, only where they sit in the bucket.
 * See ossg/README.md "Dependencies on the host".
 */
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { bucketKey, folderFrom } from "@/ossg/domain/storageKeys";

const LINK_SECONDS = 300;

function client() {
  const region = process.env.AWS_REGION || "us-east-1";
  return new S3Client({
    region,
    endpoint:
      process.env.OSSG_S3_ENDPOINT || `https://s3.${region}.amazonaws.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    },
    // Otherwise a signed upload link carries the checksum of an empty file.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}

const bucket = () => process.env.AWS_BUCKET_NAME || "";

/** Read each time, so a changed setting is seen without a restart of tests. */
const at = (key: string) => ({
  Bucket: bucket(),
  Key: bucketKey(key, folderFrom(process.env.OSSG_S3_PREFIX)),
});

/** A link the browser can PUT one file to. */
export function signUpload(key: string, contentType: string) {
  return getSignedUrl(
    client(),
    new PutObjectCommand({ ...at(key), ContentType: contentType }),
    { expiresIn: LINK_SECONDS }
  );
}

/**
 * A link that downloads the file under `fileName`, or, with `inline`, shows it in
 * the browser (a PDF read in a tab) under that name.
 */
export function signDownload(key: string, fileName: string, inline = false) {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, "_");
  return getSignedUrl(
    client(),
    new GetObjectCommand({
      ...at(key),
      ResponseContentDisposition: `${inline ? "inline" : "attachment"}; filename="${ascii}"`,
    }),
    { expiresIn: LINK_SECONDS }
  );
}

/** The size in bytes, or null when there is nothing under the key. */
export async function fileSize(key: string): Promise<number | null> {
  try {
    const head = await client().send(new HeadObjectCommand(at(key)));
    return head.ContentLength ?? 0;
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })
      .$metadata?.httpStatusCode;
    if (status === 404) return null;
    throw error;
  }
}

export async function readFile(key: string): Promise<Buffer> {
  const object = await client().send(new GetObjectCommand(at(key)));
  return Buffer.from(await object.Body!.transformToByteArray());
}

export async function writeFile(
  key: string,
  bytes: Buffer,
  contentType: string
) {
  await client().send(
    new PutObjectCommand({
      ...at(key),
      Body: bytes,
      ContentType: contentType,
    })
  );
}

export async function removeFile(key: string) {
  await client().send(new DeleteObjectCommand(at(key)));
}
