/**
 * 全量导出当前账号的数据。
 * 输出：data/dump/<时间戳>/
 *   raw/<服务>/<序号>-<方法>.bin          原始 protobuf 字节
 *   raw/<服务>/<序号>-<方法>.wire.json   无 schema 的完整字段树
 *   <业务目录>/*.json                      映射后的结构化数据
 *   manifest.json / INDEX.md
 *
 * 用法：bun tools/dump-all.ts [--delay 120]
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { Dumper } from "../src/dump";
import { loadAuth } from "../src/api";
import {
  mapChatMessage,
  mapChatRoom,
  mapOshi,
  mapPrimeRoom,
  mapProfile,
  mapSchedule,
  mapUser,
  mapVideo,
  int,
  rep,
  str,
  sub,
  ts,
} from "../src/api";
import { ProtoWriter } from "../src/protowriter";
import type { ChatMessage, ChatRoom, Oshi, Schedule, User, Video } from "../src/api";

const args = process.argv.slice(2);
const delay = Number(args[args.indexOf("--delay") + 1]) || 150;

const auth = loadAuth();
if (!auth.token) throw new Error("没有 access token，先跑 bun cli.ts token extract");
const d = new Dumper(auth, undefined, delay);
const empty = () => new Uint8Array();

// ---------------------------------------------------------------- 工具

interface Collector {
  users: Map<string, User>;
  oshis: Map<string, Oshi>;
}

const collected: Collector = { users: new Map(), oshis: new Map() };

function addUser(u?: User | null) {
  if (u?.id && !collected.users.has(u.id)) collected.users.set(u.id, u);
}
function addOshi(o?: Oshi | null) {
  if (o?.id && !collected.oshis.has(o.id)) collected.oshis.set(o.id, o);
}

function date(year: number, month: number, day: number) {
  return new ProtoWriter().int(1, year).int(2, month).int(3, day).finish();
}

/** 服务端限制 date range 不超过约 60 天，这里按 60 天切窗 */
const WINDOW_DAYS = 60;
function dateOf(d: Date) {
  return date(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}
function windows(fromYear: number, toYear: number) {
  const out: { from: Date; to: Date }[] = [];
  const end = Date.UTC(toYear + 1, 0, 1) - 86400000;
  for (let start = Date.UTC(fromYear, 0, 1); start <= end; start += WINDOW_DAYS * 86400000) {
    out.push({ from: new Date(start), to: new Date(Math.min(start + (WINDOW_DAYS - 1) * 86400000, end)) });
  }
  return out;
}

function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const it of items) if (!map.has(it.id)) map.set(it.id, it);
  return [...map.values()];
}

function sortByTime(messages: ChatMessage[]) {
  return messages.sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
}

/** 对偶发 ECONNRESET 的接口重试几次 */
async function fetchRetry(
  category: string,
  methodName: string,
  body: Uint8Array,
  description: string,
  attempts = 3,
) {
  let last: Awaited<ReturnType<typeof d.fetch>> | null = null;
  for (let i = 0; i < attempts; i++) {
    last = await d.fetch(category, methodName, body, description + (i ? `（重试 ${i}）` : ""));
    if (last.res.ok) return last;
    await new Promise((r) => setTimeout(r, 500));
  }
  return last!;
}

const YEAR_FROM = 2019;
const YEAR_TO = 2032;

// ---------------------------------------------------------------- 1. 杂项 / 配置

await d.fetch("CommonService", "GetFeatureAvailability", empty(), "功能开关（直播、聊天、支付等可用性）");
await fetchRetry("UserService", "GetMyLanguage", empty(), "我的语言设置");
await d.fetch("UserService", "ListSupportedCountries", empty(), "支持的国家/地区列表");
await d.fetch("UserService", "ListGenres", new ProtoWriter().string(1, "en").string(2, "JP").finish(), "题材/类型列表（en/JP）");
await d.fetch("UserService", "ListUserReportReasons", empty(), "举报理由列表");
await d.fetch("UserService", "GetPrivacyPolicyURL", new ProtoWriter().string(1, "en").string(2, "JP").finish(), "隐私政策/服务条款链接（en/JP）");
await d.fetch("UserService", "GetReplivePremiumStatus", empty(), "Replive 会员状态");
await d.fetch("PaymentService", "GetCoinRate", empty(), "金币汇率");
await d.fetch("PaymentService", "GetCoinBalance", empty(), "金币余额");
await d.fetch("LiveService", "CheckStreamingLive", empty(), "是否有正在进行的直播");

