/** JWT 解码与 access token 刷新 */

import { call } from "./connect";
import type { AuthContext } from "./connect";
import { decodeWire } from "./wire";
import { ProtoWriter } from "./protowriter";

export interface JwtDecoded {
  header: Record<string, unknown>;
  payload: Record<string, any>;
  signature: string;
  expiresAt?: string;
  expired?: boolean;
}

export function decodeJwt(token: string): JwtDecoded {
  const [header, payload, signature] = token.split(".");
  const dec = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString("utf8"));
  const p = dec(payload);
  return {
    header: dec(header),
    payload: p,
    signature,
    expiresAt: p.exp ? new Date(p.exp * 1000).toISOString() : undefined,
    expired: p.exp ? p.exp * 1000 < Date.now() : undefined,
  };
}

/**
 * POST /user.v1.UserService/RefreshAccessToken
 * 请求 {1: refreshToken}，响应 {1: accessToken, 2: Timestamp}
 * 不需要 Authorization；refresh token 可重复使用。
 */
export async function refreshAccessToken(auth: AuthContext): Promise<{ token: string; expiresAt: string; raw: any }> {
  if (!auth.refreshToken) throw new Error("缺少 refreshToken，先跑 token extract / token login");
  const res = await call("/user.v1.UserService/RefreshAccessToken", {
    auth: { token: "", userAgent: auth.userAgent },
    body: new ProtoWriter().string(1, auth.refreshToken).finish(),
    method: "POST",
  });
  if (!res.ok) throw new Error(`RefreshAccessToken 失败: ${res.status} ${res.error?.code ?? res.text.slice(0, 100)}`);
  const node = decodeWire(res.bytes);
  const token = node.fields.find((f) => f.field === 1 && typeof f.value === "string")?.value as string | undefined;
  if (!token) throw new Error("RefreshAccessToken 响应里没有 access token");
  return { token, expiresAt: decodeJwt(token).expiresAt!, raw: node };
}
