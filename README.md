# VisCon · 题目与领域分析

本仓库只维护这一套 **Vue 3 + TypeScript + Vite + D3** 可视分析系统，以及它的数据导出、测试和协作文档。热力图按领域排列题目，点击后联动班级首答表现柱状图与学生领域平行坐标。所有图表直接使用 npm 安装的 D3，无 UI 组件库或后端数据库。

## 加入项目与启动

需要 Node.js **22.12+**（建议 22 LTS）、npm 10+ 和 Git。本仓库已公开，任何人都可浏览和 clone，无需邀请。公开不等于拥有写入或合并权限；没有写入权限的贡献者使用 Fork → 任务分支 → PR。每人使用自己的账号，不共享 token。实际约定见 [仓库治理状态](docs/repository-governance.md)。

开始协作前，让你的 Agent 阅读根目录 [AGENTS.md](AGENTS.md)，并按 [CONTRIBUTING.md](CONTRIBUTING.md) 执行分支、检查、PR 和合并流程。

```sh
git clone https://github.com/JeffIeong/viscon-learning-lens.git
cd viscon-learning-lens
npm ci
npm run setup:hooks
npm run dev
```

打开 **http://127.0.0.1:8741/**；Ctrl+C 停止。端口被占用时明确报错，不自动切换。五班真实案例已在 [`data/demo.json`](data/demo.json)，启动时自动同步到前端资源目录。新 clone/worktree 应执行 `npm run setup:hooks` 启用本地 Git 防误操作检查；这些 hooks 不替代 GitHub 服务器的分支保护。

## 可选全量数据

只有使用全量数据时才需要 Python 3 和原始 CSV。将 `skill_builder_data.csv` 放在仓库根目录，再执行：

```sh
python build_data.py
npm run data:sync
```

也可 `python build_data.py --source "path/to/skill_builder_data_corrected_collapsed.csv"`。导出结果为 `data/full.json`，仅在本地使用并由 Git 忽略。缺少全量数据时显示错误与返回案例按钮，不替换为模拟数据。不要提交原始 CSV、全量导出或生成的 `frontend/public/data/`。

## 检查与构建

```sh
npm run check              # 类型、lint、单元测试、生产构建
npm run check:repo         # 仓库边界与 Git 防误操作规则
npm run format:check
npx playwright install chromium
npm run test:e2e           # 浏览器联动验证
npm run preview            # 预览 dist/ 构建结果
```

提供 lockfile、`.nvmrc`、TypeScript、ESLint、Prettier、Vitest、Playwright 与 GitHub Actions。`npm run format` 用于格式化。生产预览与开发服务使用同一端口，先停止开发服务再执行 `npm run preview`。GitHub Actions 会在向 `main` 提交 PR 或推送更新时运行 `frontend` 和 `repository-policy`，结果供审阅参考。

## 图表与联动

单页画布宽 1920、高 1080，按 16:9 随窗口等比缩放。上方为原版领域热力图，下方依次为班级柱状图、行为平行集合和群体领域比较。

| 组件 | 行为 |
| --- | --- |
| 热力图 | 每格一题；红色为固定 0–100% 群体错误率。宽度 `max(2, 答题人数 × px/人)`，画布内最低 2 px。各领域独立排序，题量大时图内横滚。选中学生后，仅首答正确题加绿实线框；未独立首答正确题保留群体底色，不加个人边框；当前范围无作答记录的题置灰、低亮。 |
| 班级首答表现柱状图 | 红条表示未独立首答正确人数，灰条表示作答人数。可切换人数或班内比例。选班后可点先答错或先求助的人数，在右图查看该组学生。 |
| 行为平行集合 | 三列分别为首个行为、整题输入次数和下一道同知识点题的首答结果。每条完整流带对应一组学生，支持点击、Enter/Space 选择及 Escape 清除。无后续记录独立显示。 |
| 平行坐标 | 排除当前题后计算每位学生的领域正确率。蓝色与金棕色表示固定的先答错、先求助组，显示中位数和四分位范围；不足 4 人时显示实际点。深蓝高亮路径所选学生，缺失断线，单个观测为点。支持多轴框选交集与轴排序。 |
| 学生明细 | 在“查看学生记录”中核查候选学生，点选个人自动展开。分子、分母与右图使用相同的排除题范围。框选只收窄候选学生，不改变上方题目统计分母。 |
| 学生阶段（暂不展示） | 保留独立 Vue + D3 Horizon 组件、计算模块和测试，当前页面不挂载。每个领域固定一行，共用阶段轴；默认显示相邻阶段正确率变化，绿升红降，每 25 个百分点分一档并折叠叠加，可切换为正确率。 |

默认：五班案例、至少 1 人作答（显示全部题目）、错误率降序、宽度 0.35 px/人。可提高人数门槛，页面显示筛选前后题数。没有隐式 top-N 截断或学生抽样。领域排序只是阅读顺序，不表达先修或相关关系。平行坐标只允许选择当前高亮且符合轴刷选的学生线或孤立点；灰色背景线不响应悬停、点击或键盘选择。没有群体限制时，全部有可见领域记录的学生均可选择。

