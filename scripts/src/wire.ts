/**
 * 通用 protobuf wire-format 解析器：无需 .proto 定义即可把二进制拆成字段树。
 * 用于逆向分析抓包里的请求 / 响应体。
 */

export type WireValue = string | number | bigint | Uint8Array | WireNode;

export interface WireField {
  field: number;
  wire: 0 | 1 | 2 | 5;
  value: WireValue;
  /** length-delimited 字段的原始长度 */
  len?: number;
  /** 原始字节，方便二次检查 */
  raw?: Uint8Array;
}

export interface WireNode {
  fields: WireField[];
  /** 解析是否完整消费了输入 */
  complete: boolean;
  error?: string;
}

const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  try {
    const s = textDecoder.decode(bytes);
    // 控制字符（除常见空白）过多就判定为二进制
    let printable = 0;
    for (const ch of s) {
      const c = ch.codePointAt(0)!;
      if (c === 9 || c === 10 || c === 13 || (c >= 32 && c !== 0x7f)) printable++;
    }
    return printable / [...s].length > 0.9;
  } catch {
    return false;
  }
}

interface Cursor {
  buf: Uint8Array;
  pos: number;
}

function readVarint(c: Cursor): bigint | null {
  let result = 0n;
  let shift = 0n;
  while (c.pos < c.buf.length) {
    const b = c.buf[c.pos++];
    result |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return result;
    shift += 7n;
    if (shift > 63n) return null;
  }
  return null;
}

function readFixed(c: Cursor, size: number): Uint8Array | null {
  if (c.pos + size > c.buf.length) return null;
  const out = c.buf.slice(c.pos, c.pos + size);
  c.pos += size;
  return out;
}

/**
 * 尝试把 bytes 解析成 protobuf message。strict=true 时要求完全消费且字段号合法，
 * 用于判断 length-delimited 字段到底是嵌套消息还是字符串。
 */
function tryParseMessage(bytes: Uint8Array, depth: number): WireNode | null {
  if (bytes.length === 0) return { fields: [], complete: true };
  const c: Cursor = { buf: bytes, pos: 0 };
  const fields: WireField[] = [];
  while (c.pos < bytes.length) {
    const start = c.pos;
    const tag = readVarint(c);
    if (tag == null) return null;
    const field = Number(tag >> 3n);
    const wire = Number(tag & 7n);
    if (field < 1 || field > 536870911) return null;
    if (wire === 0) {
      const v = readVarint(c);
      if (v == null) return null;
      fields.push({ field, wire: 0, value: v });
    } else if (wire === 1) {
      const b = readFixed(c, 8);
      if (!b) return null;
      fields.push({ field, wire: 1, value: b });
    } else if (wire === 2) {
      const lenVar = readVarint(c);
      if (lenVar == null) return null;
      const len = Number(lenVar);
      if (len < 0 || c.pos + len > bytes.length) return null;
      const raw = bytes.slice(c.pos, c.pos + len);
      c.pos += len;
      let parsed = depth < 12 ? tryParseMessage(raw, depth + 1) : null;
      // 嵌套消息至少要有一个字段，否则当作空 bytes/字符串
      if (parsed && parsed.complete && parsed.fields.length === 0) parsed = null;
      const value: WireValue = parsed
        ? parsed
        : looksLikeText(raw)
          ? new TextDecoder().decode(raw)
          : raw;
      fields.push({ field, wire: 2, value, len, raw });
    } else if (wire === 5) {
      const b = readFixed(c, 4);
      if (!b) return null;
      fields.push({ field, wire: 5, value: b });
    } else {
      return null;
    }
    if (c.pos === start) return null;
  }
  return { fields, complete: true };
}

