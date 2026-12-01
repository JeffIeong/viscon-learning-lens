# 当前数据与图表契约

本文件仅描述当前 Vue + D3 系统。旧原型的追踪和故事分析不属于当前功能；旧实现可从 Git 历史找回。

## 文件与导出

- `data/demo.json`：随仓库提供的五班案例。`data/skill-catalog.json` 是导出时的技能名称参考表。
- `data/full.json`：本地可选全量数据，不提交。运行 `python build_data.py` 生成；`--demo` 生成五班案例。
- `scripts/sync-data.mjs` 将可用数据复制到 `frontend/public/data/`；该目录为生成物。
- 浏览器读取 `GET /data/demo.json` 或 `GET /data/full.json`。不存在或格式错误时显示错误，不替换为模拟数据。

schema 1 的记录字段依次为：

```text
[order, classId, student, problem, correct, action, hints, attempts, skills[]]
```

导出限定原题 `original=1`、`tutor_mode=tutor`；按 `order_id` 合并技能展开产生的重复记录。`action=0/1/2` 分别表示先答题、先提示、先分步。数据带有 `version` 指纹。

## 聚合规则

1. 先筛班级，再按学生 × 题目保留最早记录。一个学生一道题只计一次；跨班时归入保留记录的班级。
2. 题目正确率 = `correct=1` 人数 / 答题人数，错误率为其补数。`correct=0` 包含先求助，摘要分别显示先答错和先求助。
3. 学生领域正确率 = 该学生该领域首遇正确题数 / 首遇题数。没有记录为 `null`，不填成 0。
4. 六个教学领域与两个未分类/缺失类别由 `frontend/src/data/domains.ts` 显式映射，不是官方领域、能力或先修标签。
5. 同域多个技能只计一次。跨领域题在各相关行重复呈现该题总体统计，各行不可直接相加。学生领域得分按其实际记录标签计算。
6. 选题、选班高亮及平行坐标刷选不暗中改变上方题目统计分母；全局班级筛选会重新计算统计。

## 视觉编码和接口

- 热力图：y 是领域，横向是该领域内题目顺序；每行独立排序，纵向位置不表示同一道题。红色固定映射 0–100% 错误率；宽度 `max(2, studentCount × widthFactor)` CSS px。
- 班级图：红条错误人数，灰条答题人数。可切换比例；无作答与零错误分别显示。
- 平行坐标：每学生一条线，每领域一条水平 0–100% 轴；缺失断线，孤立观测为点；多轴刷选取交集。轴顺序只服务阅读。
- 状态：ID 列表 `null` 表示没有限制，`[]` 表示无人符合条件。查看筛选外学生时明确标注。
- 公共类型：`frontend/src/types/analytics.ts`；纯聚合：`analyzeDataset`、`classesForQuestion`；加载和校验：`services/dataset.ts`。

## 可独立复核的案例

五班：363 名学生、6,860 道题、28,190 次首遇、17,158 次正确。题 61117 为 90 人作答、34 正确、56 未独立首答正确。

| 班级 | 未正确人数 / 答题人数 |
| --- | --- |
| 12340 | 7 / 11 |
| 12438 | 22 / 39 |
| 12542 | 12 / 17 |
| 13241 | 7 / 10 |
| 13804 | 8 / 13 |

本地全量按相同口径为 4,214 名学生、250 班、18,209 题、270,964 次首遇。CI 使用仓库案例；全量结果须有本地文件才能复核。

字段含义见 [ASSISTments 官方说明](https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets)。缺少题干、提示内容或因果对照时，不据此推断最终掌握程度或提示的因果效果。
