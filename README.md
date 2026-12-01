# VisConPJ · 习迹：领域困难地图

2026-12-01 版本先比较**哪些教学领域、哪些班级需要进一步关注**，再展开知识点与具体题目。主页面使用本地 D3 v7、原生 JavaScript 和静态 JSON，不需要后端数据库或 npm 依赖。五班案例含 363 名学生、28,190 条学生–题目首遇记录，克隆后即可探索。

## 启动

需要仓库读取权限和 Python 3。运行以下命令，打开[领域概览首页](http://127.0.0.1:8741/)。终端按 Ctrl+C 关闭服务。D3 和案例数据已随仓库附带，无须先下载原始 CSV。

```sh
git clone https://github.com/JeffIeong/viscon-learning-lens.git
cd viscon-learning-lens
python -m http.server 8741 --bind 127.0.0.1 --directory web
```

![五班真实首遇记录生成的领域与班级热力矩阵，固定比例色阶](docs/domain-heatmap.svg)

上图是调用项目 D3 绘图模块生成的真实数据 SVG，**不是页面截图**。本轮自动化浏览器初始化受系统访问错误阻断，尚未完成真实浏览器视觉验收。

## 从领域定位具体题目

1. 在顶部选择五班案例或本地全量数据，勾选要比较的班级，切换四类行为指标。
2. 默认热力矩阵的行是领域、列是班级；颜色表示该指标的比例。查看分子、分母后，点击领域行或单元格，右侧出现领域摘要，下方出现该领域的题目列表。
3. 点击“展开知识点矩阵”，将行展开为该领域的知识点。选择知识点可以筛选题目；题目列表也支持题号搜索，以及指标记录数、指标比例、参与班级数排序。
4. 点击题号，在侧栏核查各班的分子、分母与行为构成。本轮流程到题目核查为止，后续如何追踪学生与讲述变化，再据领域分析结果讨论。

| 图表与操作 | 编码与统计范围 |
| --- | --- |
| 领域 × 班级热力矩阵 | 同一固定 **0–100%** 色阶。格内显示比例，提示信息给出该格分子、分母；行标题旁的记录数合计全部已选班级。灰色表示没有记录，不能读作 0%。 |
| 知识点 × 班级热力矩阵 | 使用相同四类指标、色阶和分母定义。领域内一条记录可能关联多个知识点，因此知识点行也不能直接相加。 |
| Treemap | **面积表示首遇记录数 n，颜色表示所选指标比例**。默认比较领域，也可查看选中领域内的知识点；聚合全部已选班级，不按当前矩阵分页缩小范围。没有记录的类别不占面积。 |
| 少量记录标记 | 默认 `n < 10` 加虚线或“少量”提示，门槛可调整；保留记录与比例，不据此隐藏领域、知识点或题目。 |
| 具体题目列表与班级明细 | 每题显示指标分子 / 首遇记录数、比例及参与班级数。按班核查同一道题，可帮助辨别领域汇总中的题目构成差异。 |

矩阵每页最多 12 个班级，题目列表每页 8 题；分页只改变可见内容。矩阵和表格在较窄窗口使用局部滚动。图形行与区块支持键盘 Enter / 空格选择，颜色之外保留数字、标签及缺失/少量标记。新版领域页面目前不保存故事节点或完整筛选 URL；`?scope=full` 可直接选择本地全量数据。

## 领域分类与分母

ASSISTments 提供知识点 ID 与名称。上层领域由**本项目人工整理**，版本为 `teaching-domains-v1`，不是数据集的官方教学分类，也不是学习先修关系。

| 项目领域 | 边界示例 |
| --- | --- |
| 数与运算 `number` | 数的表示、顺序、性质及整数、小数、实数运算。 |
| 分数与比例 `fraction` | 分数、百分数、比、比例与变化率，包含比例尺。 |
| 代数与函数 `algebra` | 代数式、方程、不等式、函数、斜率与截距。 |
| 几何 `geometry` | 图形关系、角、全等、相似与变换。 |
| 测量 `measurement` | 单位、读尺、周长、面积、表面积、体积。 |
| 统计与概率 `statistics` | 数据图表、描述统计、计数方法与概率。 |
| 未分类知识点 `unclassified` | 有 ID 但名称缺失、尚未审核的知识点，以及新出现的未知 ID。 |
| 未标注知识点 `missing` | 原记录没有知识点 ID。保留在统计中。 |

映射按 `skill_id` **显式列举**，不从名称子串推断。当前目录的 123 个非空 ID 均有可核对条目，其中 12 个缺少名称的 ID 归入 `unclassified`。完整映射及中英文名称在 [domain-model.js](web/domain-model.js)，页面底部也可查看当前数据出现的官方 ID 与名称。

`n` 的计算顺序是：限定已选班级 → 对每个 **班级 × 学生 × 题目** 取最早 `order_id` → 依据这条记录的完整知识点标签归入领域。同一记录在同一领域内只计一次，跨领域则分别计入。总览学生人数另按 `user_id` 去重，不能把 `n` 称为独立学生人数。领域/知识点的记录数不能相加后当作总记录数，Treemap 面积也不代表互斥的学生份额。

| 颜色指标 | 分子 | 分母 |
| --- | --- | --- |
| 未独立首答正确 `affected` | `correct = 0` | 当前领域、知识点或题目及所选班级的首遇记录 n |
| 先作答且答错 `firstIncorrect` | `correct = 0 && first_action = 0` | 同上 |
| 先请求提示 `hintFirst` | `first_action = 1` | 同上 |
| 先请求分步 `stepsFirst` | `first_action = 2` | 同上 |

五班案例的 28,615 条题级练习，按上述口径得到 **28,190 条首遇记录、363 名学生、6,860 道题**；其中 11,032 条未独立首答正确。分数与比例领域为 **7,329 / 16,966 = 43.2%**。3,046 条首遇记录跨领域归属，因此各领域 n 合计为 33,219，与去重总数不同。班级练习的题目构成不同，领域比例用于定位复查范围，不据此直接给班级能力排名。

## 数据来源与解释范围

一次题级练习以 `order_id` 去重并保留全部知识点标签。当前导出范围固定为 `original=1`、`tutor_mode=tutor`。官方数据提供原始展开版与 corrected collapsed 修正版，本项目已经核对案例所需字段及拆分后的知识点关联。[官方数据与修正版入口](https://sites.google.com/site/assistmentsdata/home/2009-2010-assistment-data/skill-builder-data-2009-2010) · [官方字段说明](https://sites.google.com/site/assistmentsdata/an-explanation-on-how-to-interpret-our-data-sets)

`correct=0` 同时包含首答错误和先求助，必须结合 `first_action` 区分。`hint_count` 与 `attempt_count` 是整题汇总，不能恢复完整题内动作或最终作答结果；`order_id` 只能排序，不能当成日历时间或相等时间间隔。当前数据没有完整题干、提示内容、年级与能力等级。求助后的先后变化不能证明提示带来因果改善，也不能预测改进某题后哪些题必然做得更好。

## 生成全量数据与独立复算

将课程项目的 `skill_builder_data.csv` 放在仓库根目录，执行 `python build_data.py`。也可以从官方数据页下载 corrected collapsed 修正版并指定路径：

```sh
python build_data.py --source "path/to/skill_builder_data_corrected_collapsed.csv"
```

命令生成 `web/data/full.json`。随后在页面选择“全量数据”。导出包含 250 个班、4,214 名学生、275,199 条辅导模式主问题记录；新版按班级–学生–题目取最早记录后为 **271,928 条首遇记录**。原始展开版与修正版生成的案例、全量 JSON 已核对为逐字节一致。重建五班案例时添加 `--demo`。原始 CSV、Word 分工文档和本地全量导出由 Git 忽略。

以下 Python 标准库工具可核查原始字段与前版追踪案例，前两种查询脚本读取课程项目的展开版 CSV：

```sh
python inspect_data.py catalog
python help_paths.py common --min-students 10 --min-share 0.4 --limit 20
python help_paths.py follow 61117 47 --classes 12340 12438 12542 13241 13804
python inspect_data.py event 29077583
python audit_stories.py --output docs/story-evidence.json
```

知识点目录已保存在 [skill-catalog.json](skill-catalog.json)。最后一条命令仅需仓库内的案例 JSON，可重算前版[故事证据](docs/story-evidence.json)。原始 CSV 的 525,534 行包含重复知识点关联，不能直接当作练习次数；去重后有 346,860 个不同 `order_id`。详细核验与文件摘要见[设计对接稿](research-alignment.md)。

## 图形与界面设计依据

新版先用矩阵比较领域和班级，再用 Treemap 补充规模。布局与 D3 编码参考 [D3 官方图库](https://observablehq.com/@d3/gallery)、[The impact of vaccines](https://observablehq.github.io/notebook-kit/ex/d3/impact-of-vaccines) 和 [D3 Treemap](https://observablehq.com/@d3/treemap)。本项目将矩阵轴重新定义为领域/知识点与班级，颜色固定为 0–100% 行为比例，没有照搬原例的时间轴或动态数值范围。

2026-12-01 已按用户要求安装并阅读以下两个 UI skill，使用 Codex 的 `skill-installer` 下载对应 `SKILL.md` 与资源，安装到本机 `~/.codex/skills/`。这是 **Codex skill 安装，不是插件市场注册**；未修改插件配置。同学运行网页不需要安装这些开发辅助工具。

| Skill 与固定来源 | 本轮使用范围 |
| --- | --- |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill/tree/952435f63acece7d2fcb4b4d3c1786c1c43603e0/skills/taste-skill)，`design-taste-frontend` 2.5.1，commit `952435f63acece7d2fcb4b4d3c1786c1c43603e0` | 采用一致的内容边界、字体与控件体系、明确层级和交互反馈。其营销网站式全屏首屏、照片、WebGL 与强制动效不适用于当前分析工作台，未采用，也未声称通过其浏览器完成门槛。 |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill/tree/8dcc92c1970fa40d204dcdcce42bda9862371501/.claude/skills/ui-ux-pro-max)，commit `8dcc92c1970fa40d204dcdcce42bda9862371501` | 用本地搜索核对数据密集仪表板、热力图、下钻、键盘焦点和表格局部滚动。采用数字与颜色并列、可见焦点和低动效；未采用误匹配的销售落地页、滚动动效及无中文覆盖的字体组合。 |

## 前版追踪与故事：保留的历史页面

[前版追踪原型](http://127.0.0.1:8741/explorer.html) 保留 2026-11-30 的 `explorer.html + app.js + style.css` 实现。新版顶部可手动进入；新领域页选题不会自动进入追踪。带 `problem` 的旧首页分享 URL 会转到前版并保留参数；[论文图形页](http://127.0.0.1:8741/figures.html) 也返回前版探索页。

前版以知识点 47、题 61117 为案例，保留三个快捷入口、六个内置故事节点，以及班 × 题矩阵、具体题流图、学生序列和双人对比：

| 快捷入口 | 可复核结果 |
| --- | --- |
| 五班共同卡点 | 61117 共 56/90 人未独立首答正确；五班分别为 7/11、22/39、12/17、7/10、8/13。 |
| 同题后续的 2 / 3 分化 | 起点 90 人 → 先答错且题内请求过提示 23 人 → 下一道合格题为 61103 的 3 人；2 人首答正确、1 人首答错误。 |
| 13 人的成功能否持续 | 清除具体下一题条件，选择上述求提示组中下一题成功的 13 人；4 人后续三题均首答正确，9 人再次未独立首答正确。 |

六个故事节点依次展示共同卡点、23 人求助后续、61103 的 2/3 分化、学生 81896、13 人的三题表现、再次未成功的 9 人。节点为 `step/problemId`，边是同一学生真实相邻合格练习，宽度表示人数。每人取所选班级中的最早起点，后续固定起点班级和知识点，跳过连续同题。缺少后续单列，不推断退出或失败。

三题模式统计使用**模式筛选前**的群体作分母；`horizon=1|3` 只控制流图显示一跳或三跳，底层始终保留最多三道合格后续，单跳显示可与三题模式筛选共存。前版与 `figures.html` 共享最终筛选群体，跨页保留班级、题目、知识点、行为、下一题、结果、模式和学生。

前版可保存、导出和导入故事 JSON，最多 100 个节点、2 MiB。新节点含数据版本、分析版本 `question-paths-v1`、筛选与显示状态、观察文字、学生/练习证据 ID；回放重算并核对证据。旧节点显示兼容说明，不静默套用三题语义。交接时需同时保留对应仓库及数据版本。

前版参考 [PeerLens（CHI 2019）](https://doi.org/10.1145/3290605.3300864) 的同伴路径与 [QLens（TVCG 2021）](https://doi.org/10.1109/TVCG.2020.3030337) 的分步布局、群体转移与个人高亮，并借鉴 COQUITO 的中间群体反馈及 Trrack 的状态恢复思路。PeerLens 代码下载入口核查时返回 404，未找到可核验的 QLens 原系统仓库；这里是依公开图形说明自行编写的 D3 适配，未纳入两篇论文的原应用代码。题内鼠标轨迹与推荐未来路径不在当前数据支持范围。方法映射和原文链接见[历史设计记录](research-alignment.md#文献与实施前对接--2026-11-30)。早期参考图可下载 [PeerLens 式 PNG](docs/figures/peerlens-assistments.png) / [SVG](docs/figures/peerlens-assistments.svg)、[QLens 式 PNG](docs/figures/qlens-assistments.png) / [SVG](docs/figures/qlens-assistments.svg)；它们是固定案例，不随当前选择更新。

## 两人如何交接

| 工作范围 | 本轮主要文件 | 交付内容 |
| --- | --- | --- |
| 数据、分类与指标 | `build_data.py`、`web/model.js`、`web/domain-model.js`、`verify-domains.mjs` | 审核领域边界和显式 skill ID 映射；维护首遇去重、重叠规则、四项指标与版本；提供可复算的逐域、逐知识点、逐题、逐班统计。 |
| 界面、图形与交互 | `web/index.html`、`web/domains.js`、`web/domains.css`、`web/domain-charts.js` | 维护领域/知识点矩阵、Treemap、班级选择、题目搜索与明细；消费统一统计结果，保持色阶与分母一致。 |

分类、数据口径和设计取舍统一维护在 [research-alignment.md](research-alignment.md)。修改领域归属须同时更新 `DOMAIN_VERSION`、独立核对值与页面说明。前版的 `analysis.js`、`question-views.js`、`story-state.js`、`figures.js`、`path-views.js` 和 `paper-drawings.js` 保留独立职责，领域页不调用旧追踪分析。

### 当前模块接口

静态数据结构为 `schema, scope, version, columns, skillNames, rows`，每行紧凑字段为 `order, classId, student, problem, correct, action, hints, attempts, skills[]`。以下均为浏览器内模块函数，无须新建 HTTP API。

| 模块 / 接口 | 输入与输出 |
| --- | --- |
| `model.js` · `indexData(data)` | 解码静态行，建立事件、班级、知识点与学生历史索引，供新旧页面共用。 |
| `domain-model.js` · `DOMAIN_DEFINITIONS / SKILL_DEFINITIONS / skillInfo(index, id)` | 显式领域定义、技能中英文名及归属；未知 ID 回退未分类，缺 ID 回退未标注。 |
| `aggregateDomains(index, classes)` | 返回 `version/dataVersion/classes/totals/domains/domainById`。每行含 `n/counts/studentN/problemN/skillN/classN/cells`，`cells` 为班级 ID → 同口径计数的 Map。`totals` 另含源记录数、跨域/多技能/缺标签记录数及领域归属数。 |
| `getDomainDetail(index, classes, domainId, {metric, sort})` | 返回领域行、知识点 `skills`、题目 `questions`，各行增加 `k/rate`。题目保留完整 `skillIds` 和本领域 `domainSkillIds`；无记录的比例为 null。模块排序支持 `rate/count/students/problem`，页面另外实现参与班级数排序。 |
| `domain-charts.js` · `drawDomainMatrix(container, options)` / `drawDomainTreemap(container, options)` | 接收 `{rows, classes, metric, minN, selectedId, onSelect}`。两者消费相同统计；矩阵以 `classes` 指定可见列，Treemap 使用行总量。点击通过 `onSelect(id)` 返回状态层。 |
| `colorForRate(rate)` | 共用固定 0–100% 顺序色阶；null / 无效值映射为无记录色，供图形、条形与图例使用。 |

`domains.js` 持有 `classes/metric/view/domain/level/skill/minN/query/sort/page/classPage/question` 状态；班级变化重算统计，显示分页不改变分析范围。`scope` 为 `demo/full`，`minN` 仅标记少量记录。旧追踪接口 `buildAnalysis`、URL 编解码和故事快照接口继续服务历史页面，详见设计对接稿的 2026-11-30 记录。

### 检查修改

在仓库根目录使用 Node.js 22.7 或以上运行四条检查，无须 npm 安装：

```sh
node verify-domains.mjs
node verify-case.mjs
node verify-stories.mjs
node verify-story-state.mjs
```

- `verify-domains.mjs` 核对 123 个显式技能 ID、首遇去重、四项分子分母、领域/知识点/题目汇总、同域去重与跨域重计、未知/缺失标签、空班级范围及缓存；存在本地全量文件时同时验证 271,928 条首遇记录。
- `verify-case.mjs` 对照独立 Python 证据，核对前版 90 人起点/下一题、行为分组与缺失情况。
- `verify-stories.mjs` 核对前版五班题目矩阵、90 → 23 → 3、13 → 4/9、具体题节点/边、覆盖与模式分母。
- `verify-story-state.mjs` 检查前版 URL 和故事 JSON 往返、证据一致、四种矩阵指标、单跳显示与三题模式共存、旧版语义及版本/格式/数量/大小校验。

新版浏览器联调应覆盖：四指标切换、班级选择/清空/重置、领域和知识点下钻、Treemap 切换、低样本标记、题目搜索/分页/逐班核查、全量矩阵班级分页、键盘与窄窗口。DOM 交互检查与数据回归不能代替真实浏览器中的文字裁切、布局和焦点检查。本轮浏览器视觉验收尚未完成，也未进行教师用户研究。

本轮四条回归均通过。真实模块的模拟 DOM 检查覆盖主流程、250 班分页、零记录知识点保留及键盘选择；色阶文字对比度最低 4.593:1。导出图形另有 [PNG 预览](docs/domain-heatmap.png)，已完成静态目视检查。

两人从最新 `main` 分别创建功能分支，向 `main` 开 pull request。涉及分类或共享指标时，在 PR 中附上前后口径和领域回归结果，让负责另一侧的同学复核；进入新的学生追踪设计前，先共同确定要回答的故事、后续配对与分母。
