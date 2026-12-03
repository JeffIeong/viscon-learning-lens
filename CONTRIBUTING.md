# 开发与交接规范

本仓库当前版本只承载 VisCon 的 Vue + D3 系统及其数据导出、测试和文档。界面位于 `frontend/`，数据源位于 `data/`；旧原型已移除，仅可从 Git 历史追溯。使用 Agent 时，请让它先读根目录 [AGENTS.md](AGENTS.md)。

## 加入与安装

需要 Node.js 22.12+、npm 10+ 和 Git。本仓库为 public，浏览和 clone 无需邀请；向正式仓库写入仍需权限。每位同学与 Agent 使用自己的账号，不共享 token。没有写入权限时使用下方 Fork 流程。实际约定见 [repository-governance.md](docs/repository-governance.md)。

```sh
git clone https://github.com/JeffIeong/viscon-learning-lens.git
cd viscon-learning-lens
npm ci
npm run setup:hooks
npm run dev
```

新 clone/worktree 必须运行 `npm run setup:hooks`，启用 `.githooks` 的提交与推送保护。不要绕过 hooks。依赖版本由 `package-lock.json` 固定，不为修复自己的环境随意更新依赖。案例数据随仓库提供；全量数据按 README 本地导出，不提交到 GitHub。

## 分支、提交与 PR

一项任务一个分支、一项 PR 一个明确目标。分支前缀使用 `feat/`、`fix/`、`docs/`、`chore/`、`refactor/` 或 `test/`，例如 `feat/domain-tooltip`。`main` 只接受完成审查的 PR 合并，禁止在其上直接开发、提交或 push。

开始前检查 `git status --short --branch` 和已有 diff。以下新分支命令适用于干净工作区：

```sh
git fetch origin --prune
git switch -c feat/domain-tooltip origin/main
```

没有正式仓库写入权限时，先在 GitHub Fork 到自己的账号，再 clone 个人 Fork。将 `YOUR_ACCOUNT` 替换为自己的账号：

```sh
git clone https://github.com/YOUR_ACCOUNT/viscon-learning-lens.git
cd viscon-learning-lens
git remote add upstream https://github.com/JeffIeong/viscon-learning-lens.git
git fetch upstream
git switch -c feat/domain-tooltip upstream/main
npm ci
npm run setup:hooks
```

此时 `origin` 指向个人 Fork，`upstream` 指向正式仓库。向 `origin` 推送任务分支，PR 的 base 选 **JeffIeong/viscon-learning-lens:main**，不要把个人 Fork 的 `main` 当成提交目标。

如果已有当前任务的未提交改动，先确认归属并保留到任务分支；不要用 reset、clean 或覆盖文件来“清理”。优先继续已有的合适分支，不重复创建。多人/多 Agent 不共用一个开发分支，尽量明确文件负责范围。

完成后检查 diff、按文件暂存并审核暂存内容：

```sh
git diff --check
git diff
git add frontend/src/components/QuestionHeatmap.vue
git diff --cached
git commit -m "feat: show question details in the heatmap"
git push -u origin feat/domain-tooltip
```

上例路径与分支名需替换为本任务实际内容。禁止盲目暂存所有文件。提交说明使用 `feat:`、`fix:`、`docs:`、`chore:`、`refactor:` 或 `test:` 加简短变化描述；中文或英文均可。

推送后先将分支链接、运行效果和验证结果交给 **@JeffIeong 核对**，保留在任务分支，不立即提 PR。只有他明确通知可以提 PR 后，才在 GitHub 创建指向 `main` 的 PR；Draft PR 和重新打开已关闭的 PR 也需要这一步明确指示。“实现功能”“完成交付”或认可页面效果均不自动授权提 PR。

获准提 PR 后，按模板写明：解决的问题、最终行为、关联 Issue、数据或接口变化、实际检查结果。UI 变化附浏览器截图。

需要同步主线时，在干净的任务分支执行：

```sh
git fetch origin
git merge origin/main
```

Fork 场景改用 `git fetch upstream` 和 `git merge upstream/main`。

处理冲突时保留双方意图并重新检查；有接口冲突则找负责同学协调。不要 rebase 已共享分支或 force push。不要擅自丢弃其他人的未提交改动、stash 或未合并分支。

## 审查与合并

