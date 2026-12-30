import { moment } from 'obsidian';

export interface Messages {
  viewTitleFallback: string;
  openInPageTint: string;
  cmdOpenActiveHtml: string;
  cmdToggleAnnotations: string;
  cmdExportSummary: string;
  btnPause: string;
  btnResume: string;
  btnReload: string;
  btnOpenExternal: string;
  pillMarks: (marks: number, comments: number, paused: boolean) => string;
  noticeResumed: string;
  noticePaused: string;
  noticeReloadForExt: string;
  noticeFileNotFound: (path: string) => string;
  noticeExportedMd: (path: string) => string;
  noticeExportedBackup: (marks: number, pages: number) => string;
  noticeImportedBackup: (added: number, skipped: number) => string;
  noticeImportFailed: (msg: string) => string;
  noticeNoSummaryData: string;
  noticeSummaryCreated: (path: string) => string;
  noticePageCleared: (count: number) => string;
  confirmClearPage: (title: string, count: number) => string;
  statPages: string;
  statMarks: string;
  statComments: string;
  conflictNotice: string;
  settingEnableName: string;
  settingEnableDesc: string;
  settingExtName: string;
  settingExtDesc: string;
  settingToolbarName: string;
  settingToolbarDesc: string;
  settingExportFolderName: string;
  settingExportFolderDesc: string;
  settingExportFolderPlaceholder: string;
  settingBackupName: string;
  settingBackupDesc: string;
  btnExportJson: string;
  btnImportJson: string;
  btnExportSummary: string;
  headingAnnotatedPages: string;
  emptyPagesNotice: string;
  pageSubStats: (pathOrUrl: string, marks: number, comments: number) => string;
  btnOpen: string;
  btnClear: string;
  summaryTitle: (date: string) => string;
  summaryHeading: (pages: number, marks: number, comments: number) => string;
  summarySourceLabel: string;
  exportSuffix: string;
  invalidBackupJson: string;
}

const EN: Messages = {
  viewTitleFallback: 'PageTint HTML',
  openInPageTint: 'Open in PageTint',
  cmdOpenActiveHtml: 'Open active HTML file in PageTint',
  cmdToggleAnnotations: 'Toggle HTML annotations',
  cmdExportSummary: 'Export all annotations summary to Markdown',
  btnPause: 'Pause',
  btnResume: 'Resume',
  btnReload: 'Reload',
  btnOpenExternal: 'Open externally',
  pillMarks: (marks, comments, paused) => {
    const base = comments > 0 ? `${marks} marks · ${comments} comments` : `${marks} marks`;
    return paused ? `Paused · ${base}` : base;
  },
  noticeResumed: 'PageTint annotations resumed',
  noticePaused: 'PageTint annotations paused (existing data preserved)',
  noticeReloadForExt: 'Setting saved. Disable and re-enable PageTint to apply.',
  noticeFileNotFound: p => `File not found: ${p}`,
  noticeExportedMd: p => `Exported annotated Markdown: ${p}`,
  noticeExportedBackup: (marks, pages) => `Exported backup (${marks} marks across ${pages} pages)`,
  noticeImportedBackup: (added, skipped) => `Imported ${added} marks (${skipped} skipped)`,
  noticeImportFailed: msg => `Import failed: ${msg}`,
  noticeNoSummaryData: 'No annotations available to export',
  noticeSummaryCreated: p => `Created annotations summary: ${p}`,
  noticePageCleared: count => `Cleared ${count} marks`,
  confirmClearPage: (title, count) => `Clear all ${count} annotations on "${title}"?`,
  statPages: 'Annotated pages',
  statMarks: 'Total marks',
  statComments: 'Total comments',
  conflictNotice:
    'Another plugin already registered the .html extension (for example, Surfing HTML preview). Right-click any .html file and choose "Open in PageTint", or disable HTML preview in the other plugin and reload PageTint.',
  settingEnableName: 'Enable HTML annotations',
  settingEnableDesc: 'Pause or resume highlighting and comments globally without deleting existing data.',
  settingExtName: 'Handle .html and .htm files by default',
  settingExtDesc: 'Open local HTML files directly in PageTint when clicked (reload plugin after changing).',
  settingToolbarName: 'Show top status bar',
  settingToolbarDesc: 'Display file path, mark count, and quick actions above the HTML page.',
  settingExportFolderName: 'Markdown export folder',
  settingExportFolderDesc: 'Leave empty to save next to the source HTML file, or enter a vault-relative folder path.',
  settingExportFolderPlaceholder: 'Default: alongside source HTML',
  settingBackupName: 'Backup and migration',
  settingBackupDesc: 'Annotations are saved inside plugin data.json and are compatible with the PageTint Chrome extension.',
  btnExportJson: 'Export JSON',
  btnImportJson: 'Import JSON',
  btnExportSummary: 'Export Markdown summary',
  headingAnnotatedPages: 'Annotated pages',
  emptyPagesNotice: 'No annotations yet. Open any local HTML file and select text to highlight or add Markdown/TeX comments.',
  pageSubStats: (pathOrUrl, marks, comments) => `${pathOrUrl} · ${marks} marks · ${comments} comments`,
  btnOpen: 'Open',
  btnClear: 'Clear',
  summaryTitle: date => `PageTint Annotations Summary (${date})`,
  summaryHeading: (pages, marks, comments) => `PageTint Annotations Summary (${pages} pages / ${marks} marks / ${comments} comments)`,
  summarySourceLabel: 'Source',
  exportSuffix: '-annotated',
  invalidBackupJson: 'Invalid PageTint backup JSON file',
};

