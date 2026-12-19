import { ItemView, Notice, Platform, type WorkspaceLeaf } from 'obsidian';
import { scorePercent, scoreTrends } from '../core/exam';
import type { Report } from '../core/report';
import type { Mneme } from '../mneme';
import { printPaper } from '../services/printer';
import { reportNote } from '../core/report';
import { columnChart, rankChart } from './charts';
import { renderStudentSwitcher } from './studentSwitcher';
import { renderStatTiles } from './ui';

export const VIEW_TYPE_REPORT = 'mneme-report';

const RANGES: [number, string][] = [
  [4, '最近 4 周'],
  [8, '最近 8 周'],
  [20, '最近 20 周（约一学期）'],
];

const pct = (value: number | null) => (value === null ? '—' : `${value}%`);
const shortDay = (day: string) => day.slice(5).replace('-', '/');

/** 学情报告: how the mistake book has been used, week by week and subject by subject. */
export class ReportView extends ItemView {
  private weeks = 8;

  constructor(
    leaf: WorkspaceLeaf,
    private mneme: Mneme,
  ) {
    super(leaf);
  }

  getViewType() {
    return VIEW_TYPE_REPORT;
  }
  getDisplayText() {
    return '学情报告';
  }
  getIcon() {
    return 'bar-chart-3';
  }

  async onOpen(): Promise<void> {
    this.refresh();
  }

  refresh(): void {
    const root = this.contentEl;
    const scroll = root.scrollTop;
    root.empty();
    root.addClass('mneme-report');
    const report = this.mneme.reports.build(this.weeks);

    const head = root.createDiv('mneme-report-head');
    const student = this.mneme.settings.currentStudent;
    head.createEl('h2', { text: student ? `${student}的学情报告` : '学情报告' });
    const controls = head.createDiv('mneme-toolbar-row');
    renderStudentSwitcher(controls, this.mneme);
    const range = controls.createEl('select', { cls: 'dropdown' });
    for (const [weeks, label] of RANGES)
      range.createEl('option', { value: String(weeks), text: label });
    range.value = String(this.weeks);
    range.addEventListener('change', () => {
      this.weeks = Number(range.value);
      this.refresh();
    });
    controls
      .createEl('button', { text: '保存为笔记' })
      .addEventListener('click', () => void this.save(report));
    if (Platform.isDesktopApp) {
      controls
        .createEl('button', { text: '打印' })
        .addEventListener('click', () => void this.print(report));
    }
    root.createDiv({ cls: 'mneme-review-meta', text: `统计区间：${report.from} 至 ${report.to}` });

    this.renderTiles(root, report);
    if (!report.added && !report.reviews) {
      root.createDiv({
        cls: 'mneme-empty',
        text: '这段时间还没有新增或复习错题。复习记录从本版本起开始累积。',
      });
    }
    this.renderWeeks(root, report);
    this.renderSubjects(root, report);
    this.renderReasons(root, report);
    this.renderStruggles(root, report);
    this.renderExams(root);
    root.scrollTop = scroll;
  }

  private renderTiles(root: HTMLElement, report: Report) {
    renderStatTiles(root, [
      { label: '新增错题', value: report.added },
      { label: '复习次数', value: report.reviews },
      { label: '完全掌握率', value: pct(report.accuracy) },
      { label: '本期掌握', value: report.masteredInPeriod },
    ]);
  }

  private renderWeeks(root: HTMLElement, report: Report) {
    const grid = root.createDiv('mneme-chart-grid');
    const label = (start: string) => shortDay(start);
    // Separate charts, not two axes on one: counts and a percentage do not share a scale.
    columnChart(
      grid,
      '每周新增错题',
      report.weeks.map((w) => ({
        label: label(w.start),
        value: w.added,
        tooltip: `${w.start} 起一周：新增 ${w.added} 题`,
      })),
    );
    columnChart(
      grid,
      '每周复习次数',
      report.weeks.map((w) => ({
        label: label(w.start),
        value: w.reviews,
        tooltip: `${w.start} 起一周：复习 ${w.reviews} 次`,
      })),
    );
    columnChart(
      grid,
      '每周完全掌握率',
      report.weeks.map((w) => ({
        label: label(w.start),
        value: w.accuracy ?? 0,
        text: pct(w.accuracy),
        tooltip: `${w.start} 起一周：完全掌握 ${w.good}/${w.reviews}`,
      })),
      100,
    );
  }

