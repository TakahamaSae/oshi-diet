import { describe, expect, it } from "vitest";
import { S3Client, HeadBucketCommand } from "@aws-sdk/client-s3";

const required = [
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_D1_DATABASE_ID",
  "CLOUDFLARE_API_TOKEN",
  "CLOUDFLARE_R2_BUCKET",
  "CLOUDFLARE_R2_ACCESS_KEY_ID",
  "CLOUDFLARE_R2_SECRET_ACCESS_KEY",
] as const;

describe("Cloudflare credentials", () => {
  it("can access the configured D1 database and R2 bucket", async () => {
    for (const key of required) {
      expect(process.env[key], `${key} is required`).toBeTruthy();
    }

    const d1Response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/d1/database/${process.env.CLOUDFLARE_D1_DATABASE_ID}`,
      { headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` } },
    );
    expect(d1Response.ok, `D1 check failed: ${d1Response.status}`).toBe(true);

    const r2 = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY!,
      },
    });
    await expect(
      r2.send(new HeadBucketCommand({ Bucket: process.env.CLOUDFLARE_R2_BUCKET })),
    ).resolves.toBeDefined();
  }, 30_000);
});