// ---------------------------------------------------------------- 2. 账号

const priv = await d.fetch("UserService", "GetUserPrivate", empty(), "我的私有资料（生日/国家/语言/社交账号/分享链接）");
if (priv.node) {
  const p: any = {};
  const privateProfile = sub(priv.node, 1);
  p.id = str(privateProfile, 1);
  p.username = str(privateProfile, 2);
  p.displayName = str(privateProfile, 3);
  p.avatar = str(privateProfile, 4);
  p.social = sub(privateProfile, 7) ? { handle: str(sub(privateProfile, 7), 1), type: int(sub(privateProfile, 7), 2), url: str(sub(privateProfile, 7), 3) } : undefined;
  const birthday = sub(privateProfile, 8);
  p.birthday = birthday ? { year: int(birthday, 1), month: int(birthday, 2), day: int(birthday, 3) } : undefined;
  p.country = sub(privateProfile, 17) ? { code: str(sub(privateProfile, 17), 1), name: str(sub(privateProfile, 17), 2) } : undefined;
  p.language = sub(privateProfile, 18) ? { code: str(sub(privateProfile, 18), 1), name: str(sub(privateProfile, 18), 2) } : undefined;
  p.headerUrl = str(privateProfile, 44);
  p.links = { lives: str(privateProfile, 46), cardbox: str(privateProfile, 47), users: str(privateProfile, 48) };
  d.save("account/private-profile", p, "我的私有资料（字段已命名）");
  if (p.id) addUser({ id: p.id, username: p.username, displayName: p.displayName, avatar: p.avatar });
}

const meUser = await d.fetch("UserService", "GetUser", new ProtoWriter().string(1, "me").finish(), "我的公开资料（User）");
if (meUser.node) {
  const me = mapUser(sub(meUser.node, 1));
  if (me) {
    addUser(me);
    d.save("account/me", me, "我的公开资料（GetUser me）");
  }
}

const meProfile = await d.fetch("UserService", "GetUserProfile", new ProtoWriter().string(1, "me").finish(), "我的公开资料详情（UserProfile）");
if (meProfile.node) {
  const me = mapProfile(sub(meProfile.node, 1));
  if (me) {
    addUser(me);
    d.save("account/me-profile", me, "我的公开资料详情（GetUserProfile me）");
  }
}

// ---------------------------------------------------------------- 3. 聊天

const roomsRes = await d.fetch("ChatService", "ListChatRooms", new ProtoWriter().int(1, 20).finish(), "已加入的聊天房间");
const rooms: ChatRoom[] = roomsRes.node ? rep(roomsRes.node, 1).map(mapChatRoom).filter((x): x is ChatRoom => !!x) : [];
for (const r of rooms) {
  addUser(r.owner);
  d.save(`chat/rooms/${r.roomId}`, r, `聊天房间 ${r.roomId}`);
  await d.fetch("ChatService", "GetChatRoom", new ProtoWriter().string(1, r.ownerUserId).string(2, r.roomId).finish(), `房间详情与成员 ${r.roomId}`);
}
d.save("chat/rooms", rooms, "已加入的聊天房间列表");

const primeRes = await d.fetch("ChatService", "ListPrimeChatRooms", new ProtoWriter().int(1, 20).finish(), "已加入的付费聊天房间");
const primeRooms = primeRes.node ? rep(primeRes.node, 1).map(mapPrimeRoom).filter((x) => !!x) : [];
for (const pr of primeRooms) {
  addUser(pr.oshiUser);
  addUser(pr.memberUser);
}
d.save("chat/prime-rooms", primeRooms, "已加入的付费聊天房间（{oshiId, memberUserId, oshiUser, memberUser, planType}）");