  private renderSubjects(root: HTMLElement, report: Report) {
    if (!report.subjects.length) return;
    const section = root.createDiv('mneme-chart-grid');
    rankChart(
      section,
      '各学科掌握比例（已掌握 / 错题）',
      report.subjects.map((s) => {
        const value = s.total ? Math.round((s.mastered / s.total) * 100) : 0;
        return {
          label: s.subject,
          value,
          text: `${value}%（${s.mastered}/${s.total}）`,
          tooltip: `点击查看 ${s.subject} 错题（${s.mastered}/${s.total} 已掌握）`,
          onClick: () => void this.mneme.openLibrary({ subject: s.subject }),
        };
      }),
      100,
    );
    rankChart(
      section,
      '各学科本期复习次数',
      report.subjects.map((s) => ({
        label: s.subject,
        value: s.reviews,
        text: `${s.reviews} 次 · 掌握率 ${pct(s.accuracy)}`,
        tooltip: `点击查看 ${s.subject} 错题`,
        onClick: () => void this.mneme.openLibrary({ subject: s.subject }),
      })),
    );
  }

  private renderReasons(root: HTMLElement, report: Report) {
    if (!report.reasons.length) return;
    rankChart(
      root.createDiv('mneme-chart-grid'),
      '本期新增错题的错因',
      report.reasons.slice(0, 8).map(([label, value]) => ({
        label,
        value,
        text: `${value} 题`,
        tooltip: `点击查看错因为“${label}”的错题`,
        onClick: () => void this.mneme.openLibrary({ reason: label }),
      })),
    );
  }

  private renderStruggles(root: HTMLElement, report: Report) {
    if (!report.struggles.length) return;
    const box = root.createDiv('mneme-chart');
    box.createDiv({ cls: 'mneme-chart-title', text: '反复出错的题（本期“还是不会”次数）' });
    for (const { mistake, again } of report.struggles) {
      const row = box.createDiv('mneme-rank');
      row
        .createEl('a', { cls: 'mneme-rank-label', text: mistake.title })
        .addEventListener(
          'click',
          () => void this.app.workspace.openLinkText(mistake.path, '', false),
        );
      row.createDiv({ cls: 'mneme-rank-value', text: `${mistake.subject} · ${again} 次` });
    }
  }

  /** One small chart per subject: score as a share of full marks, exam by exam. */
  private renderExams(root: HTMLElement) {
    const trends = scoreTrends(this.mneme.exams.scoped());
    if (!trends.length) return;
    const grid = root.createDiv('mneme-chart-grid');
    for (const { subject, exams } of trends) {
      columnChart(
        grid,
        `${subject}考试成绩（得分率）`,
        exams.slice(-10).map((e) => {
          const percent = scorePercent(e) ?? 0;
          return {
            label: shortDay(e.date),
            value: percent,
            text: `${percent}%`,
            tooltip: `${e.name}（${e.date}）：${e.score}/${e.fullScore}`,
          };
        }),
        100,
      );
    }
  }

  private async save(report: Report): Promise<void> {
    try {
      const file = await this.mneme.reports.save(report);
      await this.app.workspace.getLeaf(true).openFile(file);
    } catch (error) {
      new Notice(`保存失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async print(report: Report): Promise<void> {
    const title = this.mneme.reports.title(report);
    try {
      await printPaper(this.app, reportNote(report, title), '', { title, columns: 1 });
    } catch (error) {
      new Notice(`打印失败：${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