点击平行坐标中的高亮学生线，或在“查看学生记录”中选择学生，即可回到热力图核查他的逐题结果。已作答题保留群体错误率的红色底色，仅首答正确题加绿框；未观察到作答的题置灰、低亮；全部题目的宽度和统计分母保持不变。清除学生标记后恢复全部题目的群体底色。悬停或键盘聚焦可查看个人结果，进一步区分先答错与先求助。搜索、排序、切换领域/题目/知识点保留个人标记；点击“清除学生标记”、改选班级/行为路径、重置或切换数据范围会清除。若已选学生随后不属于当前候选，个人回标保留、明细标注“当前筛选之外”，但其背景线不能重新选择。黑色上下标线仍定位当前选题，不表示个人正误。

学生阶段原型目前从页面移除，组件和测试仍保留，供后续设计讨论。原型将学生首遇记录按作答顺序分为 **4 个等量阶段**，可调整为 2–6 段。各领域共享同一套阶段边界；记录不足时只显示实际可形成的阶段。这里的阶段表示练习进程，不是日期、周次或教学单元；不同阶段的题目和题量可能不同，正确率升降不等于能力或提示效果的因果变化。

保留的历史阶段图示例：[学生 77955 的 Horizon 概览](docs/images/student-stage-overview.png)与[核查分数与比例的阶段变化](docs/images/student-stage-trend.png)。这些是原型截图，不代表当前页面；四段分数与比例正确率依次为 7/12、20/28、18/27、9/13。

## 统计口径

- 导出限定 `original=1`、`tutor_mode=tutor`，上游按 `order_id` 合并技能展开重复。
- **先筛班级，再对学生 × 题目取最早记录**。跨班学生在一道题只计一次，归入保留记录的班级。改变班级范围可能改变保留的首遇记录。
- 正确率 = `correct=1` 首遇人数 / 答题人数。「错误」使用 `correct=0`，包括先提示/分步，不能全部称作作答错误。摘要另列先答错与先求助。
- 学生领域正确率 = 该生该领域正确首遇题数 / 首遇题数。它不是隐含知识掌握概率。
- 选题后的右图和明细排除该题。两组参照由当前题、班级和知识点确定，选择流带或刷选轴不改变组内摘要。两组均无观测的领域收起并显示数量。
- 行为图仅包含当前题未独立首答正确者。多知识点题通过选择框确定后续技能；下一题是当前分析范围内该生 `order` 更大、题号不同、含所选技能的最早首遇记录。未标注技能或没有后续记录保留为缺失。输入次数是整题聚合值，跨题顺序不表示用时或提示效果。
- 多个同域技能只计一次；多领域题在相关行重复展示同一题目的总体统计，领域行不可直接相加。学生领域成绩按实际记录标签计算。
- `null` 表示未观察，0 表示观察到 0% 正确。不同领域/班级的题目覆盖不同，不能直接解释为能力排名。
- 六个教学领域与两个缺失分类是人工映射 `teaching-domains-v1`，不是官方领域标签。全部 123 个技能 ID 在 `frontend/src/data/domains.ts` 显式维护。

五班独立复算：28,190 次首遇、363 名学生、6,860 道题、17,158 次正确。验收题 **61117**：90 人、34 正确、56 未独立首答正确；班级 12340/12438/12542/13241/13804 的错误人数分别为 **7/22/12/7/8**。

项目已核对的本地全量文件按上述口径得到 4,214 名学生、250 个班、18,209 道题、270,964 次学生–题目首遇。跨领域重复呈现共 19,651 个方格；该数不是唯一题数。改变数据版本或分类后应重新复算，完整约定见 [数据契约与设计基线](docs/data-contract.md)。

## 组件与接口

```text
data/demo.json                      # 受版本管理的五班案例
data/full.json                      # 可选本地全量导出，Git 忽略
frontend/src/
  App.vue                            # 页面组合和跨图选择状态
  components/
    AnalysisToolbar.vue              # 数据范围与筛选
    QuestionHeatmap.vue               # D3 方格、图例、键盘导航
    ClassErrorBarChart.vue            # 班级首答表现柱状图
    BehaviorFlow.vue                  # 三列类别联合分布与学生路径选择
    StudentParallelCoordinates.vue   # D3 折线、轴、框选、排序
    StudentStageChart.vue            # 保留的 D3 Horizon 原型，当前页面不挂载
    StudentDetail.vue                # 学生分子/分母核查
  data/
    domains.ts                       # 唯一领域映射
    analytics.ts                     # 无 Vue 依赖的纯聚合函数
    analytics.test.ts                # 数据语义及真实案例测试
    behavior.ts                      # 后续同技能题与排除目标题的群体计算
    studentStages.ts                 # 首遇顺序等量分段、阶段内领域统计
    studentHorizon.ts                # 相邻阶段变化、缺失状态及固定色带折叠
  services/dataset.ts                # JSON 加载、校验、缓存
  types/analytics.ts                 # 共享接口
  styles.css                        # 页面排版
scripts/sync-data.mjs                # 同步导出，不修改原数据
tests/e2e/dashboard.spec.ts          # 浏览器联动验证
build_data.py                       # 原始 CSV → data/ 中的紧凑 JSON
docs/data-contract.md               # 数据口径与当前设计基线
```

