export type D1Value = string | number | null;
export type WorkerBindings = {
  DB: { prepare(sql: string): { bind(...params: D1Value[]): { all<T = Record<string, unknown>>(): Promise<{ results: T[] }>; run(): Promise<unknown> } } };
  MEDIA_BUCKET: { put(key: string, body: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>; head(key: string): Promise<unknown | null>; get(key: string): Promise<{ body: ReadableStream<Uint8Array>; httpMetadata?: { contentType?: string } } | null> };
};

let workerBindings: WorkerBindings | undefined;
export function setWorkerBindings(bindings: WorkerBindings) { workerBindings = bindings; }

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;

function requireD1Config() {
  if (!accountId || !databaseId || !apiToken) throw new Error("Cloudflare D1 environment is not configured");
  return { accountId, databaseId, apiToken };
}

export async function d1Query<T = Record<string, unknown>>(sql: string, params: D1Value[] = []): Promise<T[]> {
  if (workerBindings?.DB) {
    const result = await workerBindings.DB.prepare(sql).bind(...params).all<T>();
    return result.results ?? [];
  }
  const { accountId: account, databaseId: database, apiToken: token } = requireD1Config();
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ sql, params }),
  });
  const payload = await response.json() as { success?: boolean; result?: Array<{ results?: T[] }> };
  if (!response.ok || !payload.success) throw new Error(`Cloudflare D1 query failed: ${response.status}`);
  return payload.result?.[0]?.results ?? [];
}

export async function d1Execute(sql: string, params: D1Value[] = []) {
  if (workerBindings?.DB) { await workerBindings.DB.prepare(sql).bind(...params).run(); return; }
  await d1Query(sql, params);
}

function requireR2Binding() {
  if (!workerBindings?.MEDIA_BUCKET) throw new Error("R2 binding is required for media operations");
  return workerBindings.MEDIA_BUCKET;
}

export async function putR2Object(key: string, body: Uint8Array, contentType: string) {
  await requireR2Binding().put(key, body, { httpMetadata: { contentType } });
  return { key, url: `/api/media/${encodeURIComponent(key)}` };
}

export async function headR2Object(key: string) {
  return requireR2Binding().head(key);
}

export async function getR2Object(key: string) {
  const object = await requireR2Binding().get(key);
  if (!object) return { Body: undefined };
  return { Body: { transformToByteArray: async () => new Uint8Array(await new Response(object.body).arrayBuffer()) }, ContentType: object.httpMetadata?.contentType };
}
