# VisConPJ · 学生练习与求助行为可视分析

教师从多个班级共同遇到困难的一道题出发，沿同一批学生的记录，查看他们在请求提示、分步求助或再次尝试后，在哪些后续题上首答正确。网页使用本地 D3 v7、原生 JavaScript 和静态 JSON。仓库内含五个班、363 名学生、28,615 条辅导模式主问题记录，克隆后即可探索。

## 启动

需要有仓库读取权限和 Python 3。运行以下命令，打开 [本地系统](http://127.0.0.1:8741/)。终端按 Ctrl+C 关闭服务。D3 已随仓库附带，首次启动也无需安装 npm 包或下载原始数据。

```sh
git clone https://github.com/JeffIeong/viscon-learning-lens.git
cd viscon-learning-lens
python -m http.server 8741 --bind 127.0.0.1 --directory web
```

![真实浏览器窄窗口中的具体题目转移图，可横向滚动查看后续练习](docs/story-question-flow.jpg)

## 从一个真实案例开始

首页有三个真实案例快捷入口，均使用知识点 47「分数、小数与百分数互换」和题 61117。

| 快捷入口 | 操作与可核对的结果 |
| --- | --- |
| **五班共同卡点** | 查看班级 × 题目矩阵。61117 在所选五班均达到当前门槛，共 56/90 人未独立首答正确。 |
| **同题后续的 2 / 3 分化** | 群体筛选链为 **90 → 23 → 3**：全部起点学生 → 先答错且题内请求过提示 → 下一题为 61103。3 人中 2 人首答正确，1 人首答错误，序列中可并排对比学生。 |
| **13 人的成功能否持续** | 显式返回全部后续题，选择上述求提示组中下一题首答正确的 13 人。13 人都有后续三题记录，4 人三题均首答正确，9 人又出现未独立首答正确。 |

点击顶部 **故事回放** 可顺序演示六个内置故事节点：五班共同卡点、23 人的求助后续、61103 的 2/3 分化、学生 81896 的持续困难、13 人的三题表现、聚焦再次未成功的 9 人。“定位对应视图”可滚动到相应证据。逐生的下一题证据见 [61117 案例](story-61117.json)，三题模式与个人记录见 [故事证据](docs/story-evidence.json)。

## 图表如何联动

| 区域 | 图形与操作 | 分母与边界 |
| --- | --- | --- |
| 跨班题目矩阵 | 行对应题目、列对应班级。切换“未独立首答正确、先作答且答错、先请求提示、先请求分步”，点击一行设置共同起点。 | 每格显示人数 / 做过该题人数，每班每生每题取最早记录。单元格指标切换不改变以“未独立首答正确”定义的筛查与排名。 |
| 具体题目转移图 | 节点是 **相对练习位置 × 具体题号**，流带宽度表示真实相邻练习的学生人数。点击下一题节点设置题号筛选，悬停查看连接，选中学生高亮路径。 | 节点内三条小条分别是首答正确、请求过提示、多次提交的比例，分母为该节点人数；指标可以重叠。纵向位置只用于排布。 |
| 群体筛选链与当前证据 | 依次显示起点、起点行为、具体下一题、下一题表现和三题模式的筛选人数。点击较早条件可返回相应范围。 | 流图、学生列表、人数摘要和保存证据共用最终筛选群体。缺少后续记录单独列出。 |
| 后续三题模式 | `●` 表示首答正确，`○` 表示未独立首答正确，`—` 表示未观测到合格后续。点击一行筛选相同模式。 | 模式人数来自**应用模式筛选之前**的群体。例如先选 13 人，再点 `111` 得到 4 人，模式概览仍以 13 人为背景。 |
| 学生序列与对比 | 每行保留起点及后续三题的题号、首答结果、提示数、提交数；可先“选择”一位，再为另一位点“对比”。展开详情可核查记录 ID。 | 学生列表分批显示，选中的两行固定展示；分页不改变统计群体。 |

**展开范围只控制图的显示。** “下一道题 / 后续三道题”决定转移图展开到哪一步，`horizon` 不改变已选学生，也不清除三题模式条件。学生序列、模式统计与已保存证据始终保留最多三道合格后续题。题目较多时各列默认显示主要题目，所选学生路径优先保留，其余题目可展开；折叠人数与未观察人数分开显示，不把“其他题”串成虚构的连续路径。

**自由探索。** 可以调整班级、知识点、最低参与人数或困难比例。多班模式至少两个班达到门槛才列入榜单，单班选择切换为单班困难题。榜单先按达标班数排序，再按达标班内去重的受影响人数排序。多知识点题可以选择后续配对技能，缺少技能标签的题仍可查起点记录。

## 保存故事并交给同学

选择条件和学生后，点击 **保存故事节点** 或 **保存这条观察**，编辑观察文字。节点存在当前浏览器、当前本地地址的 localStorage 中，可从“故事回放 → 我的节点”恢复。

- **导出故事** 下载 `learning-lens-stories.json`，包含当前保存的所有节点。没有保存节点时，按钮显示“导出当前观察”，可直接导出当前筛选与证据。
- **导入故事** 将 JSON 中的节点追加到本地故事列表，并尝试恢复第一条导入的观察。最多 100 个节点，文件不超过 2 MiB。
- 每个新节点保存数据范围、数据版本、分析口径版本 `question-paths-v1`、完整筛选、矩阵指标、选中/对比学生、观察文字，以及学生和练习的证据 ID。回放会重新计算群体并核对成员。
- 数据版本不同或分析口径不兼容时会提示，需恢复对应版本。旧版节点保留“下一题故事”的语义和标记，不自动套用三题模式。

将 JSON 与对应仓库版本交给同学即可复现。全量数据的故事还需要接收者按下文生成同版本的 `full.json`。

## 数据口径与解释范围

一次练习以 `order_id` 去重，保留全部知识点标签。分析范围是 `original=1`、`tutor_mode=tutor`。同一学生可能在多个班出现，追踪时在所选班中只取一次最早起点，随后固定该起点班级与知识点。每一步取与上一纳入题号不同的下一条记录，跳过连续同题，允许以后再次返回早先题号。

`correct=0` 包括首答错误及先求助，需要结合 `first_action` 区分。提示数和提交数是整题汇总，不能恢复题内全部动作或最终作答结果。`order_id` 只用于先后排序，不能当成日历时间或相等时间间隔。缺少后续记录不等同失败，三题连续成功也不等同长期掌握。系统支持描述求助后的先后变化与复查线索，提示的因果效果仍需可比的干预数据。[官方数据与修正版入口](https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010) · [官方字段说明](https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets)

## 两篇论文怎样落实在图形与交互中

首页的具体题转移借鉴 QLens 的分步布局与个体高亮，并用真实题号与相邻记录重新定义节点和边。逐步群体筛选参考 COQUITO，故事状态与证据保存参考 Trrack 的状态恢复思路；没有引入它们的运行库。完整文献适配与取舍见[设计对接稿](research-alignment.md#文献与实施前对接--2026-11-30)。

在系统顶部点击 **论文图形**，可将当前班级、起点题、知识点、起点行为、具体下一题、结果、三题模式与学生完整带入两幅独立参考图。图形页按相同最终群体绘制，历史同伴分布也限于这些学生；返回跨班探索保留筛选。它始终展示三题背景，并在首页仅展开下一题时说明这一显示差异。链接包含数据和分析版本，版本不匹配会提示。也可直接打开[图形页](http://127.0.0.1:8741/figures.html)查看未筛行为的 61117 案例，旧链接会显示情境说明。

每幅参考图可下载 SVG 或双倍分辨率 PNG。绘图函数见 [paper-drawings.js](web/paper-drawings.js)，以下静态下载保留早期 61117 案例的参考图样，不会随当前筛选更新。

| 图 | 本项目的实现与数据 | 案例下载 | 原论文 |
| --- | --- | --- | --- |
| PeerLens 式同伴学习路径 | 点击历史题齿切换同题同伴雷达图与题目档案。上齿为同伴分布，下齿为个人表现；右侧分支展示该群体最常见的三种具体下一题，按人数排序，同人数按题号排序。 | [PNG](docs/figures/peerlens-assistments.png) · [SVG](docs/figures/peerlens-assistments.svg) | [作者稿图 4](https://www.xiameng.org/2019_CHI_PeerLens.pdf#page=6) |
| QLens 式多步学习行为转移 | 每名学生从起点向后追踪三道题，每次选同班、同技能、不同于前一题的下一条记录。灰带宽度表示人数，红线为所选学生的实际路径。点击节点可查看该步各项行为的比例。下方均值仅计该步有记录的学生。 | [PNG](docs/figures/qlens-assistments.png) · [SVG](docs/figures/qlens-assistments.svg) | [作者稿图 5–6](https://arxiv.org/pdf/2009.12833#page=5) |

首页“起点行为与后续题汇总”和“核查学生原始记录与同题同伴”折叠区保留早期行为汇总流图与历史齿形路径。它们提供补充明细，主分析入口为上面的具体题转移图。[早期补充视图截图](docs/paths.png)

| 参考设计 | 本系统的 D3 实现 | 可检验的操作 |
| --- | --- | --- |
| PeerLens，图 4(a) 的历史路径拉链 | 每个题齿对应当前学生的一次真实练习；上排是同题其他学生首次遇题的起点行为，下排是个人表现。拉动滑块，从各题最常见的行为展开为完整的堆叠分布。可以在本班同伴和所有已选班级的同伴间切换。 | 选择学生 80228，展开同伴分布，点击题齿即可核对题号、人数、个人提交数、提示数和记录 ID。 |
| QLens，图 1(b)、图 5 的群体转移与个体高亮 | 将题级记录聚合为起点行为到后续首答结果的转移。每人只进入一条流带，宽度按人数线性编码。“无可配对记录”单列，选中学生所经过的路径描边。 | 在 61117 上点击“先答错，随后求提示 → 后续首答正确”，得到 13 人。再选 61103 得 2 人，切到“后续仍未成功”可看第 3 人。 |

视图源码在 [path-views.js](web/path-views.js)。作者团队的 PeerLens 项目页提供了代码入口，核查时该压缩包返回 HTTP 404；在可核验的 QLens 作者与发表页面未找到原系统的源代码。本项目根据公开图形说明独立实现。PeerLens 原文中的未来推荐路径和 QLens 原文的题内鼠标轨迹需要不同数据。这里的路径来自 ASSISTments 已观测到的练习。[PeerLens 论文](https://doi.org/10.1145/3290605.3300864) · [作者项目页](https://leishidata.com/leishi/projects/PeerLens/index.htm) · [QLens 论文](https://doi.org/10.1109/TVCG.2020.3030337) · [IEEE VIS 的视图说明](https://virtual.ieeevis.org/year/2020/paper_f-vast-1234.html)

联动实现亦参考第一作者另行公开的多视图示例，View1 更新选择、View2 监听更新并重绘。补充流图与历史题齿通过浏览器事件 `lens-select` 把选择送回共享状态，主分析视图统一消费 `buildAnalysis` 的群体结果。两篇论文原应用的代码均未纳入本仓库。[作者模板 View1](https://github.com/xiameng552180/multi-view-flask-vue-template/blob/53cd642a65e0ca3c1fb17d72d404b8d00216dfd3/client/src/components/View1.vue) · [View2](https://github.com/xiameng552180/multi-view-flask-vue-template/blob/53cd642a65e0ca3c1fb17d72d404b8d00216dfd3/client/src/components/View2.vue)

## 生成全量探索数据

将项目的 `skill_builder_data.csv` 放在仓库根目录，执行 `python build_data.py`。也可以从[官方数据页](https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010)下载 **corrected collapsed** 修正版，然后指定路径。

```sh
python build_data.py --source "path/to/skill_builder_data_corrected_collapsed.csv"
```

命令生成 `web/data/full.json`。在已经打开的网页右上角选“全量数据”即可使用。此次导出含 250 个班、4,214 名学生、275,199 条符合分析范围的记录，约 11.8 MB。原始展开版与官方修正版生成的案例和全量文件均已核对为逐字节一致。重建五班案例时添加 `--demo`。原始 CSV、Word 分工文档和本地全量导出均由 Git 忽略。

## 在本地复算

使用 Python 3，在项目目录运行。查询脚本只用标准库。放入课程项目提供的展开版 `skill_builder_data.csv` 后，可以执行以下命令。该文件有 525,534 个数据行、346,860 个不同的 `order_id`。官方另提供一题一行的 collapsed 修正版，其中复合技能编码方式不同。当前工具读取展开版，两个版本的核对范围见设计对接稿。[ASSISTments 数据入口](https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010)

```sh
python inspect_data.py catalog
python help_paths.py common --min-students 10 --min-share 0.4 --limit 20
python help_paths.py follow 61117 47 --classes 12340 12438 12542 13241 13804
python inspect_data.py event 29077583
python inspect_data.py event 29078730
```

第一条命令输出知识点目录，也可直接使用[已生成的目录](skill-catalog.json)。第二条筛查至少两个班达到门槛的题目。第三条输出案例的分组、后续题和逐生证据。最后两条还原学生 79481 的前后两次练习。

## 两人如何交接

故事、数据口径、方法依据与实施记录统一维护在[设计对接稿](research-alignment.md)。本轮已实现跨班矩阵、具体题转移、学生对比、三题模式与故事交接。运行 `python audit_stories.py --output docs/story-evidence.json` 可从仓库自带案例重算[故事证据](docs/story-evidence.json)，无须原始 CSV。

| 工作范围 | 主要文件 | 交给另一位同学的内容 |
| --- | --- | --- |
| 数据与指标 | `build_data.py`、`inspect_data.py`、`help_paths.py`、`audit_stories.py`、`web/model.js`、`web/analysis.js` | 维护原始字段映射、去重、起点与后续配对、统一群体、节点/边、模式分母和独立证据。交付带版本与成员 ID 的可复算结果。 |
| 可视化与叙事 | `web/app.js`、`web/question-views.js`、`web/story-state.js`、`web/figures.js`、`web/index.html`、`web/style.css` | 维护 D3 视图、筛选联动、学生比较、故事回放和 JSON 交接。`path-views.js` 与 `paper-drawings.js` 负责补充参考图。使用数据侧的最终群体，不在每个视图里另做筛选。 |

### 模块接口

静态导出结构为 `schema, scope, version, columns, skillNames, rows`，每条紧凑行保存 `order, classId, student, problem, correct, action, hints, attempts, skills[]`。浏览器只需要静态文件服务，下面的接口均为本地 JavaScript 模块函数。

| 模块 / 接口 | 输入与返回 |
| --- | --- |
| `model.js` · `indexData(data)` | 将紧凑行解码为命名事件，建立班级、技能与学生历史索引。 |
| `model.js` · `overview(index, classes, skill)`、`rankProblems(...)` | 提供班 × 题参与者及四类行为成员集合、达标班级和排名。`trace(...)` 保留原有起点/下一题配对接口。 |
| `analysis.js` · `tracePaths(index, state)` | 返回固定起点的学生路径，含 `student, anchorClassId, group, events, pattern, missingReason`。`events` 始终保留最多三道真实后续。 |
| `analysis.js` · `buildAnalysis(index, state)` | 一次构建群体，返回 `paths` 最终学生、`graph` 节点与真实转移、`coverage` 可见/缺失人数、`stages` 筛选链，以及模式筛选前的 `outcomes`。 |
| `analysis.js` · `aggregateTransitions(paths, horizon)` | 节点键为 `step/problemId`，含人数、三个行为计数与成员/记录 ID；边含相邻节点及逐生的前后 `order_id`。`horizon` 只改变图中可见步数。 |
| `analysis.js` · `summarizeOutcomes(paths)` | 汇总逐个三题模式及其成员、连续成功、再次未成功、记录不完整人数。主页面传入模式筛选之前的队列，保留比较背景。 |
| `question-views.js` · `drawQuestionFlow(...)`、`drawSequenceRows(...)` | 接收 `{analysis, state, onChange}`，绘制同群体的具体题流图和学生序列；所有选择经 `onChange` 返回共享状态。 |
| `story-state.js` · `encodeSelection(...)`、`decodeSelection(...)` | 编解码完整筛选 URL，核对版本，兼容并标注旧链接。编码返回 `URLSearchParams`，解码返回状态和情境提示。 |
| `story-state.js` · `buildStorySnapshot(...)`、`serializeStories(book)`、`parseStories(text)` | 从状态与 `analysis.paths` 建立快照；导出带格式版本的 JSON；校验并导入节点数组。保留数据/分析版本、矩阵指标、选中与对比学生、注释及证据 ID。 |

共享状态中，`group` 为起点行为，`target` 为具体下一题，`outcome` 为下一题结果，`pattern` 为三题模式，`student/compareStudent` 控制个体高亮，`matrixMetric` 控制矩阵显示。`horizon` 与 `expanded` 控制图形展开，不能用它们改变群体统计。题目筛查门槛只决定哪些题进入榜单，追踪保留当前所选班级的合格起点学生。

### 检查修改

在仓库根目录使用 Node.js 22.7 或以上运行以下三条命令，无须安装 npm 包。

```sh
node verify-case.mjs
node verify-stories.mjs
node verify-story-state.mjs
```

- `verify-case.mjs` 对照独立 Python 导出的 90 条起点/下一题证据，核对学生、分组、后续题与缺失情况。
- `verify-stories.mjs` 对照三题故事证据，核对五班矩阵、90 → 23 → 3、13 → 4/9、逐步覆盖、具体题节点/边及模式分母。
- `verify-story-state.mjs` 检查 URL 与故事 JSON 往返后的群体和证据一致性、四类矩阵指标、单步显示与三题筛选共存、旧版语义，以及版本/格式/数量/大小校验。

浏览器联调沿三个快捷入口检查，再试空群体、重置、点选下一题、比较两名学生、切换模式与展开范围。保存节点后导出 JSON，刷新或交给同学导入，检查人数与题号；从首页进入论文图形页再返回，检查起点行为、下一题与模式条件一致。更改分组、去重、配对或群体语义时，同步更新分析版本、独立证据、测试和界面标注。

**协作提交。** 两人从最新 `main` 分别创建功能分支，提交后向 `main` 开 pull request。涉及共享字段时，在 PR 说明中附上旧值、新值和 61117 案例的检验结果，让负责另一侧的同学复核。
