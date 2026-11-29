/** Connect-protocol 客户端：GET(base64 message) / POST(application/proto) 两种调用形态 */

export const BASE_URL = "https://api.replive.com";

export interface AuthContext {
  /** Bearer JWT */
  token: string;
  /** 刷新 access token 用的会话串（uid.sid.hmac） */
  refreshToken?: string;
  /** x-replive-guest-token，可选 */
  guestToken?: string;
  userAgent?: string;
}

export interface CallOptions {
  method?: "GET" | "POST";
  auth: AuthContext;
  /** 直接给原始字节 */
  body?: Uint8Array;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface CallResult {
  status: number;
  contentType: string;
  bytes: Uint8Array;
  text: string;
  ok: boolean;
  error?: { code: string; message: string };
}

const DEFAULT_UA = "v4.8.2 sdk_gphone64_x86_64 Android 16";

export async function call(
  servicePath: string,
  opts: CallOptions,
): Promise<CallResult> {
  const method = opts.method ?? (opts.body && opts.body.length ? "POST" : "GET");
  let url = `${BASE_URL}${servicePath}`;
  const headers: Record<string, string> = {
    "user-agent": opts.auth.userAgent ?? DEFAULT_UA,
    accept: "application/json",
  };
  if (opts.auth.token) {
    headers.authorization = opts.auth.token.startsWith("Bearer ") ? opts.auth.token : `Bearer ${opts.auth.token}`;
  }
  if (opts.auth.guestToken) headers["x-replive-guest-token"] = opts.auth.guestToken;

  let body: Uint8Array | undefined;
  if (method === "GET") {
    const b64 = Buffer.from(opts.body ?? new Uint8Array()).toString("base64");
    url += `?encoding=proto&base64=1&message=${encodeURIComponent(b64)}`;
  } else {
    body = opts.body ?? new Uint8Array();
    headers["content-type"] = "application/proto";
    headers["accept-charset"] = "UTF-8";
  }

  const res = await fetch(url, {
    method,
    headers,
    body,
    signal: opts.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 20000),
  });
  const bytes = new Uint8Array(await res.arrayBuffer());
  const contentType = res.headers.get("content-type") ?? "";
  const text = Buffer.from(bytes).toString("utf8");
  let error: CallResult["error"];
  if (!res.ok || contentType.includes("json")) {
    try {
      const j = JSON.parse(text);
      if (j?.code) error = { code: j.code, message: j.message ?? "" };
    } catch {
      /* 非 JSON */
    }
  }
  return { status: res.status, contentType, bytes, text, ok: res.ok, error };
}

/** 便捷封装：直接拿到解码后的 wire 树 */
export async function callWire(servicePath: string, opts: CallOptions) {
  const { decodeWire } = await import("./wire");
  const res = await call(servicePath, opts);
  return { res, node: res.bytes.length ? decodeWire(res.bytes) : null };
}
