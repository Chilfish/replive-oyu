/**
 * 抓包归类分析：把 [idx] request/response 文本解析成结构化 JSON，
 * 按端点归类、解析 base64 请求参数、wire 级 dump 请求与响应。
 *
 * 用法：bun tools/analyze-captures.ts [抓包目录]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { loadCaptures, parseStartLine, extractRequestBody, statEndpoints, hostInfo } from "../src/capture";
import { decodeWire, renderWire, schemaSignature } from "../src/wire";

const DIR = process.argv[2] ?? "C:/Users/Chilfish/Desktop/tmp/replive.com";
const OUT_DIR = path.join(__dirname, "../docs/_analysis");

fs.mkdirSync(OUT_DIR, { recursive: true });

const caps = loadCaptures(DIR);
const endpoints = statEndpoints(caps);

interface EndpointReport {
  key: string;
  method: string;
  path: string;
  count: number;
  statuses: Record<number, number>;
  requestSchema: string[];
  responseSchemas: string[];
  samples: any[];
  errorResponses: any[];
}

const reports: EndpointReport[] = [];

for (const e of endpoints) {
  const requestSchemas = new Set<string>();
  const responseSchemas = new Set<string>();
  const samples: any[] = [];
  const errorResponses: any[] = [];

  for (const s of e.requestSamples.slice(0, 40)) {
    const reqNode = s.request && s.request.length ? decodeWire(s.request) : null;
    const resNode = s.response.length ? decodeWire(s.response) : null;
    if (reqNode) requestSchemas.add(schemaSignature(reqNode));
    if (resNode) responseSchemas.add(schemaSignature(resNode));

    const isJson = /json/.test(s.contentType);
    if (isJson && s.response.length) {
      errorResponses.push({ idx: s.idx, body: Buffer.from(s.response).toString("utf8") });
      continue;
    }

    if (samples.length < 4) {
      samples.push({
        idx: s.idx,
        requestWire: reqNode ? renderWire(reqNode) : null,
        responseWire: resNode ? renderWire(resNode) : null,
        responseSignature: resNode ? schemaSignature(resNode) : null,
      });
    }
  }

  reports.push({
    key: e.key,
    method: e.method,
    path: e.path,
    count: e.count,
    statuses: e.statuses,
    requestSchema: [...requestSchemas],
    responseSchemas: [...responseSchemas],
    samples,
    errorResponses,
  });
}

// 抓包文本保真度：content-length 与实际文本 body 字节数是否一致
const fidelity = caps.map((c) => {
  const reqLen = Number(c.req.headers["content-length"] ?? -1);
  const resLen = Number(c.res.headers["content-length"] ?? -1);
  return {
    idx: c.idx,
    path: parseStartLine(c.req).target,
    reqDeclared: reqLen,
    reqActual: c.req.body.length,
    resDeclared: resLen,
    resActual: c.res.body.length,
    reqLossy: reqLen >= 0 && reqLen !== c.req.body.length,
    resLossy: resLen >= 0 && resLen !== c.res.body.length,
  };
});

const lossy = fidelity.filter((f) => f.reqLossy || f.resLossy);

const host = caps.length ? hostInfo(caps[caps.length - 1].req) : null;

const report = {
  generatedAt: new Date().toISOString(),
  captureDir: DIR,
  totalCaptures: caps.length,
  host,
  endpoints: reports,
  fidelity: {
    lossyCount: lossy.length,
    lossy: lossy.slice(0, 40),
  },
};

fs.writeFileSync(path.join(OUT_DIR, "endpoints.json"), JSON.stringify(report, null, 2));

// 控制台摘要
console.log(`抓包 ${caps.length} 对，端点 ${reports.length} 个。\n`);
for (const r of reports) {
  console.log(`## ${r.method} ${r.path}  ×${r.count}  ${JSON.stringify(r.statuses)}`);
  console.log(`   req:  ${r.requestSchema.join(" | ") || "(empty)"}`);
  console.log(`   res:  ${r.responseSchemas.join(" | ") || "(empty)"}`);
}
console.log(`\n保真度：${lossy.length}/${caps.length} 对存在 content-length 与实际文本字节不一致（二进制被替换）。`);
if (lossy.length) {
  console.log(lossy.slice(0, 10).map((l) => `  #${l.idx} req ${l.reqDeclared}->${l.reqActual} res ${l.resDeclared}->${l.resActual}`).join("\n"));
}
console.log(`\n详细报告写入 ${path.join(OUT_DIR, "endpoints.json")}`);
