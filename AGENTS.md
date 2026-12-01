# Agent 协作约定

本文件约束本仓库内的人机协作。先读 [README.md](README.md)、[CONTRIBUTING.md](CONTRIBUTING.md) 和 [仓库治理状态](docs/repository-governance.md)。只报告实际执行和验证的结果。

## 开始任务

1. 检查 `git status --short --branch`、当前分支、远端及已有 diff，识别自己、用户和其他 Agent 的工作。
2. 一项任务使用一个分支：`feat/`、`fix/`、`docs/`、`chore/`、`refactor/` 或 `test/`。优先继续适合当前任务的已有分支；新任务从更新后的 `origin/main` 创建分支。
3. **不得在 `main` 上提交或直接推送 `main`。** 若当前任务改动尚在 `main` 工作区，保留改动并先移至任务分支；不要为切分支丢弃内容。
4. 每次新 clone/worktree 安装依赖后，执行 `npm ci` 和 **`npm run setup:hooks`**。检查 `git config --get core.hooksPath` 指向 `.githooks`。本地 hooks 是误操作防护，实际服务器保护以治理状态文档为准。
5. 不覆盖别人的工作。不擅自执行 `reset --hard`、`clean -fd`、丢弃 stash、删除未合并分支或改写共享历史。只有影响当前任务且无法安全解决的冲突才需要找维护者协调。

## 开发与检查

- `frontend/src/services/` 负责输入输出，`frontend/src/data/` 负责纯计算，`frontend/src/types/` 是唯一公共数据契约。
- 每个图表独立 Vue SFC；Vue 管理状态，D3 只管理该组件的 SVG。组件通过 typed props/emits 通信，跨图状态集中在 `frontend/src/App.vue`。
- 改共享类型、字段或领域映射时，先明确受影响组件和合作同学的工作；同时更新调用方、数据口径、文档及必要测试。不要另建一份同义接口。
- 统计必须说明范围、去重单位、分子、分母及缺失值。`correct=0` 包含先求助；缺失正确率为 `null`，不可补零；高亮或刷选不暗中改变题目统计分母。
- 图表或交互改动须检查真实题目联动、空态、缺失值、键盘操作和窄屏。数据逻辑改动须独立复算案例。仅文档改动检查路径、命令、diff 和对应 CI，无须无关地重跑浏览器测试。
- 提交前至少检查 `git diff --check`；代码改动按 CONTRIBUTING 执行格式、类型、lint、测试和构建。不能删除断言、降低检查或伪造输出以获得绿色结果。

## 提交、PR 与合并

1. 查看 `git diff` 和未跟踪文件；按明确路径 `git add <paths>`，再检查 `git diff --cached`。不把其他人的未完成工作、原始全量数据、凭证、构建产物或无关文件带入提交。
2. 提交说明解释实际变化。一项 PR 聚焦一个可审查的目标；push 任务分支并创建指向 `main` 的 PR。不要将本地完成描述为已经发布到 GitHub。
3. PR 写清最终行为、数据/接口影响和实际验证证据；UI 变化附截图。处理 review 意见并完成改动审查后再合并，常规双人协作由另一位同学审核。
4. 合并前确认当前 PR 提交的 **`frontend` 与 `repository-policy`** 检查成功、冲突已解决，且满足 GitHub 当前配置的所有审核和保护要求。旧提交的绿色检查不能替代新提交的检查。
5. **Agent 默认只创建/更新 PR，不执行 merge，也不启用 auto-merge。合并由维护者本人审核并操作。** “实现功能”“整理仓库”“完成交付”均不构成合并授权；只有维护者后续针对具体 PR 明确改变这项约定，才可在实际保护条件全部满足后代为合并。不得伪造 GitHub approving review 或冒充其他账号。
6. **禁止通过 `--no-verify`、禁用 hooks、修改/关闭 CI、管理员 bypass、force push 或临时削弱保护来完成提交/合并。** 不对共享分支 rebase 或 force push；同步默认使用 `git merge origin/main`。
7. 确认 PR 已合并后才清理对应任务分支。最终交接给出 PR/提交链接、实际检查结果、未完成项；不得宣称尚未启用的服务器保护已生效。

## 资料与访问

- 不提交本地原始 CSV、`data/full.json`、`frontend/public/data/`、`.env*`、token 或个人凭证。可提交受版本管理的案例数据、源码、lockfile 和必要文档。
- 仓库当前版本只保留 Vue + D3 系统，入口为 `frontend/`，数据源为 `data/`。旧原型仅在 Git 历史中；不要把已移除的旧入口或其他课程项目重新混入主线。
- 若仓库为私有，队友及其 Agent 必须使用获授权的账号访问；分享链接不会自动授予权限。不要共享维护者 token，亦不要自行公开仓库或添加未知协作者。