const ZH: Messages = {
  viewTitleFallback: 'PageTint HTML',
  openInPageTint: '用 PageTint 打开并标注',
  cmdOpenActiveHtml: '用 PageTint 打开当前 HTML 文件',
  cmdToggleAnnotations: '暂停或恢复 HTML 划词标注',
  cmdExportSummary: '汇总导出全部标注到 Markdown',
  btnPause: '暂停标注',
  btnResume: '恢复标注',
  btnReload: '刷新',
  btnOpenExternal: '外部打开',
  pillMarks: (marks, comments, paused) => {
    const base = comments > 0 ? `${marks} 标注 · ${comments} 批注` : `${marks} 标注`;
    return paused ? `已暂停 · ${base}` : base;
  },
  noticeResumed: 'PageTint 标注已恢复',
  noticePaused: 'PageTint 标注已暂停（已有数据安全保留）',
  noticeReloadForExt: '已保存设置，重新开关 PageTint 插件后生效',
  noticeFileNotFound: p => `未找到文件：${p}`,
  noticeExportedMd: p => `已导出标注 Markdown：${p}`,
  noticeExportedBackup: (marks, pages) => `已导出备份（${marks} 条标记，${pages} 页）`,
  noticeImportedBackup: (added, skipped) => `导入完成：写入 ${added} 条标记（跳过 ${skipped} 条）`,
  noticeImportFailed: msg => `导入失败：${msg}`,
  noticeNoSummaryData: '当前没有可汇总的标注记录',
  noticeSummaryCreated: p => `已生成标注汇总：${p}`,
  noticePageCleared: count => `已清空 ${count} 条标注`,
  confirmClearPage: (title, count) => `确定清空《${title}》的全部 ${count} 条标注吗？`,
  statPages: '已标注 HTML 页面',
  statMarks: '累计标记数',
  statComments: '累计批注数',
  conflictNotice:
    '检测到其他插件已注册 .html 扩展名（例如 Surfing 的 HTML 预览）。你可以右键任意 .html 文件选择“用 PageTint 打开并标注”，或在对方插件设置中关闭 HTML 预览后重新启用 PageTint。',
  settingEnableName: '启用 HTML 划词标注',
  settingEnableDesc: '全局暂停或恢复 PageTint 高亮与批注渲染，暂停时已有数据安全保留。',
  settingExtName: '接管 .html / .htm 默认打开',
  settingExtDesc: '开启后双击库内 HTML 文件将直接使用 PageTint 视图打开（修改后需重载插件生效）。',
  settingToolbarName: '显示顶部状态栏',
  settingToolbarDesc: '在 HTML 视图顶部展示文件路径、标注计数及快捷按钮。',
  settingExportFolderName: 'Markdown 导出目录',
  settingExportFolderDesc: '留空则导出到对应 HTML 同级目录；也可填写库内相对路径（如 06.日常笔记）。',
  settingExportFolderPlaceholder: '默认：与原 HTML 同级',
  settingBackupName: '数据备份与迁移',
  settingBackupDesc: '标注数据保存在插件 data.json 中，可与 PageTint 浏览器扩展及独立离线页互通。',
  btnExportJson: '导出备份 JSON',
  btnImportJson: '导入备份 JSON',
  btnExportSummary: '汇总导出 Markdown',
  headingAnnotatedPages: '已标注页面',
  emptyPagesNotice: '当前暂无标注记录。打开任意库内 HTML 文件并划选文字，即可自动保存。',
  pageSubStats: (pathOrUrl, marks, comments) => `${pathOrUrl} · ${marks} 标记 · ${comments} 批注`,
  btnOpen: '打开',
  btnClear: '清空',
  summaryTitle: date => `PageTint 标注汇总 (${date})`,
  summaryHeading: (pages, marks, comments) => `PageTint 标注汇总（${pages} 页 / ${marks} 标记 / ${comments} 批注）`,
  summarySourceLabel: '来源',
  exportSuffix: '-批注导出',
  invalidBackupJson: '无效的 PageTint 备份 JSON 文件',
};

export function getMessages(): Messages {
  try {
    const locale = typeof moment?.locale === 'function' ? String(moment.locale() || '') : '';
    return locale.toLowerCase().startsWith('zh') ? ZH : EN;
  } catch {
    return EN;
  }
}
