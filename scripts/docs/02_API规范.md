# Replive API 规范

> 基于 `api.replive.com` 实测（App v4.8.2，2026-11）。字段编号以实测为准，名字是推断。
> 机器可读定义：[`proto/replive.proto`](./proto/replive.proto)。协议与鉴权速记见 [`01_抓包归类.md`](./01_抓包归类.md)。

## 1. 传输层约定

```
Base URL: https://api.replive.com
协议:     Connect (buf/connect-go)，protobuf 编码
```

### 1.1 请求形态

幂等查询用 GET，其余用 POST。

```http
GET /user.v1.ChatService/ListChatRooms?encoding=proto&base64=1&message=CBQ%3D HTTP/2
authorization: Bearer <access_token>
x-replive-guest-token: <guest_token>
user-agent: v4.8.2 sdk_gphone64_x86_64 Android 16
accept: application/json
```

```http
POST /user.v1.ChatService/ListChatMessages HTTP/2
authorization: Bearer <access_token>
content-type: application/proto
accept: application/json

<protobuf bytes>
```

- `message` 参数 = 请求消息的 **标准 base64** 再 URL encode（`CBQ=` → `CBQ%3D`，即 `08 14` → `{1:20}`）。
- GET 空请求时 `message=` 为空。
- 实测所有只读接口都可以用 GET；POST 也接受同样的方法（GET 形态只是 Connect 的 idempotent 变体）。

### 1.2 响应

- `content-type: application/proto`，body 为 protobuf 原始字节；可能 `content-encoding: gzip`（客户端自动解压）。
- 错误响应 `content-type: application/json`：

```json
{"code":"unauthenticated","message":"Unauthorized (requestID=`2bbcc074-...`)"}
```

| code | HTTP | 含义 |
| --- | --- | --- |
| `unauthenticated` | 401 | Bearer 缺失/过期 |
| `permission_denied` | 403 | 方法存在但无权限（如未加入房间） |
| `not_found` | 404 | 资源不存在 |
| `invalid_argument` | 400 | 参数不合法（必填字段缺失、类型错误） |
| `unknown` | 500 | 服务端异常 |

- **方法不存在**：HTTP 404 + `text/plain` 的 `Not Found`（19 字节），不是 JSON。用它探测方法是否存在。
- 空成功响应 = 0 字节 body（不是空 protobuf 消息）。

### 1.3 公共编码约定

| 类型 | 说明 |
| --- | --- |
| `Timestamp` | `{1: int64 秒, 2: int32 纳秒}`，UTC。JSON 输出建议 `new Date(sec*1000 + nano/1e6).toISOString()` |
| `Date` | `{1: year, 2: month, 3: day}`，用于日历区间 |
| `PageToken` | Go gob 编码的二进制串，base64 后形如 `N38DAQEbTGlzdFJlY29tbWVuZE9zaGlz...`。**原样回传**，不要解码重组 |
| 游标 | chat 消息用「消息 ID」做游标，响应 `3` 即下一页请求的 `2` |
| 枚举 | 未知值时按原始 int 保留 |

## 2. 鉴权

```http
authorization: Bearer <access_token>
```

- HS256 JWT，`kid=20240316`，有效期 1h，`rl_uid` = 用户 ID，`rl_sid` = 会话 ID。
- 游客 token（`x-replive-guest-token`）有效期到 9999 年，但**不能**当 Bearer 用。
- 获取：
  - 游客：`UserService/SignupAsGuest` → `{1: userId, 2: guestToken}`
  - 登录：`UserService/UserAuthBySNS {1: 5(google), 5: google_id_token}` → `{3: user, 4: accessToken, 5: refreshToken}`
- 刷新：`UserService/RefreshAccessToken {1: refreshToken}` → `{1: accessToken, 2: issuedAt}`
  - **不需要 Authorization**，refresh token 可重复使用、不轮换，签发同一 `rl_sid` 的新 token。
  - refresh token 是 `<userId>.<sessionId>.<HMAC>`（108 字符），非 JWT，无过期信息。
- 自动续期：`src/api.ts` 的 `rpc()` 在收到 401 `unauthenticated` 时会用 `auth.refreshToken` 刷新并重试一次。
- 实测 App 重启且 access token 未过期时不会重新认证（`iat` 不变），本地有缓存。

## 3. 接口明细

### 3.1 ChatService

#### ListChatMessagesOfJoinedChatRooms — 全量聊天历史

请求（`ListChatMessagesRequest`）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| 1 | int64 | limit，实测支持 1000 |
| 2 | string | 游标：消息 ID，返回**该消息之后（更旧/更新取决于方向）**的内容 |
| 5 | int64 | 方向：`1` = 从新到旧（App 默认），`0` = 从旧到新 |

响应（`ListChatMessagesResponse`）：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| 1 | ChatMessage[] | 消息，按方向排序 |
| 2 | int32 | hasMore（观测恒为 1，末页需实测确认） |
| 3 | string | 下一页游标，传回请求 `2` |