合并审批人只有 **@JeffIeong 本人**，不要求另一位同学批准或双方相互审批。贡献者完成自查、处理意见后交由负责人审阅。当前 PR 提交仍须通过 `frontend`、`repository-policy` 两项 CI，并满足对话解决和分支保护要求。不要用旧提交的成功检查替代最新提交验证。

**@JeffIeong 本人审批后亲自点击 Squash and merge。** Agent 只创建/更新 PR，不执行 merge 或开启 auto-merge；“实现功能”“整理仓库”“完成交付”不代表获得合并授权。即使 Agent 使用负责人的凭证，也不能代替本人审批/合并。不得伪造 GitHub approving review 或冒充其他账号。

禁止直推 `main`、`--no-verify`、禁用 hooks、关闭失败检查、管理员 bypass、force push 或临时削弱保护。服务器保护是否可用及已启用哪些条件，以 [治理状态记录](docs/repository-governance.md) 为准；文档和本地 hooks 本身不能替代服务器保护。

确认合并完成后再删除对应任务分支，更新本地主线；不要删除尚未合并的工作。任务交接先给分支/提交链接，获准提 PR 后再给 PR 链接，同时列出通过的检查和未完成项，区分“本地已完成”“已推送待核对”“已提 PR”“已合并”。

## 工程结构与数据口径

1. `frontend/src/services/` 负责输入输出与校验，`frontend/src/data/` 负责纯计算，`frontend/src/types/` 负责公共契约。
2. 每个图表独立 Vue SFC，使用 `<script setup lang="ts">`。Vue 管理状态，D3 只操作本组件内部 SVG。
3. typed props 输入、emit 输出，`frontend/src/App.vue` 统一管理跨图状态；不得跨组件查询 DOM 作为通信方式。
4. 新指标必须明确样本范围、去重单位、分子、分母和缺失语义，再添加有意义的测试。高亮不暗中改变题目统计分母。
5. `correct=0` 包含先求助，不应全部解释为先答错。缺失正确率使用 `null`，不能补零；项目领域映射不是官方能力或先修关系。
6. 公共类型与领域映射只保留一份。改动前在任务讨论或已有 Issue 中写明调用方与合作同学受影响范围，同时更新接口、组件、文档和必要测试；获准提 PR 后将这些信息纳入描述。

组件名 PascalCase，变量与函数 camelCase；样式优先 scoped，公共变量位于 `frontend/src/styles.css`。卸载时清理 ResizeObserver、事件和监听器。保留图表轴、图例、分母与键盘操作；拖动重排提供按钮替代。

提交 lockfile、源码、必要文档与案例数据；不提交 `node_modules`、`dist`、生成数据目录、原始全量 CSV、全量 JSON、环境变量或凭证。缺少题干/提示内容时，只报告可观察行为，不添加未经验证的掌握状态或因果效果。

## 验证要求

代码改动在安装依赖后运行：

```sh
npm run format:check
npm run check:repo
npm run check
npx playwright install chromium
npm run test:e2e
git diff --check
```

`npm run check` 包含类型、lint、数据测试与生产构建。涉及图表/交互须检查真实题目联动、框选与重排、缺失、空筛选、零错误题及窄屏；全量数据可用时再验证全量，不冒称 CI 测过未提供的本地数据。统计口径改动须独立复算，不能只让测试复述实现。

仅文档变更核对链接、命令、格式和 diff，无须重复跑无关浏览器测试，但仍须通过该 PR 实际配置的 CI。未运行或无法运行的检查写明原因，不能标记为通过；失败应修复原因，不能删掉检查来合并。

## 两人分工

| 范围 | 文件 | 交接证据 |
| --- | --- | --- |
| 数据同学 | `build_data.py`、`frontend/src/data/`、`frontend/src/types/`、`frontend/src/services/` | 数据版本、字段、去重口径、真实案例分子分母、单元测试 |
| 界面同学 | `frontend/src/components/`、`frontend/src/App.vue`、`frontend/src/styles.css`、`tests/e2e/` | props/emits、联动与空态、键盘操作、浏览器截图 |
| 共同审查 | 公共类型、数据口径、依赖、CI 和 Git 规范 | 影响范围、兼容性、验证结果与 PR review |

在 Issue 中认领任务并说明负责文件。公共接口变更先写清变化，避免双方同时维护不兼容版本；合并后通知对方对应 PR，后续任务从更新后的主线继续。
