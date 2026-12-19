import type { App } from 'obsidian';
import type { MistakeFilter } from './core/filter';
import type { MistakeMeta } from './core/metadata';
import type { Mistake } from './core/model';
import type { AttachmentService } from './services/attachmentService';
import type { ExamRepository } from './services/examRepository';
import type { GradingService } from './services/gradingService';
import type { MistakeEditor } from './services/mistakeEditor';
import type { MistakeRepository } from './services/mistakeRepository';
import type { PaperService } from './services/paperService';
import type { ReportService } from './services/reportService';
import type { ReviewService } from './services/reviewService';
import type { SampleDataService } from './services/sampleData';
import type { MnemeSettings } from './settings';

/** What views, modals and commands depend on; main.ts wires it up. */
export interface Mneme {
  app: App;
  settings: MnemeSettings;
  repository: MistakeRepository;
  editor: MistakeEditor;
  exams: ExamRepository;
  reviews: ReviewService;
  attachments: AttachmentService;
  papers: PaperService;
  grading: GradingService;
  reports: ReportService;
  samples: SampleDataService;
  /** Remembered defaults from the most recent mistake entry in this session. */
  readonly lastInputMeta: Partial<MistakeMeta>;
  rememberInputMeta(meta: Partial<MistakeMeta>): void;
  saveSettings(): Promise<void>;
  /** Opens the library view, optionally applying a filter (e.g. from a report or exam card). */
  openLibrary(filter?: Partial<MistakeFilter>): Promise<void>;
  openReport(): Promise<void>;
  /** Starts a review modal for `mistakes`, or for today's due queue when omitted. */
  startReview(mistakes?: Mistake[], onDone?: () => void): void;
  /** Makes `student` current, saves it and redraws every view. */
  switchStudent(student: string): Promise<void>;
  /** Subscribes to mistake/exam/student/day changes; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void;
  /** Redraws every open view, e.g. after settings change. */
  refreshViews(): void;
}
