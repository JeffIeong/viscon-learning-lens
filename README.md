# VisConPJ · 学生练习与求助行为可视分析

教师从多个班级共同遇到困难的一道题出发，沿同一批学生的记录，查看他们在请求提示、分步求助或再次尝试后，在哪些后续题上首答正确。网页使用本地 D3 v7、原生 JavaScript 和静态 JSON。仓库内含五个班、363 名学生、28,615 条辅导模式主问题记录，克隆后即可探索。

## 启动

需要有仓库读取权限和 Python 3。运行以下命令，打开 [本地系统](http://127.0.0.1:8741/)。终端按 Ctrl+C 关闭服务。D3 已随仓库附带，首次启动也无需安装 npm 包或下载原始数据。

```sh
git clone https://github.com/JeffIeong/viscon-learning-lens.git
cd viscon-learning-lens
python -m http.server 8741 --bind 127.0.0.1 --directory web
```

![五班案例的跨班困难比较和求助后续视图](docs/explorer.png)

## 从一个真实案例开始

在网页右上角点击 **故事回放**，用“下一步”和“定位对应视图”走完四个节点。也可以在首页搜索题号 61117，选择“先答错，随后求提示”，再点击后续题 61103。可逐人核对的机器可读结果在 [61117 案例](story-61117.json) 中。

| 想检查什么 | 在哪里找 | 预期结果 |
| --- | --- | --- |
| 先答错并请求过提示的学生，后来怎么样？ | `groups` 中的 `incorrectThenHint` | 23 人都有后续记录，13 人在下一道同知识点异题首答正确 |
| 具体在哪道题上？ | 在 `targets` 中找上述分组和 `problemId="61103"` | 3 人做了这道后续题，其中 2 人首答正确 |
| 怎样核对个人记录？ | 在 `evidence` 中找这 3 人的起点和后续 `order_id` | 79481、80228 后续首答正确，81896 后续仍首答错误 |

“后续”取当前学生在起点所在班级、同一知识点上的下一道异题，只比较辅导模式下的主问题。缺少后续记录的人单独计数。故事文字可描述观察到的先后变化，解释提示效果还需要可比的干预数据。

**自由探索。** 调整班级、知识点、最低参与人数或困难比例。多班模式至少两个班达到门槛才列入榜单，单班选择会切换为单班困难题。榜单先按达标班数排序，再按达标班内去重的受影响人数排序。右侧比较包括所选范围中有记录和没有记录的班级。多知识点题可以选择后续配对使用的技能。缺少技能标签的题仍可查起点记录。

**保存自己的讲解。** 选择班级、题目、行为、后续题和学生后，点击“保存故事节点”并填写观察。下次在同一浏览器、同一本地地址的“故事回放”中选择“我的节点”，可恢复筛选和学生记录。内置故事可供两位同学共同演示。自建节点存在当前浏览器的 localStorage，节点保存的数据版本必须与回放版本一致。

## 两篇论文怎样落实在图形与交互中

在系统顶部点击 **论文图形**，可将当前题目、知识点、班级和学生带入两幅独立图。也可以直接打开[图形页](http://127.0.0.1:8741/figures.html)查看题 61117 与学生 81896 的案例。每幅图都可单独下载 SVG 或双倍分辨率 PNG。D3 绘图函数和练习配对见 [paper-drawings.js](web/paper-drawings.js)。

| 图 | 本项目的实现与数据 | 案例下载 | 原论文 |
| --- | --- | --- | --- |
| PeerLens 式同伴学习路径 | 点击历史题齿切换同题同伴雷达图与题目档案。上齿为同伴分布，下齿为个人表现；右侧分支取其他学生从共同起点出发实际遇到的前三道后续题，按人数排序，同人数按题号排序。 | [PNG](docs/figures/peerlens-assistments.png) · [SVG](docs/figures/peerlens-assistments.svg) | [作者稿图 4](https://www.xiameng.org/2019_CHI_PeerLens.pdf#page=6) |
| QLens 式多步学习行为转移 | 每名学生从起点向后追踪三道题，每次选同班、同技能、不同于前一题的下一条记录。灰带宽度表示人数，红线为所选学生的实际路径。点击节点可查看该步各项行为的比例。下方均值仅计该步有记录的学生。 | [PNG](docs/figures/qlens-assistments.png) · [SVG](docs/figures/qlens-assistments.svg) | [作者稿图 5–6](https://arxiv.org/pdf/2009.12833#page=5) |

[查看实际界面中的转移流图和同伴齿形路径](docs/paths.png)

| 参考设计 | 本系统的 D3 实现 | 可检验的操作 |
| --- | --- | --- |
| PeerLens，图 4(a) 的历史路径拉链 | 每个题齿对应当前学生的一次真实练习；上排是同题其他学生首次遇题的起点行为，下排是个人表现。拉动滑块，从各题最常见的行为展开为完整的堆叠分布。可以在本班同伴和所有已选班级的同伴间切换。 | 选择学生 80228，展开同伴分布，点击题齿即可核对题号、人数、个人提交数、提示数和记录 ID。 |
| QLens，图 1(b)、图 5 的群体转移与个体高亮 | 将题级记录聚合为起点行为到后续首答结果的转移。每人只进入一条流带，宽度按人数线性编码。“无可配对记录”单列，选中学生所经过的路径描边。 | 在 61117 上点击“先答错，随后求提示 → 后续首答正确”，得到 13 人。再选 61103 得 2 人，切到“后续仍未成功”可看第 3 人。 |

视图源码在 [path-views.js](web/path-views.js)。作者团队的 PeerLens 项目页提供了代码入口，核查时该压缩包返回 HTTP 404；在可核验的 QLens 作者与发表页面未找到原系统的源代码。本项目根据公开图形说明独立实现。PeerLens 原文中的未来推荐路径和 QLens 原文的题内鼠标轨迹需要不同数据。这里的路径来自 ASSISTments 已观测到的练习。[PeerLens 论文](https://doi.org/10.1145/3290605.3300864) · [作者项目页](https://leishidata.com/leishi/projects/PeerLens/index.htm) · [QLens 论文](https://doi.org/10.1109/TVCG.2020.3030337) · [IEEE VIS 的视图说明](https://virtual.ieeevis.org/year/2020/paper_f-vast-1234.html)

联动实现亦参考第一作者另行公开的多视图示例，View1 更新选择、View2 监听更新并重绘。本系统通过浏览器事件 `lens-select` 把流带、题齿的选择送回共享状态，所有视图和故事使用同一组条件。两篇论文原应用的代码均未纳入本仓库。[作者模板 View1](https://github.com/xiameng552180/multi-view-flask-vue-template/blob/53cd642a65e0ca3c1fb17d72d404b8d00216dfd3/client/src/components/View1.vue) · [View2](https://github.com/xiameng552180/multi-view-flask-vue-template/blob/53cd642a65e0ca3c1fb17d72d404b8d00216dfd3/client/src/components/View2.vue)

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

**故事驱动的设计讨论。** 五张故事卡、真实结局与下一版视图建议统一放在[设计对接稿的故事草案](research-alignment.md#故事驱动的设计草案--2026-11-30)。已核验的例子包括「下一题成功的 13 人中，4 人在后续三题均首答正确、9 人再次未成功」。这些新交互目前属于设计草案。运行 `python audit_stories.py --output docs/story-evidence.json` 可以从仓库自带案例重算[故事证据](docs/story-evidence.json)，无须原始 CSV。

**实现前的方法对接。** [VIS/TVCG 文献与接口草案](research-alignment.md#文献与实施前对接--2026-11-30)列出 QLens、DecisionFlow、COQUITO 等方法的适配条件，明确第一版的数据字段、图表编码、模块接口与真实案例验收。新方案处于讨论阶段，实施时还需修复图形页没有继承起点行为和后续题筛选的问题。

| 工作范围 | 主要文件 | 交给另一位同学的内容 |
| --- | --- | --- |
| 数据与指标 | `inspect_data.py`、`help_paths.py`、`build_data.py`、`web/model.js` | 维护源字段、去重、筛查和后续配对。用相同筛选条件给出分子分母和可复算的学生记录 ID。 |
| 可视化与叙事 | `web/index.html`、`web/style.css`、`web/app.js`、`web/path-views.js` | 维护 D3 图形、控件、共享选择和故事节点。视图消费 model 的输出，字段解释与图例同步更新。 |

双方联调时用上表的 61117 案例沿同一条路径核对。修改分组、去重方式或后续观察窗口时，在同一次变更里更新数据脚本、受影响的样例和界面标注，便于另一位同学复现差异。

**数据接口。** `build_data.py` 输出 `schema, scope, version, columns, skillNames, rows`。`columns` 明示每一行中顺序 ID、班级、学生、题目、正确性、首个动作、提示数、提交数和技能 ID 数组的位置。`indexData` 将行解码为命名字段并索引学生历史。`overview` 与 `rankProblems` 提供班级分母和跨班排名。`trace` 返回逐生的起点 `a`、后续 `next`（可能为 null）和分组 `group`。阈值改变题目入选条件，后续追踪保留当前所选班级中的学生。

**检查修改。** 在仓库根目录使用 Node.js 22.7 或以上运行 `node verify-case.mjs`。脚本对照独立 Python 导出的 90 条证据，逐个核对学生、两次记录、无后续情况、分组和后续题人数。浏览器联调再试三步：筛选到无结果后重置；从 61103 切换两种学生结局；保存带注释的节点、刷新并回放。检查数据口径与研究依据可读[设计对接稿](research-alignment.md)。

**协作提交。** 两人从最新 `main` 分别创建功能分支，提交后向 `main` 开 pull request。涉及共享字段时，在 PR 说明中附上旧值、新值和 61117 案例的检验结果，让负责另一侧的同学复核。
