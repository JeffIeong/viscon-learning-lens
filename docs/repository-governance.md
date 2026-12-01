# 仓库治理

仓库：[JeffIeong/viscon-learning-lens](https://github.com/JeffIeong/viscon-learning-lens)。当前版本只维护 Vue + D3 系统；旧原型从工作树移除，历史提交保留，不重写 Git 历史。

## 访问与协作

仓库保持 **private**。队友需要维护者在 [Collaborators 设置](https://github.com/JeffIeong/viscon-learning-lens/settings/access) 邀请其真实 GitHub 账号，并接受邀请后才可访问。每人及其 Agent 使用自己的账号；不要共享 token，不因分享链接自行改为 public。

入口文档是 README、CONTRIBUTING 和 AGENTS。新增功能用任务分支和 PR；`main` 为可运行的主线。仅允许 Squash and merge，合并后自动删除任务远端分支。Agent 只交付 PR，不执行 merge 或开启 auto-merge；维护者本人审核并合并。

## 三层约束

| 层 | 内容 | 边界 |
| --- | --- | --- |
| Agent 规范 | AGENTS.md 规定分支、暂存、审查、授权与合并流程 | Agent 必须读取；不能替代服务器规则 |
| 本地 Git hooks | `npm run setup:hooks` 安装提交/推送检查；禁止 main 提交和任何本地引用直推 main | 每个 clone/worktree 需安装；不得绕过 |
| GitHub 规则 | Protect main ruleset，PR、审核、CI、禁止强推/删除、线性历史 | 实际启用状态以 GitHub 页面/API 为准 |

[Protect main 规则](https://github.com/JeffIeong/viscon-learning-lens/rules/28483016) 的正式协作要求：

- 只能经 PR 更新 `main`，审查讨论需解决。
- 当前提交的 **frontend** 和 **repository-policy** 检查成功，分支保持与 `main` 同步。
- 不允许强推、删除 `main`、非线性主线或管理员/Agent bypass。
- 仅允许 squash merge；不以任务授权冒充 GitHub approving review。

当前硬性 approving review 数量为 **0**：本次 PR 由维护者自己的账号创建，GitHub 不允许作者批准自己的 PR，设置 1 会阻止维护者独立完成本次交接。审核和最终点击合并仍由维护者负责；Agent 不可自行合并。这一人工交接约定由 AGENTS 规定，不是 GitHub 的“仅维护者可点合并”权限限制。

队友加入后，维护者可将 required approving reviews 调为 1，再同步本文；届时双方相互审核，不得伪造或绕过批准。不得为后续合并临时降低或关闭已启用的保护。如果 GitHub 计划或权限阻止启用，应明确报告并保留本地保护；不能将文档中的约定宣称为服务器已强制执行。

## 检查与维护

`frontend` 运行格式、类型、lint、数据测试、生产构建及 Chromium 交互验证。`repository-policy` 校验分支命名、必需规范文件、禁止提交的本地/旧原型产物，并测试 Git 防误操作逻辑。CI 使用只读仓库权限，不以 `pull_request_target` 执行外来代码。

维护者在更改必需检查名称前，先同步 workflow、ruleset 和文档；未报告的检查不能视作通过。队友从新分支提出变更，另一位同学审核；Agent 仅可在维护者授权且所有实际保护条件满足后合并。通常让维护者在 GitHub 完成 Squash and merge。
