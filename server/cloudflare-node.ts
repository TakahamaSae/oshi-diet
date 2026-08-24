import { S3Client, PutObjectCommand, HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { d1Execute, d1Query, setWorkerBindings, type D1Value, type WorkerBindings } from "./cloudflare";

export { d1Execute, d1Query, setWorkerBindings };
export type { D1Value, WorkerBindings };

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const bucket = process.env.CLOUDFLARE_R2_BUCKET;
let r2Client: S3Client | undefined;

function getR2Client() {
  if (!accountId || !bucket) throw new Error("Cloudflare R2 environment is not configured");
  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return { client: r2Client, bucket };
}

export async function putR2Object(key: string, body: Uint8Array, contentType: string) {
  const { client, bucket: targetBucket } = getR2Client();
  await client.send(new PutObjectCommand({ Bucket: targetBucket, Key: key, Body: body, ContentType: contentType }));
  return { key, url: `/api/media/${encodeURIComponent(key)}` };
}

export function headR2Object(key: string) {
  const { client, bucket: targetBucket } = getR2Client();
  return client.send(new HeadObjectCommand({ Bucket: targetBucket, Key: key }));
}

export function getR2Object(key: string) {
  const { client, bucket: targetBucket } = getR2Client();
  return client.send(new GetObjectCommand({ Bucket: targetBucket, Key: key }));
}