静态接口：`GET /data/demo.json`、`GET /data/full.json`，使用 schema 1：

```text
rows: [order, classId, student, problem, correct, action, hints, attempts, skills[]][]
```

`analyzeDataset(dataset, selectedClassIds)` 返回题目、领域、学生与首遇记录；`classesForQuestion(question, classIds)` 补齐未作答班级。组件只接收 typed props、通过 emit 通知父组件；所有比例内部为 `[0,1]`。

| 组件 | 主要输入 | 输出事件 |
| --- | --- | --- |
| `QuestionHeatmap` | `rows`, `activeDomainId`, `selectedProblemId`, `selectedStudentId`, `studentEncounters`, `sort`, `minStudents`, `search`, `widthFactor` | `select(QuestionStats)`, `domainSelect(domainId)`, `clearStudent()` |
| `ClassErrorBarChart` | `classes`, `selectedClassId`, `selectedAction`, `problemId` | `select(classId, action)` |
| `BehaviorFlow` | `result`, `selectedPathId` | `select(pathId \| null)` |
| `StudentParallelCoordinates` | `students`, `domains`, `comparisonGroups`, `highlightedStudentIds`, `selectedStudentId` | `studentSelect(id \| null)`, `brushChange(ids \| null)`, `orderChange(domainIds)` |
| `StudentDetail` | `student`, `domains`, `candidates` | `select(id \| null)` |

高亮/刷选数组中，`null` 表示未施加限制，`[]` 表示没有人符合条件。二者不可互换。完整类型在 `frontend/src/types/analytics.ts`。

## 一起开发

两人可分别负责 **A 数据/分类/测试；B D3 组件/联动/浏览器验证**。修改共享类型、领域映射或统计口径时，先说明影响并协调调用方，避免各自维护一份接口。

每项任务使用独立的 `feat/`、`fix/`、`docs/` 或其他约定前缀分支，完成后开 PR 指向 `main`。**仅由仓库负责人 @JeffIeong 本人审批并执行 Squash and merge，不要求另一位同学批准。** Agent 只创建/更新 PR，不合并或开启 auto-merge。合并前无需等待 CI 通过或同步最新 `main`。不要直接向 `main` 提交或推送，不使用 force push 或绕过保护。

- [AGENTS.md](AGENTS.md)：Agent 必须遵守的 Git、数据与修改边界。
- [CONTRIBUTING.md](CONTRIBUTING.md)：环境安装、任务分工、提交、PR 与合并步骤。
- [仓库治理状态](docs/repository-governance.md)：访问权限和实际启用的保护，区分规范与服务器强制措施。
- [文档导航](docs/README.md)：当前系统的数据契约、代码入口和截图。

## 来源与参考

- [Parallel Sets, IEEE InfoVis 2005](https://eagereyes.org/publications/Bendix-InfoVis-2005)：行为图的类别联合频数、节点高度与完整路径带宽。
- [D3 Horizon chart](https://observablehq.com/@d3/horizon-chart/2)、[Realtime horizon chart](https://observablehq.com/@d3/realtime-horizon-chart)与[正负值示例](https://observablehq.com/@d3/horizon-chart-ii)：参考分带折叠与紧凑横条布局。当前以历史阶段汇总绘制阶梯面积，没有实时数据流。
- [QLens, IEEE VIS 2020 / TVCG 2021](https://virtual.ieeevis.org/year/2020/paper_f-vast-1234.html)：由题目到群体与个人的联动探索及固定群体比较。当前数据支持跨题首遇顺序与整题聚合属性。
- [TransforLearn](https://github.com/lynnegaogao/TransforLearn)：参考 Vue 内使用 D3 绘制矩阵的组织方式；本项目重新实现题目分析，不导入 Transformer 数据或复制其组件。
- [The impact of vaccines](https://observablehq.com/@d3/the-impact-of-vaccines)：参考分类行、色阶与 SVG 方格；年份列改为可变宽题目序列。
- [Parallel coordinates](https://observablehq.com/@d3/parallel-coordinates)：参考水平数值轴，增加固定百分比尺度、框选、缺失处理和联动。
- [ASSISTments 修正版入口](https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010) · [官方字段说明](https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets)

## 浏览器预览

![Vue 与 D3 单页分析截图](docs/vue-d3-dashboard.png)
