# 译文

房间消息的简体中文译文怎么产生、怎么校验、怎么上传。字段定义见
[../scripts/docs/handoff/03_data-model.md](../scripts/docs/handoff/03_data-model.md) §3.5。

现状（2026-12-04）：西尾夕香房间 1359 条文本消息全部有译文；其余 108 条是图片（105）与视频（3），
没有文本可译。

## 1. 位置与数据流

```
scripts/translations.json        messageId -> 简体中文（进仓库，不进 R2）
        │  build-dataset.ts 按 id 合并，原文经 redact() 处理昵称
        ▼
data/archive/v2/rooms/<id>/messages.json   Message.translation?（缺失即不写该字段）
        │  prepare-publish → publish-r2
        ▼
R2 archive/v2/...
```

`translations.json` 是译文存储，不是翻译配置。翻译规范就是本文。

`build-dataset.ts` 只在有条目时写 `translation`；缺失的消息，前端隐藏译文入口。
所以译文可以分批补，不必一次做完。

## 2. 工具

`scripts/tools/translate.ts` 覆盖全流程。中间文件落在仓库根 `temp/tr/`（已 gitignore）。

```bash
cd scripts

# 1) 导出待译清单 → temp/tr/pending.jsonl（{i, id, d, t}）
bun tools/translate.ts pending --room <roomId>

# 2) 分批翻译，写出 temp/tr/b1.jsonl、b2.jsonl…（{i, z}）

# 3) 校验覆盖：缺号、重复、空译文；顺带列出残留假名的条目
bun tools/translate.ts check

# 4) 合并进 scripts/translations.json（已有条目跳过）
bun tools/translate.ts merge

# 5) 术语与体例闸门（扫全量译文，命中黑名单即失败）
bun tools/translate.ts lint
```

`pending` 从**数据集**的 `messages.json` 取原文，不从 dump 取：数据集里的 `text` 已做过昵称替换，
而译文会原样进数据集。

`roomId` 从 `data/archive/v2/rooms.json` 取；当前唯一房间是 `d155d9fe-6de3-4fcc-b2af-17eee11e65e4`。

### 2.1 分批的约定

按 150–200 条一批，每行只写序号与译文：

```json
{"i":1,"z":"测试"}
{"i":2,"z":"后台休息室连樱花都有，莫妮卡P这手安排太有品味了！"}
```

**不要手抄 UUID。** 1359 条手抄必错，错一个 id 就静默丢一条译文。`merge` 用序号回查
`pending.jsonl` 拿真实 id，这正是序号存在的意义。

一批写完过一眼原始清单，确认没把两条内容串到同一行。

### 2.2 merge 的保护

`merge` 遇到 `translations.json` 里已有的 id 直接跳过。这保证：

- 重跑流程不会冲掉人工校对过的条目
- 后续补译只影响新增部分

## 3. 翻译规范

### 3.1 语气

原作者是声优，场景是粉丝私信。保留口语质感：

| 原文特征                         | 处理                                 |
| -------------------------------- | ------------------------------------ |
| 长音（`ーーーー`）               | 用破折号或叠字延长：「好热————————」 |
| 颜文字、绘文字                   | 原样保留：`(૭ ᐕ)`、`🫠`、`☆ミ`       |
| 括号内小声吐槽（`(泣いてない)`） | 译成中文全角括号，保留自嘲语气       |
| `wwww`                           | 保留 `wwww` 或「笑」「草」，不要统一 |
| 反问式未定（`〜ってまじ？`）     | 「〜真的假的？」                     |
| 句尾 `〜`                        | 保留「～」                           |

不译成书面语。「〜なんだよね」译「是这样的呢」，不译「确系如此」。

### 3.2 保留原文

以下不译，或「原文 + 括注」：

- 官方表记：`西尾331計画`、`おゆくじ`、`週ヴァン`、`TAMA-KYU`、`ガルパ`、`Reバース`、`WS`
- 人名日文表记（首次出现可括注）：`かがみん`、`ずっちゃん`
- 作品名、曲名：`リバース・エレジー`
- 无法直译的双关与造词：保留原文加括注，不硬译

`○○さん` 是构建期替换的占位符，译文中原样保留，不改成「您」。

### 3.3 一致性

同一专名全库只用一个译法。已有约定见外部仓库的
`D:\messages\archives\出演者\西尾夕香\00_个人档案.md`「翻译注意」一节，改动时两处同步。

### 3.4 日汉同形词与借词（必译）

日语汉字词直接照搬会读成中文的另一个意思，必须换成中文说法。这些已由
`bun tools/translate.ts lint` 拦截：

| 原文          | 不要写   | 写作           |
| ------------- | -------- | -------------- |
| 整体（せいたい） | 整体     | 推拿 / 正骨    |
| クローク      | 寄衣处   | 寄存处         |
| 糖質          | 糖质     | 糖分 / 碳水    |
| 確定申告      | 确定申告 | 个税申报       |
| 拘束時間      | 拘束时间 | 在场时间       |
| 本編          | 本篇     | 正式环节 / 正片 |
| 収録          | 收录     | 录制           |
| 台本          | 台本     | 剧本           |
| 初心者        | 初心者   | 新手           |
| 入荷          | 入荷     | 上新 / 到货    |
| ハピ          | 哈皮     | 开心           |