/** 宽松解析：即使中途出错也返回已解析字段，附 error 标记 */
export function decodeWire(bytes: Uint8Array): WireNode {
  const strict = tryParseMessage(bytes, 0);
  if (strict) return strict;

  const c: Cursor = { buf: bytes, pos: 0 };
  const fields: WireField[] = [];
  const err = () => ({
    fields,
    complete: false,
    error: `stopped at byte ${c.pos}/${bytes.length}`,
  });
  while (c.pos < bytes.length) {
    const start = c.pos;
    const tag = readVarint(c);
    if (tag == null) return err();
    const field = Number(tag >> 3n);
    const wire = Number(tag & 7n);
    if (field < 1) return err();
    if (wire === 0) {
      const v = readVarint(c);
      if (v == null) return err();
      fields.push({ field, wire: 0, value: v });
    } else if (wire === 1) {
      const b = readFixed(c, 8);
      if (!b) return err();
      fields.push({ field, wire: 1, value: b });
    } else if (wire === 2) {
      const lenVar = readVarint(c);
      if (lenVar == null) return err();
      const len = Number(lenVar);
      if (c.pos + len > bytes.length) {
        const raw = bytes.slice(c.pos);
        fields.push({ field, wire: 2, value: looksLikeText(raw) ? new TextDecoder().decode(raw) : raw, len });
        return err();
      }
      const raw = bytes.slice(c.pos, c.pos + len);
      c.pos += len;
      const parsed = tryParseMessage(raw, 1);
      fields.push({
        field,
        wire: 2,
        value: parsed && parsed.fields.length > 0 ? parsed : looksLikeText(raw) ? new TextDecoder().decode(raw) : raw,
        len,
        raw,
      });
    } else if (wire === 5) {
      const b = readFixed(c, 4);
      if (!b) return err();
      fields.push({ field, wire: 5, value: b });
    } else {
      return err();
    }
    if (c.pos === start) return err();
  }
  return { fields, complete: true };
}

/** 把字段树渲染成可读的缩进文本 */
export function renderWire(node: WireNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  const lines: string[] = [];
  for (const f of node.fields) {
    if (typeof f.value === "object" && f.value !== null && "fields" in f.value) {
      lines.push(`${pad}#${f.field} (message, ${f.len}B)`);
      lines.push(renderWire(f.value as WireNode, indent + 1));
    } else if (f.value instanceof Uint8Array) {
      const hex = Buffer.from(f.value.subarray(0, 32)).toString("hex");
      lines.push(`${pad}#${f.field} bytes[${f.value.length}] ${hex}${f.value.length > 32 ? "…" : ""}`);
    } else {
      const s = String(f.value);
      const shown = s.length > 120 ? `${s.slice(0, 120)}…` : s;
      const q = typeof f.value === "string" ? JSON.stringify(shown) : shown;
      lines.push(`${pad}#${f.field} (${f.wire === 0 ? "varint" : "fixed"}) = ${q}`);
    }
  }
  if (!node.complete) lines.push(`${pad}!! incomplete: ${node.error}`);
  return lines.join("\n");
}

/** 把字段树为「字段号 → 类型」的 schema 签名，用来比较不同样本的结构 */
export function schemaSignature(node: WireNode): string {
  const parts: string[] = [];
  for (const f of node.fields) {
    if (typeof f.value === "object" && f.value !== null && "fields" in f.value) {
      parts.push(`${f.field}:msg{${schemaSignature(f.value as WireNode)}}`);
    } else if (f.value instanceof Uint8Array) {
      parts.push(`${f.field}:bytes`);
    } else if (typeof f.value === "string") {
      parts.push(`${f.field}:string`);
    } else {
      parts.push(`${f.field}:int`);
    }
  }
  return parts.join(",");
}

/**
 * 把字段树转成普通 JS 对象：同一字段号出现多次合并为数组，嵌套消息递归，
 * bytes 转 base64。属于「无 schema 的完整结构化」表示，配合 .bin 保留原始字节。
 */
export function wireToJson(node: WireNode): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of node.fields) {
    const v = fieldToJson(f.value);
    const key = `${f.field}`;
    if (key in out) {
      if (!Array.isArray(out[key])) out[key] = [out[key]];
      (out[key] as unknown[]).push(v);
    } else {
      out[key] = v;
    }
  }
  return out;
}

function fieldToJson(value: WireValue): unknown {
  if (typeof value === "object" && value !== null && "fields" in value) {
    return wireToJson(value as WireNode);
  }
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (typeof value === "bigint") {
    return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value.toString();
  }
  return value;
}