// 全量消息（方向 1 = 从新到旧，游标翻页）
const allMessages: ChatMessage[] = [];
let cursor = "";
for (let page = 1; page <= 200; page++) {
  const w = new ProtoWriter().int(1, 1000).int(5, 1);
  if (cursor) w.string(2, cursor);
  const r = await d.fetch("ChatService", "ListChatMessagesOfJoinedChatRooms", w.finish(), `聊天消息第 ${page} 页（游标 ${cursor || "起点"}）`);
  if (!r.node) break;
  const pageMessages = rep(r.node, 1).map(mapChatMessage);
  allMessages.push(...pageMessages);
  for (const m of pageMessages) addUser(m.sender);
  const next = str(r.node, 3) ?? "";
  if (!pageMessages.length || !next || next === cursor) break;
  cursor = next;
}
d.save("chat/messages", sortByTime(uniqueById(allMessages)), `全部聊天消息（${allMessages.length} 条，按时间升序）`);

// 付费消息
const primeMessages: ChatMessage[] = [];
cursor = "";
for (let page = 1; page <= 200; page++) {
  const w = new ProtoWriter().int(1, 1000).int(4, 1);
  if (cursor) w.string(2, cursor);
  const r = await d.fetch("ChatService", "ListPrimeChatMessagesOfJoinedChatRooms", w.finish(), `付费聊天消息第 ${page} 页`);
  if (!r.node) break;
  const pageMessages = rep(r.node, 1).map(mapChatMessage);
  primeMessages.push(...pageMessages);
  for (const m of pageMessages) addUser(m.sender);
  const next = str(r.node, 3) ?? "";
  if (!pageMessages.length || !next || next === cursor) break;
  cursor = next;
}
d.save("chat/prime-messages", sortByTime(uniqueById(primeMessages)), `全部付费聊天消息（${primeMessages.length} 条）`);

// ---------------------------------------------------------------- 4. 艺人（oshi）

const myOshisRes = await fetchRetry("UserService", "ListMyOshis", new ProtoWriter().int(1, 100).finish(), "我订阅的艺人");
const myOshis = myOshisRes.node ? rep(myOshisRes.node, 1).map(mapOshi).filter((x): x is Oshi => !!x) : [];
myOshis.forEach(addOshi);
d.save("oshis/my-oshis", myOshis, "我订阅的艺人列表");

const followingsRes = await d.fetch("UserService", "ListFollowings", new ProtoWriter().string(1, "me").int(3, 100).int(5, 2).finish(), "我关注的艺人");
const followings = followingsRes.node ? rep(sub(followingsRes.node, 1), 3).map(mapOshi).filter((x): x is Oshi => !!x) : [];
followings.forEach(addOshi);
d.save("oshis/followings", followings, "我关注的艺人列表");

const recommendedRes = await d.fetch("UserService", "ListRecommendedOshis", new ProtoWriter().int(2, 20).finish(), "推荐艺人");
const recommended: Oshi[] = [];
if (recommendedRes.node) {
  for (const o of rep(recommendedRes.node, 1).map(mapOshi).filter((x): x is Oshi => !!x)) {
    recommended.push(o);
    addOshi(o);
  }
}
d.save("oshis/recommended", recommended, "推荐艺人列表（首页）");

// 深挖范围：我订阅的 + 我关注的 + 聊天房间所属艺人（推荐列表只存列表本身）
const deepOshiIds = new Set<string>();
myOshis.forEach((o) => deepOshiIds.add(o.id));
followings.forEach((o) => deepOshiIds.add(o.id));
for (const r of rooms) {
  const oshiId = r.owner?.oshiId;
  if (oshiId) {
    deepOshiIds.add(oshiId);
    if (!collected.oshis.has(oshiId)) {
      collected.oshis.set(oshiId, { id: oshiId, name: r.owner?.displayName, user: r.owner });
    }
  }
}

/** 拉一个艺人的全部视频（翻页） */
async function fetchOshiVideos(oshiId: string, name: string): Promise<Video[]> {
  const out: Video[] = [];
  let token = "";
  for (let page = 1; page <= 100; page++) {
    const w = new ProtoWriter().string(1, oshiId).int(2, 100);
    if (token) w.string(3, token);
    const r = await d.fetch("LiveService", "ListOshiVideos", w.finish(), `艺人视频 ${name} 第 ${page} 页`);
    if (!r.node) break;
    const list = rep(r.node, 1).map(mapVideo);
    out.push(...list);
    const next = str(r.node, 4) ?? "";
    if (!list.length || !next || next === token) break;
    token = next;
  }
  return uniqueById(out);
}

