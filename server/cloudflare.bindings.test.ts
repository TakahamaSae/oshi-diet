import { describe, expect, it } from "vitest";
import { getR2Object, headR2Object, putR2Object, setWorkerBindings } from "./cloudflare";

describe("Cloudflare R2 binding adapter", () => {
  it("uses the native R2 binding for media operations", async () => {
    const stored = new Map<string, { body: Uint8Array; contentType: string }>();
    const bucket = {
      async put(key: string, body: Uint8Array, options?: { httpMetadata?: { contentType?: string } }) {
        stored.set(key, { body, contentType: options?.httpMetadata?.contentType ?? "application/octet-stream" });
      },
      async head(key: string) {
        return stored.has(key) ? { key } : null;
      },
      async get(key: string) {
        const object = stored.get(key);
        if (!object) return null;
        return { body: new Response(object.body).body!, httpMetadata: { contentType: object.contentType } };
      },
    };
    setWorkerBindings({ DB: {} as never, MEDIA_BUCKET: bucket });

    const body = new Uint8Array([1, 2, 3]);
    await expect(putR2Object("users/1/icon.png", body, "image/png")).resolves.toEqual({ key: "users/1/icon.png", url: "/api/media/users%2F1%2Ficon.png" });
    await expect(headR2Object("users/1/icon.png")).resolves.toEqual({ key: "users/1/icon.png" });
    const object = await getR2Object("users/1/icon.png");
    await expect(object.Body?.transformToByteArray()).resolves.toEqual(body);
    expect(object.ContentType).toBe("image/png");
  });
});
