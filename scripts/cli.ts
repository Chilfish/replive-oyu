#!/usr/bin/env bun
/**
 * Replive API 命令行工具
 *
 * 用法: bun cli.ts <command> [options]
 *   token decode <jwt|--file>      解码 JWT
 *   token extract [--captures dir] 从抓包提取最新 Bearer → data/token.json
 *   token signup [--country JP] [--lang en]
 *   token login --id-token <jwt> [--provider 5]
 *   rooms [--limit 100]
 *   messages [--limit 1000] [--all] [--direction 1] [--room <id>] [--out file]
 *   room <roomId> --user <userId>
 *   user <id|me> [--profile] [--private] [--raw]
 *   search <query> [--limit 20]
 *   followings [--user me] [--limit 50]
 *   followed [--limit 100]
 *   oshis
 *   recommended [--limit 20]
 *   videos <userId> [--limit 100] [--all] [--out file]
 *   schedules --oshi <id> --from YYYY-MM-DD --to YYYY-MM-DD [--out file]
 *   users --from-messages <file> [--out file] [--profile]
 *   call <path> [--hex <reqHex>] [--get]
 *   dump <path> [--hex <reqHex>] [--get]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { api, loadAuth, saveAuth, rpc } from "./src/api";
import { call } from "./src/connect";
import { ProtoWriter } from "./src/protowriter";
import { renderWire } from "./src/wire";
import { loadCaptures, parseStartLine } from "./src/capture";
import { decodeJwt, refreshAccessToken } from "./src/auth";

// ---------------------------------------------------------------- 参数解析

interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out.flags[key] = true;
      else {
        out.flags[key] = next;
        i++;
      }
    } else out._.push(a);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
const sub2 = args._[1];

function flag(name: string): string | undefined {
  const v = args.flags[name];
  return typeof v === "string" ? v : undefined;
}
function bool(name: string): boolean {
  return args.flags[name] === true || args.flags[name] === "true";
}
function print(x: unknown) {
  console.log(JSON.stringify(x, null, 2));
}
function writeOut(data: unknown, name = "out") {
  const file = flag("out");
  const text = JSON.stringify(data, null, 2);
  if (!file) {
    console.log(text);
    return;
  }
  const target = path.resolve(file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
  console.error(`[${name}] 写入 ${target} (${Array.isArray(data) ? data.length : "?"} 条)`);
}
/** 从 UserAuthBySNS 的响应里取 field 5 = refresh token */
function findRefreshToken(dir: string): string | undefined {
  for (const c of loadCaptures(dir).reverse()) {
    if (!parseStartLine(c.req).target?.includes("UserAuthBySNS")) continue;
    const body = Buffer.from(c.res.body).toString("utf8");
    const jwtStart = body.indexOf("eyJ");
    if (jwtStart < 0) continue;
    const star = body.indexOf("*", jwtStart + 100);
    if (star < 0) continue;
    const rest = body.slice(star + 1);
    const len = rest.charCodeAt(0);
    if (!(len > 20 && len < 4096)) continue;
    const token = rest.slice(1, 1 + len);
    if (token && /^[0-9a-f-]{36}\.[A-Z0-9]{10,40}\./.test(token)) return token;
  }
  return undefined;
}

function parseDate(s: string) {
  const [year, month, day] = s.split("-").map(Number);
  if (!year || !month || !day) throw new Error(`日期格式应为 YYYY-MM-DD: ${s}`);
  return { year, month, day };
}

// ---------------------------------------------------------------- 命令