- 返回**所有已加入房间**的消息，无 roomId 参数；按 `ChatMessage.2(roomId)` 自行分组。
- 完整历史：`limit=1000`，方向 1，循环把响应 `3` 塞进请求 `2`，直到返回空数组。
- 消息体自带发送者 `User`（`ChatMessage.4`），拉一遍历史等于顺带拿到所有发言用户资料。

示例请求：`{1: 20, 5: 1}` → `08 14 28 01` → `message=CBQoAQ%3D%3D`

#### ListChatMessages — 按房间拉消息（受限）

- 方法存在，参数疑似 `{1: roomId, 2: limit}`，实测对未加入的付费房间返回 `403 permission_denied`，未取得成功样本。
- 需要账号具备房间权限时优先用它（比全量过滤更省）。

#### ListChatRooms / ListPrimeChatRooms

请求 `{1: limit}`；响应 `{1: ChatRoom[]}`。
`ChatRoom.6` 是粉丝/会员数（实测与艺人粉丝数一致，不是消息数），`ChatRoom.101` 为最后消息时间。

付费房间（`ListPrimeChatRooms`）的结构与普通房间不同：

```
{ 1: oshiId, 2: memberUserId(自己), 3: oshiUser(User), 4: memberUser(User), 5: planType, 8: coverUrl }
```

注意没有 roomId，房间由 `(oshiId, memberUserId)` 确定；普通 `ChatRoom` 的 `1` 才是 ownerUserId。

#### GetChatRoom

请求 `{1: userId, 2: roomId}`；响应 `{1: ChatRoom, 2: string, 3: Member{1: userId, 2: memberId, 3: roomId, 4: User, 100: joinedAt}}`。

#### ListPrimeChatMessagesOfJoinedChatRooms

请求 `{1: limit, 2: 游标, 4: 方向}`；响应结构同上（`3` 为游标）。付费（prime）房间的消息流。

#### UpdateChatRoomNotification / UpdateChatRoomLastCheckTime

写操作，POST。`{1: userId, 2: roomId, 3: bool}` / `{1: userId, 2: roomId}`，响应空。

### 3.2 UserService

| 方法 | 请求 | 响应 |
| --- | --- | --- |
| `GetUser` | `{1: userId \| "me"}` | `User`（直接作为顶层，不是包在字段里） |
| `GetUserProfile` | `{1: userId \| "me"}` | `{1: UserProfile}`，字段号与旧 User 不同，见 proto |
| `GetUserPrivate` | 空 | `{1: PrivateProfile}`，含生日/国家/语言/社交账号/各类分享链接 |
| `GetOshiProfile` | `{1: oshiId}` | `{1: Oshi}` |
| `SearchUsers` | `{1: query, 2: limit}`（2 必填） | `{1: User[]}` |
| `ListFollowedUsers` | `{1: userId \| "me", 3: limit, 4: pageToken}` | `{1: User[], 2: nextPageToken}`（粉丝；token 走请求 4、响应 2） |
| `ListFollowings` | `{1: userId \| "me", 3: limit, 5: type}` | `{1: {3: Oshi[]}}`（我关注/订阅的艺人，注意多一层包装） |
| `ListMyOshis` | `{1: limit}` | `{1: Oshi[]}` |
| `ListRecommendedOshis` | `{2: limit, 4/5/6: 筛选}` | `{1: Oshi[], 2: nextPageToken}` |
| `ListUserReportReasons` | 空 | `{1: [{1: code, 2: label}]}` |
| `GetMyLanguage` / `ListSupportedCountries` / `ListGenres` | 空 | `{1: [{1: code, 2: 名称}]}` |
| `GetPrivacyPolicyURL` | 空 | `{1: 隐私政策, 2: 服务条款, 3/4: 更新时间}` |

更全的用户信息在 `GetUserProfile`：bio、头像、背景、emoji、粉丝数、所属 oshi、主页分享链接。

### 3.3 LiveService

| 方法 | 请求 | 响应 |
| --- | --- | --- |
| `ListUserVideosV2` | `{1: userId, 2: limit, 3: pageToken}` | `{1: Video[], 2: FanCard[], 3: FanCard[], 4: nextPageToken}` |
| `ListOshiVideos` | `{1: oshiId, 2: limit}` | 同上（无分页 token 时为 `{1,2,3}`） |
| `ListRepliedVideos` | `{1: userId, 2: limit}` | 空（该用户无数据时） |
| `GetCardBoxInfo` / `GetCardAcceptanceSetting` | `{1: userId}` | `{7: {1: userId, 4, 6: minCoin, 7: maxCoin, 11}}` / `{1: ...}` |

`Video` 里有 `mp4Url`(4)、`posterUrl`(5)、`gifUrl`(6)、`subtitleUrl`(7)、`durationMs`(16)、发布/更新时间，可直接下载或做字幕。

