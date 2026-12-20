# Mneme 错题库（Obsidian 插件）

[![GitHub Release](https://img.shields.io/github/v/release/tianyaxiang/obsidian-mneme?style=flat-square)](https://github.com/tianyaxiang/obsidian-mneme/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tianyaxiang/obsidian-mneme/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tianyaxiang/obsidian-mneme/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Obsidian](https://img.shields.io/badge/Obsidian-%3E%3D1.7.2-7C3AED?style=flat-square)](https://obsidian.md)
[![Platform](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-2ea44f?style=flat-square)](#平台说明)

[English Documentation](README.md)

**Mneme 错题库** 是一款面向初高中学习的 Obsidian 开源错题管理插件，完整覆盖 **拍照录入 → 错因归类 → 艾宾浩斯间隔复习 → 智能组卷打印 → 批改回填 → 学情报告** 全流程。

所有错题均以普通 Markdown 笔记与 YAML Frontmatter 存储，数据随笔记库同步，无格式锁定，卸载插件后笔记依然完整可读，也可直接用 Obsidian Bases、Dataview 自由查询。

---

## 核心功能

### 1. 错题收集与管理

- **一题一笔记**：存放在 `错题库/<学科>/`（开启多学生后为 `错题库/<学生>/<学科>/`），包含固定小节 `## 题目`、`## 我的错解`、`## 正确答案`、`## 解析`、`## 反思`，题目照片可直接粘贴至「题目」小节。
- **批量拍照录入**：考完试一次选择或拖入多张错题照片，共用学科、来源等信息，自动为每张照片生成一道错题。
- **错题卡片**：笔记顶部的 ` ```mneme``` ` 代码块实时展示复习状态、下次复习日期、最近 10 次结果（✓ / ~ / ✗），并提供「复习这题 / 编辑信息 / 同类错题」快捷入口。
- **高效筛选与批量操作**：支持按学科、年级、题型、错因、考试筛选；支持多种排序（最新录入、最先到期、反复出错、难度）与即时搜索；支持批量编辑（追加知识点、错因）、标记已掌握、重置复习、移入回收站。
- **多学生模式**：支持在设置中添加多个学生（如多位孩子），错题库、复习队列、组卷姓名、学情报告与状态栏均按当前学生自动隔离，随时一键切换。

### 2. 艾宾浩斯间隔复习与举一反三

- **科学间隔调度**：默认复习间隔 `1、2、4、7、15、30` 天。「还是不会」重置进度，「有点模糊」半个间隔后重练，「完全掌握」进入下一阶段，全部通过即标记为已掌握。
- **举一反三**：基于共同知识点、章节与题型自动推荐同类错题；列表支持一键选中相似题，复习与组卷时可联动追加同类题。
- **桌面端状态栏提醒**：状态栏实时显示 `错题待复习 N`，点击即可开始今日复习。

### 3. 智能组卷、打印与批改回填

- **手动与智能组卷**：支持手动勾选，或按学科、年级、题型、知识点筛选并按策略（到期优先 / 薄弱优先 / 从未重做优先 / 随机）自动选题。
- **完整题型支持**：涵盖单选、多选、判断、填空、计算、解答、证明、实验、作图、简答、材料分析、阅读理解、完形填空、写作；按考试顺序分组，按题型自动留白，选择题自带作答括号。
- **丰富打印版式**：支持单栏 / 双栏、可选订正栏、姓名班级栏、打乱顺序、每题不跨页不跨栏；支持多种答案布局（不附答案 / 题后折叠 / 卷末另起一页 / **错题本模式**附错解与反思）。试卷同时保存为笔记（`错题库/组卷/`），可随时再次打印或导出 PDF。
- **批改回填**：保存的试卷末尾附带「批改」清单，纸质做完后勾选做对的题，运行「按批改结果更新复习」，自动更新每道错题的复习进度并记录本次得分。

### 4. 考试追踪与学情报告

- **考试关联**：通过「新建考试」记录考试名称、学科、日期、得分 / 满分，考试卡片集中展示得分率与本次错题掌握度，支持一键「录入本次错题」「复习本次错题」「本次错题组卷」。
- **学情报告**：统计最近 4 / 8 / 20 周的新增错题、复习次数与掌握率趋势，展示各学科掌握比例、主要错因分布、薄弱知识点与反复出错题，支持保存为笔记或打印给家长与老师。
- **高性能索引**：启动时建立索引后按单篇笔记增量更新，5,000 道错题规模下错题库刷新仅约 20 ms。

---

## 安装方式

### 方式一：通过 BRAT 安装（推荐）

1. 在 Obsidian 社区插件市场安装并启用 **[BRAT](https://github.com/TfTHacker/obsidian42-brat)**。
2. 打开 BRAT 设置，点击 **Add Beta plugin**。
3. 输入仓库地址：`tianyaxiang/obsidian-mneme`，点击 **Add Plugin**。
4. 前往 **设置 → 第三方插件**，启用 **Mneme 错题库**。

### 方式二：手动安装（GitHub Releases）

1. 前往 [Releases 页面](https://github.com/tianyaxiang/obsidian-mneme/releases/latest) 下载最新版本中的 `main.js`、`manifest.json`、`styles.css`。
2. 在你的 Obsidian 笔记库中创建目录：`.obsidian/plugins/neurapress-mneme/`，将上述 3 个文件放入其中。
3. 重启 Obsidian（或点击「重新加载插件」），在 **设置 → 第三方插件** 中启用 **Mneme 错题库**。

### 方式三：从源码构建

```bash
git clone https://github.com/tianyaxiang/obsidian-mneme.git
cd obsidian-mneme
pnpm install
pnpm build
```

构建完成后将根目录的 `main.js`、`manifest.json`、`styles.css` 复制到 `.obsidian/plugins/neurapress-mneme/` 即可。

---

## 快速上手

- 点击左侧栏错题库图标，或通过命令面板运行 **打开错题库**。
- 常用命令：
  - `新建错题` / `批量录入错题`
  - `用选中文本新建错题` / `将当前笔记标记为错题`
  - `复习今日错题`
  - `新建考试`
  - `按批改结果更新复习`
  - `切换学生`

更详细的操作说明请参阅 [使用指南](docs/使用指南.md)。

### 错题笔记格式示例

````markdown
---
subject: 数学
grade: 高一
chapter: 函数与导数
knowledge:
  - 二次函数最值
source: 期中考试
reason: 审题错误
difficulty: 3
status: reviewing
next_review: 2026-11-05
streak: 2
---

```mneme

```

## 题目

（粘贴题目文字或图片）

## 我的错解

忽略了定义域区间端点。

## 正确答案

最大值为 5，最小值为 -4。

## 解析

画出对称轴并结合闭区间端点讨论单调性。

## 反思

求最值前先确认定义域范围。
````

---

## 代码结构

- `src/core/`：纯业务逻辑，不依赖 Obsidian API，由 `tests/` 单元测试覆盖。`answerLayouts.ts` 采用注册表模式扩展，新增答案布局无需改动组卷与设置界面。
- `src/services/`：按职责拆分的服务层 —— `VaultFiles` 文件管理、`MistakeRepository` 错题读写、`ReviewService` 复习记录、`PaperService` 组卷、`printer` 打印等。
- `src/views/`：错题库视图、学情报告视图与各交互弹窗；`src/commands.ts` 集中维护命令注册表。
- `src/main.ts`：插件入口与依赖组装。

## 本地开发

需要 Node.js `>= 20.15` 与 `pnpm`：

```bash
pnpm install
pnpm dev             # 监听源码并持续构建
pnpm test            # 运行单元测试
pnpm build           # TypeScript 类型检查与打包
pnpm lint            # 运行 ESLint（含 Obsidian 插件审核规则）
pnpm format:check    # 检查 Prettier 代码格式
pnpm build:zip       # 打包 releases/neurapress-mneme-v<版本>.zip
pnpm check           # 检查是否满足社区插件发布规范
pnpm test:obsidian   # 在独立测试库中运行 Obsidian 端到端检查，截图输出至 test-results/
```

## 平台说明

- 打印功能通过隐藏 `iframe` 调用系统打印对话框，仅桌面端提供「打印」按钮；移动端可保存试卷笔记后使用 Obsidian「导出为 PDF」。
- 文件名自动过滤 Windows 非法字符与保留名（限制 60 字），设置中的路径自动兼容 `\` 与 `/`。
- 打印字体兼容 macOS 与 Windows（Songti SC / SimSun、PingFang SC / Microsoft YaHei、Consolas）。
- 更多跨平台细节见 [Windows 兼容说明](docs/Windows兼容说明.md)，版本变更见 [更新日志](CHANGELOG.md)。

## 参与贡献

欢迎提交 [Issue](https://github.com/tianyaxiang/obsidian-mneme/issues) 反馈 Bug 或提出功能建议，也欢迎提交 Pull Request：

1. Fork 本仓库并创建特性分支（`git checkout -b feat/your-feature`）。
2. 提交前请确保 `pnpm test`、`pnpm lint`、`pnpm format:check` 与 `pnpm build` 全部通过。
3. 发起 Pull Request 并简述变更原因与测试情况。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