自造音译一律回退成原文保留：`おゆれお`、`おゆちゅーぶ`、`グルミク`、`マチ☆アソビ`
（不要写「小悠玲凤」「小悠啾啾」「咕噜米库」「町 ASOBI」）。

### 3.5 句式（去翻译腔）

- `〜になってる` 不译「……的状态」，直接收句：「天才吧？？？」。
- `〜なう` 不后置「现在」，写「现在正在做 DJ」。
- `爆裂`（=超/非常）不写「爆裂地好」，写「超好」。
- `の＋名词` 不直译「…的程度/温度」，按情境改写（「那股劲儿」）。

### 3.6 自检

`check` 会列出「去掉引号与括注后仍有假名」的条目。多数是专名（正常），要警惕整句没翻。
`lint` 负责术语与体例闸门，`check` 之后跑一遍。踩过的具体错译：

| 错译                              | 正确                                       | 原因             |
| --------------------------------- | ------------------------------------------ | ---------------- |
| `ダリフラ` → 「Daphne 系」        | 「达令」（ダーリン・イン・ザ・フランキス） | 望文生义         |
| `鳩サブレ` → 「三盆糖饼干」       | 鸽子形饼干                                 | 与 `和三盆` 混淆 |
| `シーリングスタンプ` → 「封印蜡」 | 封蜡（火漆印章）                           | 直译             |
| `びっくらぽん` → 意译成中文       | 保留原词（藏寿司的抽奖）                   | 是商品名         |
| `かにかま` → 「蟹面包」           | 蟹棒（かにぱん 才是蟹面包）                | 两个商品混淆     |
| `利き顔` → 「利脸」               | 好看的那半边脸                             | 自造词           |
| `首から上以外` → 「脖子以上以外」 | 除了脖子以上                               | 双重否定          |
| `フッ軽` → 「说来就来」           | 说走就走                                   | 望文生义         |
| `ギルクラ` → 「Gil 座」           | 《罪恶王冠》机台                           | 缩写未还原       |
| `マグルポッター` → 「麻瓜巫师」   | 麻瓜波特                                   | 丢梗             |
| `HP` → 「HP」                     | 官网                                       | 同形缩写         |

专名拿不准就查一次，比事后回头改便宜。

## 4. 构建与校验

```bash
cd scripts
bun pipeline/build-dataset.ts --out v2
bun pipeline/verify-dataset.ts v2
```

`build-dataset` 打印 `译文: 1359/1467`：分母是全部消息，分子是带译文的消息。
两者之差应等于图片与视频条数。

`verify-dataset.ts` 会报「`translations.json` 的消息不在数据集中」，拼错 id 在这一步暴露。

手工抽查几条，确认原文与译文对得上，尤其跨行的多段消息。

## 5. 上传

### 5.1 只传数据集

媒体按内容哈希命名，译文改动不影响媒体。一次译文更新只有 13 个数据集 JSON 变动
（约 1.8 MB），不必重传 103 MB 的媒体。

```bash
cd scripts
bun pipeline/prepare-publish.ts --prefix archive
bun tools/translate.ts subset-manifest     # → data/publish/upload-manifest-dataset.json
```

`subset-manifest` 只留数据集条目，并把 `manifest.json` 排到最后。最后传清单，避免中途出现
「新清单 + 旧消息文件」。

### 5.2 鉴权

环境变量 `cloudflare_token` 读进 `CLOUDFLARE_API_TOKEN` 时**只有读权限**：`wrangler r2 bucket list`
能成功，但写对象返回 `403: Authentication error`。容易误判成有权限。

用 wrangler 的 OAuth 凭据：

```bash
cd scripts
unset CLOUDFLARE_API_TOKEN
bun pipeline/publish-r2.ts \
  --bucket replive-archive \
  --manifest data/publish/upload-manifest-dataset.json \
  --public-base https://data.chilfish.top
```

`--public-base` 让脚本上传后按 `Content-Length` 核对远端对象，能发现 wrangler 返回 0 却没落盘。

### 5.3 核对

```bash
B=https://data.chilfish.top/archive/v2
curl -s "$B/manifest.json" | jq '{datasetVersion, generatedAt, counts}'

curl -s "$B/rooms/<roomId>/messages.json" -o /tmp/m.json
jq '[.[] | select(.type=="text")] | length' /tmp/m.json
jq '[.[] | select(.translation != null)] | length' /tmp/m.json
```

两个数字应相等。再比一次本地与远端文件的 sha256，与 `manifest.files` 里的对得上。

### 5.4 缓存

`archive/v2/*.json` 带 `immutable`。覆盖同一版本后，访问过的浏览器在缓存过期前仍读旧译文。

- 小修正：Purge `data.chilfish.top` 的 `/archive/v2/*`
- 正式更新：输出到新目录（如 `v3`），传 `archive/v3/`，再改 Vercel 的 `VITE_DATASET_PATH`

## 6. 已知问题

- 译文没有校对状态记录。哪些条目人工复核过，目前无法从数据判断。
- 覆盖式更新（同一版本目录）与 `immutable` 缓存冲突，见 §5.4。
- 文案规范见 [writing-style.md](./writing-style.md)；本文只讲译文的数据与流程。