for (const oshiId of deepOshiIds) {
  const oshi = collected.oshis.get(oshiId)!;
  const name = oshi.name ?? oshiId;
  const dir = `oshis/${oshiId}`;
  d.save(`${dir}/summary`, oshi, `艺人 ${name} 概要（来自列表接口）`);
  addUser(oshi.user);

  const profile = await d.fetch("UserService", "GetOshiProfile", new ProtoWriter().string(1, oshiId).finish(), `艺人详情 ${name}`);
  if (profile.node) d.save(`${dir}/profile`, mapOshi(sub(profile.node, 1)), `艺人 ${name} 详情`);

  const videos = await fetchOshiVideos(oshiId, name);
  d.save(`${dir}/videos`, videos, `艺人 ${name} 的视频（${videos.length} 条）`);

  const cal = await d.fetch("CalendarService", "GetOshiCalendar", new ProtoWriter().string(1, oshiId).finish(), `艺人日历概要 ${name}`);
  if (cal.node) {
    d.save(
      `${dir}/calendar`,
      { oshiId, calendarUrl: str(cal.node, 10), createdAt: ts(cal.node, 100), updatedAt: ts(cal.node, 101) },
      `艺人 ${name} 日历概要`,
    );
  }

  // 日程：服务端按 ≤60 天窗口返回，按窗全量拉
  const schedules: Schedule[] = [];
  for (const win of windows(YEAR_FROM, YEAR_TO)) {
    const r = await d.fetch(
      "CalendarService",
      "ListSchedules",
      new ProtoWriter().string(1, oshiId).bytes(2, dateOf(win.from)).bytes(3, dateOf(win.to)).int(4, 2000).int(7, 1).finish(),
      `艺人 ${name} 日程 ${win.from.toISOString().slice(0, 10)}~${win.to.toISOString().slice(0, 10)}`,
    );
    if (r.node) schedules.push(...rep(r.node, 1).map(mapSchedule));
  }
  d.save(`${dir}/schedules`, uniqueById(schedules), `艺人 ${name} 的日程（${schedules.length} 条，${YEAR_FROM}-${YEAR_TO}，60 天/窗）`);
}

// ---------------------------------------------------------------- 5. 用户

for (const o of collected.oshis.values()) addUser(o.user);
for (const r of rooms) addUser(r.owner);

// 深挖用户：我、房间 owner、深挖艺人的账号；推荐艺人只有列表数据
const deepUserIds = new Set<string>();
if (meUser.node) {
  const id = str(sub(meUser.node, 1), 1);
  if (id) deepUserIds.add(id);
}
for (const r of rooms) if (r.ownerUserId) deepUserIds.add(r.ownerUserId);
for (const oshiId of deepOshiIds) {
  const uid = collected.oshis.get(oshiId)?.user?.id;
  if (uid) deepUserIds.add(uid);
}
for (const m of allMessages) if (m.senderId) deepUserIds.add(m.senderId);