### 3.4 CalendarService

| 方法 | 请求 | 响应 |
| --- | --- | --- |
| `ListSchedules` | `{1: oshiId, 2: Date from, 3: Date to, 4: limit(≤2000), 7: 1}` | `{1: Schedule[], 3: Oshi}` |
| `ListJoinedSchedules` | `{1: limit, 3: from, 4: to}` | `{1: Schedule[], 3: Oshi}` |
| `GetOshiCalendar` | `{1: oshiId}` | `{1: Oshi, 4/5/6/11: 配置, 10: 日历链接, 100/101: 时间}` |
| `GetMyCalendar` | 空 | `{1: {1: Oshi[], 100/101}}` |
| `HasCalendarScheduleChangeUpdates` | 空 | `{1: bool}` |

`Schedule.31/32` 起止时间是 `Timestamp`；`Schedule.91` 是这条日程的发布者/关联用户（多数是艺人本人，武斗大会类活动会是她转发的活动主理人）；`93` 疑似另一个关联用户。

### 3.5 限额与必填参数（实测）

| 接口 | 约束 |
| --- | --- |
| `ListChatMessagesOfJoinedChatRooms` | `limit ≤ 1000`；`2` 游标，`5` 方向 |
| `ListChatRooms` / `ListPrimeChatRooms` / `ListUserVideosV2` / `ListOshiVideos` / `ListRepliedVideos` | `limit ≤ 100`，超了 400 |
| `ListSchedules` / `ListJoinedSchedules` | 时间区间 **≤ 约 60 天**，超了 400；`ListSchedules` 带 `7: 1` |
| `ListRecommendedOshis` | `2` 字段 limit 实际可用上限 20 |
| `ListGenres` / `GetPrivacyPolicyURL` | 必须传 `{1: 语言, 2: 国家}`，如 `{1:"en", 2:"JP"}` |
| `SearchUsers` | `2: limit` 必填 |
| `ListFollowedUsers` | 分页 token：请求 `4`、响应 `2` |

### 3.6 其它

| 方法 | 请求 | 响应 |
| --- | --- | --- |
| `CommonService/GetFeatureAvailability` | 空 | `{1,2,4,5,6,7: bool}` |
| `PaymentService/GetCoinRate` | 空 | `{1: {1: "JPY", 2: 200, 4: "¥"}}` |
| `PaymentService/GetCoinBalance` | 空 | `{1: string 余额}` |
| `UserService/PingOnline` | `{2: roomId, 4: sessionId}` | 空（在线状态心跳） |
| `MessengerService/CreateFcmToken` | `{1: fcmToken}` | 空 |
| `MessengerService/ListUserInformations` | `{1: limit, 2: 20, 4: 1}` | `{1: 会话[]}`（结构待细查） |
| `UserService/GetReplivePremiumStatus` | 空 | 空 = 非会员 |

## 4. 常用配方

### 4.1 拉全部聊天历史

```ts
let cursor = "";
const all = [];
do {
  const req = new ProtoWriter().int(1, 1000).int(5, 1);
  if (cursor) req.string(2, cursor);
  const { node } = await callWire("/user.v1.ChatService/ListChatMessagesOfJoinedChatRooms", {
    auth, body: req.finish(), method: "POST",
  });
  const page = node.fields.filter(f => f.field === 1);
  all.push(...page);
  cursor = node.fields.find(f => f.field === 3)?.value as string ?? "";
} while (cursor && page.length);
```

CLI：`bun cli.ts messages --all --out data/messages.json`

### 4.2 用户详情

```bash
bun cli.ts user 844f3a16-4b17-4d6f-93cf-0244c1bacb6a
bun cli.ts user me --private
bun cli.ts search 西尾 --limit 20
```

### 4.3 批量补齐消息里出现过的用户

`bun cli.ts users --from-messages data/messages.json --out data/users.json`
（消息里已内嵌 User，默认直接用；加 `--profile` 会再调 `GetUserProfile` 补全详情。）

### 4.4 token

```bash
bun cli.ts token decode <jwt>            # 本地解 payload + 到期时间
bun cli.ts token extract --captures <dir> # 从抓包提出最新 Bearer → data/token.json
bun cli.ts token signup --country JP --lang en  # 游客注册，拿 guest token
bun cli.ts token login --id-token <google_id_token> # 换 access token
```

## 5. 注意事项

- 抓包 body 是失真文本，**不要**直接从抓包还原 protobuf；用重放拿真实字节。
- `ListChatMessagesOfJoinedChatRooms` 只能看到「当前账号已加入」的房间；看不到别人的付费房间。
- access token 1 小时过期，脚本支持 `data/token.json`，过期重跑 `token extract` 或 `token login`。
- 所有请求都是只读时不要用 POST 做写操作；`UpdateChatRoomNotification` 等会改账号状态。
- 分页接口的 page token 是 Go gob，服务端可能有 TTL，跨太久别复用。
