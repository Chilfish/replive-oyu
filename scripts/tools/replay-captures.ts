/**
 * 复放抓包中的 GET 请求，抓真实响应并合并出每个端点的字段 schema。
 * 用法：bun tools/replay-captures.ts
 * 输出：docs/_analysis/replayed.json
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { loadCaptures, parseStartLine, extractRequestBody } from "../src/capture";
import { call } from "../src/connect";
import { decodeWire, renderWire, type WireNode, type WireField } from "../src/wire";

const CAPTURE_DIR = "C:/Users/Chilfish/Desktop/tmp/replive.com";
const auth = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/token.json"), "utf8"));
const OUT = path.join(__dirname, "../docs/_analysis/replayed.json");

/** 合并同一 message 类型的字段观测 */
interface FieldObs {
  field: number;
  wire: number;
  types: Set<string>;
  samples: Set<string>;
  children?: Map<number, FieldObs>;
}

function mergeObs(node: WireNode, target: Map<number, FieldObs>) {
  for (const f of node.fields) {
    const desc = describe(f);
    let o = target.get(f.field);
    if (!o) {
      o = { field: f.field, wire: f.wire, types: new Set(), samples: new Set() };
      target.set(f.field, o);
    }
    o.types.add(desc.type);
    if (desc.sample) o.samples.add(desc.sample);
    if (desc.child) {
      o.children ??= new Map();
      mergeObs(desc.child, o.children);
    }
  }
}

function describe(f: WireField): { type: string; sample?: string; child?: WireNode } {
  if (typeof f.value === "object" && f.value !== null && "fields" in f.value) {
    return { type: "message", child: f.value as WireNode };
  }
  if (f.value instanceof Uint8Array) return { type: "bytes", sample: Buffer.from(f.value).toString("base64").slice(0, 40) };
  if (typeof f.value === "string") return { type: "string", sample: f.value.slice(0, 60) };
  return { type: "varint", sample: String(f.value) };
}

function renderObs(map: Map<number, FieldObs>, indent = 0): any {
  const pad = "  ".repeat(indent);
  const out: Record<string, any> = {};
  for (const f of [...map.values()].sort((a, b) => a.field - b.field)) {
    const samples = [...f.samples].slice(0, 3);
    if (f.types.has("message") && f.children) {
      out[`${f.field}`] = { type: "message", children: renderObs(f.children, indent + 1) };
    } else {
      out[`${f.field}`] = { type: [...f.types].join("|"), samples };
    }
  }
  return out;
}

function renderObsText(map: Map<number, FieldObs>, indent = 0): string {
  const pad = "  ".repeat(indent);
  const lines: string[] = [];
  for (const f of [...map.values()].sort((a, b) => a.field - b.field)) {
    if (f.types.has("message") && f.children) {
      lines.push(`${pad}#${f.field} message`);
      lines.push(renderObsText(f.children, indent + 1));
    } else {
      lines.push(`${pad}#${f.field} ${[...f.types].join("|")}  e.g. ${[...f.samples].slice(0, 2).map((s) => JSON.stringify(s)).join(" , ")}`);
    }
  }
  return lines.join("\n");
}

const caps = loadCaptures(CAPTURE_DIR);

// 每个端点挑响应最大的一个 GET 样本
const best = new Map<string, { idx: string; target: string; body: Uint8Array; size: number }>();
for (const c of caps) {
  const r = parseStartLine(c.req);
  if (r.method !== "GET" || !r.target) continue;
  const p = r.target.split("?")[0];
  const body = extractRequestBody(c.req) ?? new Uint8Array();
  const size = c.res.body.length;
  const prev = best.get(p);
  if (!prev || size > prev.size) best.set(p, { idx: c.idx, target: r.target, body, size });
}

const result: Record<string, any> = {};
let i = 0;
for (const [p, s] of best) {
  i++;
  const res = await call(p, { auth, method: "GET", body: s.body });
  const ok = res.ok && !res.contentType.includes("json");
  const node = ok && res.bytes.length ? decodeWire(res.bytes) : null;
  const obs = new Map<number, FieldObs>();
  if (node) mergeObs(node, obs);
  result[p] = {
    sampleIdx: s.idx,
    status: res.status,
    bytes: res.bytes.length,
    complete: node?.complete,
    schema: renderObs(obs),
    schemaText: node ? renderObsText(obs) : `(error: ${res.error?.code ?? res.text.slice(0, 80)})`,
    wire: node ? renderWire(node).split("\n").slice(0, 200).join("\n") : null,
  };
  console.log(`[${i}/${best.size}] ${p} -> ${res.status} ${res.bytes.length}B`);
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
console.log(`\n写入 ${OUT}`);

console.log("\n===== schema 汇总 =====");
for (const [p, r] of Object.entries(result) as [string, any][]) {
  console.log(`\n## ${p.replace("/user.v1.", "")}  (${r.bytes}B)`);
  console.log(r.schemaText);
}
