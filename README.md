# Mneme Mistake Book

[![GitHub Release](https://img.shields.io/github/v/release/tianyaxiang/obsidian-mneme?style=flat-square)](https://github.com/tianyaxiang/obsidian-mneme/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/tianyaxiang/obsidian-mneme/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/tianyaxiang/obsidian-mneme/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Obsidian](https://img.shields.io/badge/Obsidian-%3E%3D1.7.2-7C3AED?style=flat-square)](https://obsidian.md)
[![Platform](https://img.shields.io/badge/Platform-Desktop%20%26%20Mobile-2ea44f?style=flat-square)](#platform-notes)

[简体中文文档](README.zh-CN.md)

**Mneme Mistake Book** is an open-source spaced-repetition mistake notebook plugin for Obsidian designed for middle and high school study workflows. It covers the full study loop: **photo capture → error-cause tracking → Ebbinghaus spaced repetition → smart practice paper generation & printing → grading feedback → mastery reports**.

Every mistake is stored as a plain Markdown note with YAML frontmatter. There is no proprietary database or lock-in—your notes sync with your vault, remain completely readable if you disable the plugin, and work seamlessly with Obsidian Bases and Dataview.

---

## Key Features

### 1. Mistake Capture & Organization

- **One Note per Mistake**: Stored in structured subject folders (and isolated per student when multi-student mode is enabled) with dedicated sections for question, wrong attempt, correct answer, explanation, and reflection. Paste question photos directly into the question section.
- **Batch Photo Import**: Select or drag multiple photos after an exam to create mistake notes in bulk sharing subject, exam source, and metadata.
- **Live Mistake Card**: Embed a `mneme` code block at the top of each note to display review status, next review date, the last 10 review outcomes (`✓ / ~ / ✗`), and quick actions for reviewing, editing, or viewing similar mistakes.
- **Filtering & Bulk Actions**: Filter by subject, grade, question type, error cause, or exam; sort by newest, due soonest, most missed, or difficulty; bulk-edit knowledge points and error causes, mark mastered, reset progress, or move to trash.
- **Multi-Student Mode**: Manage multiple students in one vault with isolated mistake banks, review queues, exam headers, mastery reports, and status bar counters.

### 2. Ebbinghaus Spaced Repetition & Similar Questions

- **Adaptive Review Schedule**: Default review intervals of `1, 2, 4, 7, 15, 30` days. Mark an item as still unsure to reset, somewhat hazy to retry at half interval, or mastered to advance to the next stage.
- **Related Mistake Recommendations**: Automatically suggests related mistakes sharing knowledge points, chapters, or question types during review and paper generation.
- **Desktop Status Bar Reminder**: Displays due review count in the status bar with one-click access to today's review queue.

### 3. Smart Practice Papers, Printing & Grading

- **Manual & Smart Selection**: Pick questions manually or auto-generate practice papers filtered by subject, grade, type, and knowledge points using strategies such as due-first, weakest-first, never-retried, or random.
- **Flexible Print Layouts**: Single or two-column layouts, optional correction column, student header, shuffled order, page-break protection, and multiple answer layouts (no answers, collapsible inline, end-of-paper answer key, or mistake-book mode with wrong attempts and reflections). Generated papers are saved as Markdown notes for reprinting or PDF export.
- **Grading Sync**: Check off solved questions in the saved paper's grading checklist and run the grading update command to automatically advance spaced-repetition progress and record the score.

### 4. Exam Tracking & Mastery Reports

- **Exam Records**: Track exam name, subject, date, and score; review mastery progress per exam and launch mistake capture, review, or practice paper generation directly from an exam card.
- **Mastery Reports**: Analyze 4-, 8-, or 20-week trends in new mistakes, review counts, and mastery rates, along with subject breakdowns, top error causes, weak knowledge points, and frequently missed questions.
- **Fast Incremental Index**: Indexes on startup and updates incrementally per note (~20 ms refresh for 5,000 mistake notes).

---

## Installation

### Option 1: Install via BRAT (Recommended)

1. Install and enable **[BRAT](https://github.com/TfTHacker/obsidian42-brat)** from Obsidian Community Plugins.
2. Open BRAT settings and click **Add Beta plugin**.
3. Enter `tianyaxiang/obsidian-mneme` and click **Add Plugin**.
4. Go to **Settings → Community plugins** and enable **Mneme Mistake Book**.

### Option 2: Manual Installation (GitHub Releases)

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/tianyaxiang/obsidian-mneme/releases/latest).
2. Copy them into `<your-vault>/.obsidian/plugins/neurapress-mneme/`.
3. Reload Obsidian and enable **Mneme Mistake Book** in **Settings → Community plugins**.

### Option 3: Build from Source

```bash
git clone https://github.com/tianyaxiang/obsidian-mneme.git
cd obsidian-mneme
pnpm install
pnpm build
```

Copy the generated `main.js`, `manifest.json`, and `styles.css` into `.obsidian/plugins/neurapress-mneme/`.

---

## Development

Requires Node.js `>= 20.15` and `pnpm`:

```bash
pnpm install
pnpm dev             # watch mode build
pnpm test            # run unit tests
pnpm build           # TypeScript type-check and bundle
pnpm lint            # run ESLint (including Obsidian review rules)
pnpm format:check    # check Prettier formatting
pnpm check           # verify community plugin release checklist
```

## Platform Notes

- Direct system printing uses a hidden `iframe` and is available on desktop; on mobile, save the generated practice paper note and use Obsidian's **Export to PDF**.
- Filenames automatically sanitize reserved Windows characters and length limits.

## Contributing

Bug reports, feature requests, and pull requests are welcome via [GitHub Issues](https://github.com/tianyaxiang/obsidian-mneme/issues). Before opening a PR, please verify `pnpm test`, `pnpm lint`, `pnpm format:check`, and `pnpm build`.

## License

Released under the [MIT License](LICENSE).