const userIndex: any[] = [];
for (const userId of deepUserIds) {
  const dir = `users/${userId}`;
  const base = collected.users.get(userId) ?? { id: userId };
  userIndex.push(base);
  const label = base.displayName ?? userId;

  const u = await d.fetch("UserService", "GetUser", new ProtoWriter().string(1, userId).finish(), `用户公开资料 ${label}`);
  if (u.node) d.save(`${dir}/user`, mapUser(sub(u.node, 1)), `用户 ${label} 公开资料`);

  const p = await d.fetch("UserService", "GetUserProfile", new ProtoWriter().string(1, userId).finish(), `用户详情 ${label}`);
  if (p.node) d.save(`${dir}/profile`, mapProfile(sub(p.node, 1)), `用户 ${label} 详情`);

  const videos: Video[] = [];
  let token = "";
  for (let page = 1; page <= 100; page++) {
    const w = new ProtoWriter().string(1, userId).int(2, 100);
    if (token) w.string(3, token);
    const r = await d.fetch("LiveService", "ListUserVideosV2", w.finish(), `用户 ${label} 视频第 ${page} 页`);
    if (!r.node) break;
    const list = rep(r.node, 1).map(mapVideo);
    videos.push(...list);
    const next = str(r.node, 4) ?? "";
    if (!list.length || !next || next === token) break;
    token = next;
  }
  d.save(`${dir}/videos`, uniqueById(videos), `用户 ${label} 的视频（${videos.length} 条）`);

  await d.fetch("LiveService", "ListRepliedVideos", new ProtoWriter().string(1, userId).int(2, 100).finish(), `用户 ${label} 回复过的视频`);
  const cardbox = await d.fetch("LiveService", "GetCardBoxInfo", new ProtoWriter().string(1, userId).finish(), `用户 ${label} 卡片盒信息`);
  if (cardbox.node) {
    const cfg = sub(cardbox.node, 7);
    d.save(`${dir}/cardbox`, { userId, minCoin: int(cfg, 6), maxCoin: int(cfg, 7) }, `用户 ${label} 卡片盒配置`);
  }
  await d.fetch("LiveService", "GetCardAcceptanceSetting", new ProtoWriter().string(1, userId).finish(), `用户 ${label} 卡片接收设置`);

  // 粉丝列表（请求 field 4 = page token，响应 field 2 = 下一页 token）
  const fans: User[] = [];
  let fanToken = "";
  for (let page = 1; page <= 200; page++) {
    const w = new ProtoWriter().string(1, userId).int(3, 100);
    if (fanToken) w.string(4, fanToken);
    const r = await d.fetch("UserService", "ListFollowedUsers", w.finish(), `用户 ${label} 粉丝第 ${page} 页`);
    if (!r.node) break;
    const list = rep(r.node, 1).map(mapUser).filter((x): x is User => !!x);
    const before = fans.length;
    fans.push(...list);
    const next = str(r.node, 2) ?? "";
    if (!list.length || !next || next === fanToken) break;
    if (page > 1 && fans.length - before === 0) break;
    fanToken = next;
  }
  d.save(`${dir}/followed-users`, uniqueById(fans), `用户 ${label} 的粉丝（${fans.length} 人，接口可见范围）`);

  // 该用户关注的艺人
  const fo = await d.fetch("UserService", "ListFollowings", new ProtoWriter().string(1, userId).int(3, 100).int(5, 2).finish(), `用户 ${label} 关注的艺人`);
  if (fo.node) d.save(`${dir}/followings`, rep(sub(fo.node, 1), 3).map(mapOshi).filter((x): x is Oshi => !!x), `用户 ${label} 关注的艺人`);
}
d.save("users/index", userIndex, "深挖过的用户（我、房间 owner、艺人账号、发言者）");

// ---------------------------------------------------------------- 6. 我的日历 / 私信

await d.fetch("CalendarService", "GetMyCalendar", empty(), "我的日历");
await d.fetch("CalendarService", "HasCalendarScheduleChangeUpdates", empty(), "日历是否有更新");
const joined: Schedule[] = [];
for (const win of windows(2024, 2027)) {
  const r = await d.fetch(
    "CalendarService",
    "ListJoinedSchedules",
    new ProtoWriter().int(1, 2000).bytes(3, dateOf(win.from)).bytes(4, dateOf(win.to)).finish(),
    `我参加的日程 ${win.from.toISOString().slice(0, 10)}~${win.to.toISOString().slice(0, 10)}`,
  );
  if (r.node) joined.push(...rep(r.node, 1).map(mapSchedule));
}
d.save("calendar/joined-schedules", uniqueById(joined), `我参加的日程（${joined.length} 条）`);

await d.fetch("MessengerService", "ListUserInformations", new ProtoWriter().int(1, 100).int(2, 20).int(4, 1).finish(), "私信会话列表");

// ---------------------------------------------------------------- 收尾

d.finalize([
  "原始响应在 `raw/`，文件名带全局序号，序号与 `manifest.json`、本文件表格一一对应。",
  "`.wire.json` 是无 schema 的完整字段树：同字段号出现多次会合并成数组，bytes 以 base64 保存。",
  "业务目录下的 `.json` 是映射后的结构化数据，字段名来自 `docs/proto/replive.proto` 的推断命名。",
  "`chat/messages.json` 已按时间升序、按消息 ID 去重。",
  "`users/` 是按 `<userId>/` 分目录；同一个人可能同时出现在 `oshis/<oshiId>/`（艺人视角）。",
  "失败请求会在 `.error.json` 里保留服务端原始错误，常见于 `ListMyOshis`、`GetMyLanguage` 的 ECONNRESET。",
]);
