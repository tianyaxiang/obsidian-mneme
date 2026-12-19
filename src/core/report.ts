import { addDays, formatDate } from './dates';
import type { Mistake } from './model';

export interface WeekStats {
  /** Monday of the week, YYYY-MM-DD. */
  start: string;
  added: number;
  reviews: number;
  good: number;
  /** Share of reviews answered 完全掌握, 0–100; null when there were none. */
  accuracy: number | null;
}

export interface SubjectStats {
  subject: string;
  total: number;
  mastered: number;
  reviews: number;
  accuracy: number | null;
}

export interface Report {
  from: string;
  to: string;
  weeks: WeekStats[];
  added: number;
  reviews: number;
  accuracy: number | null;
  /** Mastered during the period: their last review falls in it. */
  masteredInPeriod: number;
  subjects: SubjectStats[];
  /** Causes of the mistakes added in the period, most frequent first. */
  reasons: [string, number][];
  /** Most often answered 还是不会 in the period. */
  struggles: { mistake: Mistake; again: number }[];
}

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);

/** Monday of the week `day` falls in, in local time. */
export function weekStart(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  // getDay: Sunday 0 … Saturday 6; weeks start on Monday, as Chinese school weeks do.
  return formatDate(new Date(y, m - 1, d - ((date.getDay() + 6) % 7)));
}

/** Statistics for the `weeks` weeks ending with the week of `today`. */
export function buildReport(mistakes: Mistake[], today: string, weeks: number): Report {
  const last = weekStart(today);
  const from = addDays(last, -7 * (weeks - 1));
  const inRange = (day: string) => !!day && day >= from && day <= today;

  const weekList: WeekStats[] = Array.from({ length: weeks }, (_, i) => ({
    start: addDays(from, 7 * i),
    added: 0,
    reviews: 0,
    good: 0,
    accuracy: null,
  }));
  const weekOf = (day: string) => weekList[Math.floor(daysBetween(from, day) / 7)];

  const subjects = new Map<string, SubjectStats & { good: number }>();
  const reasons = new Map<string, number>();
  const struggles: Report['struggles'] = [];
  let masteredInPeriod = 0;

  for (const m of mistakes) {
    const subject = m.subject || '其他';
    const s = subjects.get(subject) ?? {
      subject,
      total: 0,
      mastered: 0,
      reviews: 0,
      good: 0,
      accuracy: null,
    };
    subjects.set(subject, s);
    s.total++;
    if (m.status === 'mastered') {
      s.mastered++;
      if (inRange(m.lastReview)) masteredInPeriod++;
    }
    if (inRange(m.created)) {
      weekOf(m.created).added++;
      for (const r of m.reasons) reasons.set(r, (reasons.get(r) ?? 0) + 1);
    }
    let again = 0;
    for (const entry of m.history) {
      if (!inRange(entry.day)) continue;
      const week = weekOf(entry.day);
      week.reviews++;
      s.reviews++;
      if (entry.grade === 'good') {
        week.good++;
        s.good++;
      }
      if (entry.grade === 'again') again++;
    }
    if (again) struggles.push({ mistake: m, again });
  }

  for (const w of weekList) w.accuracy = percent(w.good, w.reviews);
  const subjectList = [...subjects.values()]
    .map(({ good, ...s }) => ({ ...s, accuracy: percent(good, s.reviews) }))
    .sort((a, b) => b.total - a.total || a.subject.localeCompare(b.subject, 'zh'));
  const reviews = weekList.reduce((sum, w) => sum + w.reviews, 0);
  const good = weekList.reduce((sum, w) => sum + w.good, 0);

  return {
    from,
    to: today,
    weeks: weekList,
    added: weekList.reduce((sum, w) => sum + w.added, 0),
    reviews,
    accuracy: percent(good, reviews),
    masteredInPeriod,
    subjects: subjectList,
    reasons: [...reasons].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh')),
    struggles: struggles
      .sort((a, b) => b.again - a.again || a.mistake.title.localeCompare(b.mistake.title))
      .slice(0, 8),
  };
}

function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = from.split('-').map(Number);
  const [y2, m2, d2] = to.split('-').map(Number);
  // UTC avoids a 23- or 25-hour day where daylight saving applies.
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

const shortDay = (day: string) => day.slice(5).replace('-', '/');
const pct = (value: number | null) => (value === null ? '—' : `${value}%`);

/** The report as a note: tables only, so it reads anywhere and prints cleanly. */
export function reportNote(report: Report, title: string): string {
  const lines = [
    `# ${title}`,
    '',
    `统计区间：${report.from} 至 ${report.to}`,
    '',
    '## 概览',
    '',
    '| 新增错题 | 复习次数 | 完全掌握率 | 本期掌握 |',
    '| --- | --- | --- | --- |',
    `| ${report.added} | ${report.reviews} | ${pct(report.accuracy)} | ${report.masteredInPeriod} |`,
    '',
    '## 每周情况',
    '',
    '| 周（周一） | 新增错题 | 复习次数 | 完全掌握率 |',
    '| --- | --- | --- | --- |',
    ...report.weeks.map(
      (w) => `| ${shortDay(w.start)} | ${w.added} | ${w.reviews} | ${pct(w.accuracy)} |`,
    ),
    '',
    '## 各学科',
    '',
    '| 学科 | 错题 | 已掌握 | 掌握比例 | 本期复习 | 完全掌握率 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...report.subjects.map(
      (s) =>
        `| ${s.subject} | ${s.total} | ${s.mastered} | ${pct(percent(s.mastered, s.total))} | ${s.reviews} | ${pct(s.accuracy)} |`,
    ),
    '',
  ];
  if (report.reasons.length) {
    lines.push('## 新增错题的错因', '', '| 错因 | 题数 |', '| --- | --- |');
    lines.push(...report.reasons.map(([r, n]) => `| ${r} | ${n} |`), '');
  }
  if (report.struggles.length) {
    lines.push(
      '## 反复出错的题',
      '',
      '| 题目 | 学科 | 本期“还是不会”次数 |',
      '| --- | --- | --- |',
    );
    lines.push(
      ...report.struggles.map(
        ({ mistake, again }) =>
          `| [[${mistake.path}\\|${mistake.title}]] | ${mistake.subject} | ${again} |`,
      ),
      '',
    );
  }
  return lines.join('\n');
}
