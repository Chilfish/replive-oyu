/** 极简 protobuf 编码器，用于构造实验性请求 */

export class ProtoWriter {
  private parts: Uint8Array[] = [];

  private varint(n: number | bigint): Uint8Array {
    let v = typeof n === "bigint" ? n : BigInt(Math.trunc(n));
    const out: number[] = [];
    while (v >= 0x80n) {
      out.push(Number(v & 0x7fn) | 0x80);
      v >>= 7n;
    }
    out.push(Number(v));
    return new Uint8Array(out);
  }

  int(field: number, value: number | bigint | boolean): this {
    const v = typeof value === "boolean" ? (value ? 1 : 0) : value;
    this.parts.push(this.varint(field * 8 + 0), this.varint(v));
    return this;
  }

  bytes(field: number, value: Uint8Array): this {
    this.parts.push(this.varint(field * 8 + 2), this.varint(value.length), value);
    return this;
  }

  string(field: number, value: string): this {
    return this.bytes(field, new TextEncoder().encode(value));
  }

  message(field: number, build: (w: ProtoWriter) => void): this {
    const inner = new ProtoWriter();
    build(inner);
    return this.bytes(field, inner.finish());
  }

  finish(): Uint8Array {
    const total = this.parts.reduce((n, p) => n + p.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const p of this.parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  }
}
