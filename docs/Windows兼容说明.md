# Windows 兼容说明

按仓库约定，所有功能需同时支持 Windows 10/11 和 macOS。以下记录已做的处理和尚未在 Windows 实机验证的部分。

## 已处理

- **文件名**：错题、考试、试卷、附件名过滤 `<>:"/\|?*`、控制字符、`#^[]`，避开 `CON`、`PRN`、`AUX`、`NUL`、`COM1`–`COM9`、`LPT1`–`LPT9`，去掉结尾的点和空格，长度不超过 60 字，避免路径超过 260 字符（`core/text.ts`，有单元测试）。
- **路径**：库内路径一律用 `/`，经 Obsidian 的 `normalizePath`；设置里填写的 `\` 会转成 `/`（有单元测试）。
- **换行与编码**：解析笔记时兼容 `\r\n`、`\n` 和 UTF-8 BOM（批改清单、题目分节均有 CRLF 测试）。
- **删除与占用**：删除错题、示例数据和取消录入时的图片清理用 `trashFile`；文件被其他程序占用（`EBUSY` / `EPERM`）时跳过并告知，不中断其余文件。
- **字体**：打印样式同时列出 macOS 与 Windows 字体（Songti SC / SimSun、PingFang SC / Microsoft YaHei、Consolas）。
- **脚本**：`package.json` 的脚本均为 `node tools/cli.mjs …` 或 `pnpm …`，不使用 POSIX 命令；测试文件以参数传给 `node --test`，不依赖 shell 通配符。
- **端到端测试**：`tests/obsidian/harness.mjs` 能找到 Windows 上的 Obsidian（`%LOCALAPPDATA%\Programs\Obsidian`）。

## 尚未在 Windows 实机验证

- **打印**：通过隐藏 iframe 调用系统打印对话框。macOS 上已在真实 Obsidian 中验证预览渲染；Windows 的打印对话框、A4 边距与分页未验证。
- **图片**：粘贴截图、拖入文件和选择图片在 Windows 资源管理器中的行为未验证。
- **端到端测试**：`pnpm test:obsidian` 只在 macOS 上运行过。
- **字体效果**：SimSun 下的打印排版（行高、题框不跨页）未看过实际效果。

验证后请更新本文件。
