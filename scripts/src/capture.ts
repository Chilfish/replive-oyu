/** 解析 Burp/Charles 风格的抓包文本：[idx] request/response_<host>_message.txt */

import * as fs from "node:fs";
import * as path from "node:path";

export interface HttpMessage {
  idx: string;
  raw: string;
  startLine: string;
  headers: Record<string, string>;
  headerList: [string, string][];
  body: Uint8Array;
  /** 文本化后的 body（抓包文件本身是文本） */
  bodyText: string;
}

export interface Capture {
  idx: string;
  req: HttpMessage;
  res: HttpMessage;
}

export function parseHttp(text: string, idx: string): HttpMessage {
  const sep = text.search(/\r?\n\r?\n/);
  const head = sep === -1 ? text : text.slice(0, sep);
  const bodyText = sep === -1 ? "" : text.slice(sep).replace(/^\r?\n\r?\n/, "");
  const lines = head.split(/\r?\n/);
  const headerList: [string, string][] = [];
  for (const line of lines.slice(1)) {
    const i = line.indexOf(":");
    if (i > 0) headerList.push([line.slice(0, i).trim().toLowerCase(), line.slice(i + 1).trim()]);
  }
  const headers = Object.fromEntries(headerList);
  return {
    idx,
    raw: text,
    startLine: lines[0] ?? "",
    headers,
    headerList,
    body: new TextEncoder().encode(bodyText),
    bodyText,
  };
}

export function parseStartLine(m: HttpMessage) {
  const sm = m.startLine.match(/^([A-Z]+)\s+(\S+)\s+(HTTP\/[\d.]+)$/);
  if (sm) return { method: sm[1], target: sm[2], version: sm[3], status: undefined as number | undefined };
  const rm = m.startLine.match(/^HTTP\/[\d.]+ (\d+)/);
  return { method: undefined, target: undefined, version: rm?.[0], status: rm ? Number(rm[1]) : undefined };
}

export function loadCaptures(dir: string): Capture[] {
  const files = fs.readdirSync(dir);
  const idxs = [...new Set(files.map((f) => f.match(/^\[(\d+)\]/)?.[1]).filter(Boolean) as string[])]
    .sort((a, b) => Number(a) - Number(b));
  const out: Capture[] = [];
  for (const idx of idxs) {
    const reqPath = path.join(dir, `[${idx}] request_api.replive.com_message.txt`);
    const resPath = path.join(dir, `[${idx}] response_api.replive.com_message.txt`);
    if (!fs.existsSync(reqPath) || !fs.existsSync(resPath)) continue;
    out.push({
      idx,
      req: parseHttp(fs.readFileSync(reqPath, "utf8"), idx),
      res: parseHttp(fs.readFileSync(resPath, "utf8"), idx),
    });
  }
  return out;
}

/** 从 GET 的 ?message=base64 或 POST 的 body 中取出 protobuf 请求字节 */
export function extractRequestBody(m: HttpMessage): Uint8Array | null {
  const { method, target } = parseStartLine(m);
  if (method === "GET" && target) {
    const q = target.split("?")[1];
    if (!q) return null;
    const params = new URLSearchParams(q);
    const message = params.get("message");
    if (!message) return null;
    return new Uint8Array(Buffer.from(message, "base64"));
  }
  if (method === "POST") return m.body.length ? m.body : null;
  return null;
}

export interface EndpointStat {
  key: string;
  method: string;
  path: string;
  count: number;
  statuses: Record<number, number>;
  requestSamples: { idx: string; request: Uint8Array | null; response: Uint8Array; contentType: string }[];
}

export function statEndpoints(caps: Capture[]): EndpointStat[] {
  const map = new Map<string, EndpointStat>();
  for (const c of caps) {
    const r = parseStartLine(c.req);
    const res = parseStartLine(c.res);
    const pathOnly = (r.target ?? "").split("?")[0];
    const key = `${r.method} ${pathOnly}`;
    let e = map.get(key);
    if (!e) {
      e = {
        key,
        method: r.method!,
        path: pathOnly,
        count: 0,
        statuses: {},
        requestSamples: [],
      };
      map.set(key, e);
    }
    e.count++;
    e.statuses[res.status ?? 0] = (e.statuses[res.status ?? 0] ?? 0) + 1;
    e.requestSamples.push({
      idx: c.idx,
      request: extractRequestBody(c.req),
      response: c.res.body,
      contentType: c.res.headers["content-type"] ?? "",
    });
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

export function hostInfo(m: HttpMessage) {
  return {
    host: m.headers.host,
    userAgent: m.headers["user-agent"],
    authorization: m.headers.authorization?.replace(/^Bearer\s+/i, ""),
    guestToken: m.headers["x-replive-guest-token"],
    contentType: m.headers["content-type"],
    contentLength: m.headers["content-length"],
    accept: m.headers.accept,
  };
}
