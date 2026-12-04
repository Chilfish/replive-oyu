# 项目文档

唯一入口。新增或移动文档时同步更新本页；索引只列存在的文件。

## 按任务导航

| 场景                                   | 先读                                                                                                                                           |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 部署（R2 上传、CORS、Vercel 环境变量） | [deployment.md](./deployment.md)                                                                                                               |
| 前端架构与数据流                       | [architecture.md](./architecture.md)                                                                                                           |
| 归档范围、v2 数据集设计与隐私边界      | [planning/archive-expansion.md](./planning/archive-expansion.md)                                                                               |
| 文案与界面用词                         | [writing-style.md](./writing-style.md)                                                                                                         |
| 译文的生成、校验与上传                 | [translation.md](./translation.md)                                                                                                             |
| 数据契约（字段、清洗规则、R2 布局）    | [../scripts/docs/handoff/03_data-model.md](../scripts/docs/handoff/03_data-model.md)、[05_delivery.md](../scripts/docs/handoff/05_delivery.md) |
| 数据流水线与抓取                       | [../scripts/README.md](../scripts/README.md)                                                                                                   |
| 产品范围与验收标准                     | [../scripts/docs/handoff/01_PRD.md](../scripts/docs/handoff/01_PRD.md)                                                                         |
| 待办与未决问题                         | [planning/backlog.md](./planning/backlog.md)                                                                                                   |
| AI Agent 协作                          | [../AGENTS.md](../AGENTS.md)                                                                                                                   |

## 文档约定

1. 文档用简体中文；界面文案遵循 [writing-style.md](./writing-style.md)。
2. 文档即事实：路径、命令、路由、字段名必须与代码一致。
3. 未完成的内容写进 [planning/backlog.md](./planning/backlog.md)，正文只写已经成立的事实。
4. 同一规则只留一处，发现矛盾先修再新增。
