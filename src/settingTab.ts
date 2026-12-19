import { PluginSettingTab, Setting, type Plugin, type SettingDefinitionItem } from 'obsidian';
import { currentStudent } from './core/students';
import { splitList } from './core/text';
import type { Mneme } from './mneme';

/** A setting: its name and description show and are searched, `render` adds its controls. */
interface Row {
  name: string;
  desc?: string;
  render: (setting: Setting) => void;
}

interface Section {
  heading: string;
  rows: Row[];
}

/**
 * The settings, written once as rows: Obsidian 1.13 and later shows them from their definitions and
 * can search them; older versions show the same rows through display().
 */
export class MnemeSettingTab extends PluginSettingTab {
  constructor(
    plugin: Plugin,
    private mneme: Mneme,
  ) {
    super(plugin.app, plugin);
  }

  private sections(): Section[] {
    const { settings } = this.mneme;
    // Subjects, students and folders show in every view, so views redraw after a change.
    const save = () => void this.mneme.saveSettings().then(() => this.mneme.refreshViews());
    const list = (name: string, key: 'subjects' | 'grades' | 'reasons', desc: string): Row => ({
      name,
      desc,
      render: (setting) => {
        setting.addTextArea((t) =>
          t.setValue(settings[key].join('，')).onChange((v) => {
            const values = splitList(v);
            if (values.length) settings[key] = values;
            save();
          }),
        );
      },
    });
    return [
      {
        heading: '存放位置',
        rows: [
          {
            name: '错题文件夹',
            desc: '新错题按学科存放在此文件夹下；有多个学生时再按学生分开。',
            render: (setting) => {
              setting.addText((t) =>
                t
                  .setValue(settings.folder)
                  .onChange((v) => ((settings.folder = v.trim() || '错题库'), save())),
              );
            },
          },
          {
            name: '试卷文件夹',
            desc: '组卷保存的试卷笔记放在这里。',
            render: (setting) => {
              setting.addText((t) =>
                t
                  .setValue(settings.paperFolder)
                  .onChange((v) => ((settings.paperFolder = v.trim() || '错题库/组卷'), save())),
              );
            },
          },
        ],
      },
      {
        heading: '学生与分类',
        rows: [
          {
            name: '学生',
            desc: '多个孩子或学生共用一个库时填写，用逗号分隔；留空为单人使用。错题、复习、组卷和报告都按当前学生区分。',
            render: (setting) => {
              setting.addTextArea((t) =>
                t.setValue(settings.students.join('，')).onChange((v) => {
                  settings.students = [...new Set(splitList(v))];
                  settings.currentStudent = currentStudent(
                    settings.students,
                    settings.currentStudent,
                  );
                  save();
                }),
              );
            },
          },
          list('学科', 'subjects', '新建错题和筛选时可选的学科，用逗号分隔。'),
          list('年级', 'grades', '用逗号分隔。'),
          list('错因', 'reasons', '录入时可勾选的错误原因，用逗号分隔。'),
        ],
      },
      {
        heading: '复习',
        rows: [
          {
            name: '每轮复习上限',
            desc: '一轮最多复习多少题，最久未复习的优先，其余下一轮继续；0 为不限。',
            render: (setting) => {
              setting.addText((t) => {
                t.inputEl.type = 'number';
                t.setValue(String(settings.dailyLimit)).onChange((v) => {
                  const value = Number(v);
                  if (Number.isInteger(value) && value >= 0) settings.dailyLimit = value;
                  save();
                });
              });
            },
          },
          {
            name: '复习间隔（天）',
            desc: '连续答对后依次使用的间隔，全部通过即视为已掌握。',
            render: (setting) => {
              setting.addText((t) =>
                t.setValue(settings.intervals.join(', ')).onChange((v) => {
                  const values = splitList(v)
                    .map(Number)
                    .filter((n) => Number.isFinite(n) && n > 0);
                  if (values.length) settings.intervals = values;
                  save();
                }),
              );
            },
          },
        ],
      },
    ];
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return this.sections().map((section) => ({
      type: 'group' as const,
      heading: section.heading,
      items: section.rows.map((row) => ({
        name: row.name,
        desc: row.desc,
        render: (setting: Setting) => row.render(setting),
      })),
    }));
  }

  /** For Obsidian before 1.13, which has no setting definitions. */
  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    for (const section of this.sections()) {
      new Setting(containerEl).setName(section.heading).setHeading();
      for (const row of section.rows) {
        const setting = new Setting(containerEl).setName(row.name);
        if (row.desc) setting.setDesc(row.desc);
        row.render(setting);
      }
    }
  }
}
