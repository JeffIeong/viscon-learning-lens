# 项目文档导航

本仓库维护当前的 VisCon Vue + D3 学习分析系统。首次加入项目请先读 [README](../README.md)，安装依赖并运行 `npm run setup:hooks`；使用 Agent 时，让它先读 [AGENTS.md](../AGENTS.md)。

| 资料 | 用途 |
| --- | --- |
| [项目 README](../README.md) | 启动、可选全量数据、图表行为、组件接口和参考来源。 |
| [Agent 协作约定](../AGENTS.md) | 分支开发、改动归属、数据语义、检查、PR 与合并边界。 |
| [开发与交接规范](../CONTRIBUTING.md) | 队友入门、Git 操作、两人分工与验收方式。 |
| [仓库治理状态](repository-governance.md) | 仓库访问权限和实际启用的分支保护。文档约定及本地 hooks 不能替代服务器保护。 |
| [数据契约与设计基线](data-contract.md) | 字段、去重顺序、正确率、领域分类、缺失值和三图联动的当前约定。 |
| [Vue + D3 页面截图](vue-d3-dashboard.png) | 当前界面的浏览器截图，对应联动测试位于 [`tests/e2e/`](../tests/e2e/)。 |

## 代码与数据入口

| 路径 | 作用 |
| --- | --- |
| [`frontend/src/App.vue`](../frontend/src/App.vue) | 页面组合与跨图选择状态。 |
| [`frontend/src/components/`](../frontend/src/components/) | 独立 Vue 图表和控件，D3 只操作各自 SVG。 |
| [`frontend/src/data/`](../frontend/src/data/) | 领域映射、纯聚合函数与数据测试。 |
| [`frontend/src/types/analytics.ts`](../frontend/src/types/analytics.ts) | 共用类型与组件的数据契约。 |
| [`frontend/src/services/dataset.ts`](../frontend/src/services/dataset.ts) | 数据加载、校验与缓存。 |
| [`data/demo.json`](../data/demo.json) | 随仓库提供的五班真实案例。 |
| [`build_data.py`](../build_data.py)、[`scripts/sync-data.mjs`](../scripts/sync-data.mjs) | 导出与同步数据；可选的 `data/full.json` 只在本地保留。 |

修改数据口径时同步更新数据契约、调用方和必要的复算证据；修改界面时更新对应测试和需要变更的截图。文档中报告的发布、审核与验证结果必须以实际状态为准。仓库已公开，可直接浏览和 clone；贡献使用任务分支或 Fork PR，仅由 @JeffIeong 本人审批并合并，Agent 不代为操作。