async function main() {
  switch (cmd) {
    case "token": {
      if (sub2 === "decode") {
        if (flag("file")) {
          const j = JSON.parse(fs.readFileSync(path.resolve(flag("file")!), "utf8"));
          return print({
            access: j.token ? decodeJwt(j.token) : null,
            refreshToken: j.refreshToken ?? null,
          });
        }
        let token = args._[2];
        if (!token) token = loadAuth().token;
        if (!token) throw new Error("没有 token");
        return print(decodeJwt(token));
      }
      if (sub2 === "extract") {
        const dir = flag("captures") ?? "C:/Users/Chilfish/Desktop/tmp/replive.com";
        let bearer = "";
        let guest = "";
        let userAgent = "";
        let latest = 0;
        for (const c of loadCaptures(dir)) {
          const h = c.req.headers;
          const auth = h.authorization;
          if (auth?.startsWith("Bearer ")) {
            const t = auth.slice(7);
            const p = decodeJwt(t).payload;
            if ((p.iat ?? 0) >= latest) {
              latest = p.iat ?? 0;
              bearer = t;
            }
          }
          if (h["x-replive-guest-token"]) guest = h["x-replive-guest-token"];
          if (h["user-agent"]) userAgent = h["user-agent"];
        }
        if (!bearer) throw new Error(`在 ${dir} 里没找到 authorization 头`);
        const refreshToken = findRefreshToken(dir);
        saveAuth({ token: bearer, refreshToken, guestToken: guest, userAgent });
        return print({ ...decodeJwt(bearer), refreshToken: refreshToken ? "(已保存)" : "(抓包里没有 UserAuthBySNS 响应)" });
      }
      if (sub2 === "refresh") {
        const auth = loadAuth();
        const fresh = await refreshAccessToken(auth);
        const updated = { ...auth, token: fresh.token };
        saveAuth(updated);
        return print({ ...decodeJwt(fresh.token), refreshed: true });
      }
      if (sub2 === "signup") {
        const w = new ProtoWriter().string(1, flag("country") ?? "JP").string(2, flag("lang") ?? "en");
        const res = await call("/user.v1.UserService/SignupAsGuest", { auth: { token: "" }, body: w.finish(), method: "POST" });
        if (!res.ok) throw new Error(res.text);
        const { decodeWire } = await import("./src/wire");
        const node = decodeWire(res.bytes);
        const get = (n: number) => node.fields.find((f) => f.field === n)?.value as string | undefined;
        const guestFile = path.join(__dirname, "data/guest.json");
        fs.mkdirSync(path.dirname(guestFile), { recursive: true });
        fs.writeFileSync(guestFile, JSON.stringify({ userId: get(1), guestToken: get(2) }, null, 2));
        return print({ userId: get(1), guestToken: get(2), savedTo: guestFile, note: "guest token 不能当 Bearer 用，只能用于游客接口" });
      }
      if (sub2 === "login") {
        const idToken = flag("id-token");
        if (!idToken) throw new Error("需要 --id-token <Google id_token>");
        const w = new ProtoWriter().int(1, Number(flag("provider") ?? 5)).string(5, idToken);
        const res = await call("/user.v1.UserService/UserAuthBySNS", { auth: { token: "" }, body: w.finish(), method: "POST" });
        if (!res.ok) throw new Error(`${res.status} ${res.text}`);
        const { decodeWire } = await import("./src/wire");
        const node = decodeWire(res.bytes);
        const accessToken = node.fields.find((f) => f.field === 4 && typeof f.value === "string")?.value as string;
        const refreshToken = node.fields.find((f) => f.field === 5 && typeof f.value === "string")?.value as string;
        if (!accessToken) throw new Error("响应里没找到 access token");
        const prev = (() => {
          try {
            return loadAuth();
          } catch {
            return { token: "" };
          }
        })();
        saveAuth({ token: accessToken, refreshToken, guestToken: prev.guestToken, userAgent: prev.userAgent });
        return print({ ...decodeJwt(accessToken), refreshToken });
      }
      throw new Error(`未知 token 子命令: ${sub2}`);
    }

    case "rooms": {
      const auth = loadAuth();
      return print(await api.listChatRooms(auth, Number(flag("limit") ?? 100)));
    }

    case "messages": {
      const auth = loadAuth();
      const limit = Number(flag("limit") ?? 1000);
      const direction = Number(flag("direction") ?? 1) as 0 | 1;
      if (bool("all")) {
        const all = await api.listAllChatMessages(auth, {
          pageSize: limit,
          direction,
          onPage: (page, total) => console.error(`[messages] 累计 ${total} 条 (+${page.length})`),
        });
        const filtered = flag("room") ? all.filter((m) => m.roomId === flag("room")) : all;
        return writeOut(filtered, "messages");
      }
      const r = await api.listChatMessages(auth, { limit, cursor: flag("cursor"), direction });
      const messages = flag("room") ? r.messages.filter((m) => m.roomId === flag("room")) : r.messages;
      return writeOut({ ...r, messages }, "messages");
    }

    case "room": {
      const auth = loadAuth();
      return print(await api.getChatRoom(auth, flag("user") ?? "me", args._[1]));
    }

    case "user": {
      const auth = loadAuth();
      const id = args._[1] ?? "me";
      if (bool("private")) return print(await api.getUserPrivate(auth));
      if (bool("profile")) return print(await api.getUserProfile(auth, id));
      const user = await api.getUser(auth, id);
      if (!user && bool("raw")) {
        const { node } = await rpc("/user.v1.UserService/GetUser", new ProtoWriter().string(1, id).finish(), auth);
        return print(node ? renderWire(node) : null);
      }
      return print(user);
    }

    case "search": {
      const auth = loadAuth();
      return print(await api.searchUsers(auth, args._[1], Number(flag("limit") ?? 20)));
    }

    case "followings": {
      const auth = loadAuth();
      return print(await api.listFollowings(auth, flag("user") ?? "me", Number(flag("limit") ?? 50)));
    }

    case "followed": {
      const auth = loadAuth();
      const r = await api.listFollowedUsers(auth, flag("user") ?? "me", Number(flag("limit") ?? 100));
      return writeOut(r.users, "followed");
    }

    case "oshis": {
      const auth = loadAuth();
      return print(await api.listMyOshis(auth));
    }

    case "recommended": {
      const auth = loadAuth();
      return print(await api.listRecommendedOshis(auth, Number(flag("limit") ?? 20)));
    }

    case "videos": {
      const auth = loadAuth();
      const videos = await api.listUserVideos(auth, args._[1], {
        limit: Number(flag("limit") ?? 100),
        all: bool("all"),
        onPage: (v, total) => console.error(`[videos] 累计 ${total} 条 (+${v.length})`),
      });
      return writeOut(videos, "videos");
    }

    case "schedules": {
      const auth = loadAuth();
      const oshi = flag("oshi");
      if (!oshi) throw new Error("需要 --oshi <oshiId>");
      const today = new Date();
      const from = flag("from") ? parseDate(flag("from")!) : { year: today.getUTCFullYear(), month: 1, day: 1 };
      const to = flag("to") ? parseDate(flag("to")!) : { year: today.getUTCFullYear(), month: 12, day: 31 };
      return writeOut(await api.listSchedules(auth, { oshiId: oshi, from, to, limit: Number(flag("limit") ?? 2000) }), "schedules");
    }

    case "users": {
      const file = flag("from-messages");
      if (!file) throw new Error("需要 --from-messages <messages.json>");
      const messages = JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) as any[];
      const list = Array.isArray(messages) ? messages : messages.messages;
      const map = new Map<string, any>();
      for (const m of list) {
        const u = m.sender;
        if (u?.id && !map.has(u.id)) map.set(u.id, u);
        if (m.senderId && !map.has(m.senderId)) map.set(m.senderId, { id: m.senderId });
      }
      let users = [...map.values()];
      if (bool("profile")) {
        const auth = loadAuth();
        const detailed = [];
        for (const u of users) {
          try {
            detailed.push({ ...u, ...(await api.getUserProfile(auth, u.id)) });
          } catch (e) {
            detailed.push(u);
            console.error(`[users] ${u.id} 失败: ${(e as Error).message}`);
          }
        }
        users = detailed;
      }
      return writeOut(users, "users");
    }

    case "rate": {
      return print(await api.getCoinRate(loadAuth()));
    }

    case "call": {
      const p = args._[1];
      if (!p) throw new Error("需要接口路径，例如 /user.v1.UserService/GetUserPrivate");
      const hex = flag("hex") ?? "";
      const body = hex ? new Uint8Array(Buffer.from(hex.replace(/\s+/g, ""), "hex")) : new Uint8Array();
      const res = await call(p, { auth: loadAuth(), body, method: bool("get") ? "GET" : "POST" });
      console.log(`status=${res.status} ${res.contentType} bytes=${res.bytes.length}`);
      if (res.error) return print(res.error);
      if (!res.bytes.length) return;
      const { node } = await rpc(p, body, loadAuth(), bool("get") ? "GET" : "POST");
      return console.log(node ? renderWire(node) : res.text);
    }

    case "dump": {
      const p = args._[1];
      if (!p) throw new Error("需要接口路径");
      const hex = flag("hex") ?? "";
      const body = hex ? new Uint8Array(Buffer.from(hex.replace(/\s+/g, ""), "hex")) : new Uint8Array();
      const { node } = await rpc(p, body, loadAuth(), bool("get") ? "GET" : "POST");
      return console.log(node ? renderWire(node) : "(empty)");
    }

    default:
      console.log(
        [
          "用法: bun cli.ts <command> [options]",
          "  token decode|extract|refresh|signup|login",
          "  rooms | messages | room | user | search | followings | followed",
          "  oshis | recommended | videos | schedules | users | rate",
          "  call <path> [--hex] [--get] | dump <path> [--hex] [--get]",
        ].join("\n"),
      );
  }
}

main().catch((e) => {
  console.error("ERROR:", (e as Error).message);
  process.exit(1);
});
