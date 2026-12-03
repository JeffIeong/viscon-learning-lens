# 仓库治理

仓库：[JeffIeong/viscon-learning-lens](https://github.com/JeffIeong/viscon-learning-lens)。当前版本只维护 Vue + D3 系统；旧原型从工作树移除，历史提交保留，不重写 Git 历史。

## 访问与协作

仓库已由负责人设为 **public**，可直接分享链接、浏览和 clone，无需邀请。公开不等于拥有写入或合并权限。没有正式仓库写入权限的同学使用 Fork → 任务分支 → PR；已获写入权限的同学也须走任务分支和 PR。每人使用自己的账号，不共享 token。

入口文档是 README、CONTRIBUTING 和 AGENTS。新增功能先在任务分支实现、自查并交给 **@JeffIeong 核对效果，等他明确通知后才提 PR**；不提前创建 Draft PR 或重新打开已关闭的 PR。`main` 为可运行的主线。**仅由 @JeffIeong 本人审批并执行 Squash and merge，不要求另一位同学批准。** 合并后自动删除正式仓库的任务远端分支。Agent 不执行 merge 或开启 auto-merge。

## 三层约束

| 层 | 内容 | 边界 |
| --- | --- | --- |
| Agent 规范 | AGENTS.md 规定分支、暂存、审查、授权与合并流程 | Agent 必须读取；不能替代服务器规则 |
| 本地 Git hooks | `npm run setup:hooks` 安装提交/推送检查；禁止 main 提交和任何本地引用直推 main | 每个 clone/worktree 需安装；不得绕过 |
| GitHub 规则 | Protect main ruleset，PR、CI、对话解决、禁止强推/删除、线性历史 | 实际启用状态以 GitHub 页面/API 为准 |

[Protect main 规则](https://github.com/JeffIeong/viscon-learning-lens/rules/28483016) 的正式协作要求：

- 只能经 PR 更新 `main`，审查讨论需解决。
- 当前提交的 **frontend** 和 **repository-policy** 检查成功，分支保持与 `main` 同步。
- 不允许强推、删除 `main`、非线性主线或管理员/Agent bypass。
- 仅允许 squash merge；不以任务授权冒充 GitHub approving review。

GitHub 硬性 approving review 数量保持 **0**，不增加必须由其他账号批准的门槛。GitHub 不允许 PR 作者批准自己的 PR；负责人用自己账号提交时，应本人审阅后直接点击合并，不需要找第二人批准。其他人提交的 PR 同样只由 @JeffIeong 本人作最终审批和合并决定。

“仅负责人审批/合并”是协作约定，当前 ruleset 没有将合并者身份锁定为单一账号；不要将本文宣称为服务端身份限制。公开贡献可使用 Fork，无需因此给其他人正式仓库的写入权限。Agent 不擅自新增审批人、启用额外批准门槛、授予写入权限或更改可见性；也不为合并临时降低或关闭 CI、PR 等现有保护。

## 检查与维护

`frontend` 运行格式、类型、lint、数据测试、生产构建及 Chromium 交互验证。`repository-policy` 校验分支命名、必需规范文件、禁止提交的本地/旧原型产物，并测试 Git 防误操作逻辑。CI 使用只读仓库权限，不以 `pull_request_target` 执行外来代码。

维护者在更改必需检查名称前，先同步 workflow、ruleset 和文档；未报告的检查不能视作通过。贡献者从任务分支或 Fork 提出变更，Agent 完成实现、自查后先交接分支、效果和验证结果；@JeffIeong 明确通知后才提 PR，并由本人最终审批和合并。其他人的建议可作参考，不作为额外批准门槛。先核对再提 PR 是协作约定，未配置为 GitHub 服务端限制。
