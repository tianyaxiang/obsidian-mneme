import { Notice } from 'obsidian';
import type { Mneme } from '../mneme';

/** Generates the sample book and opens the library on it; shared by the command and the welcome panel. */
export async function createSamples(mneme: Mneme): Promise<void> {
  try {
    const count = await mneme.samples.create();
    new Notice(`已生成 ${count} 道示例错题和 1 场示例考试；用命令“删除示例数据”可一键移除`);
    await mneme.openLibrary();
  } catch (error) {
    new Notice(`生成失败：${error instanceof Error ? error.message : String(error)}`);
  }
}
