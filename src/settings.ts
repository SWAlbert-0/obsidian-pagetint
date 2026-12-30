import { App, Notice, PluginSettingTab, Setting } from 'obsidian';
import { getMessages } from './i18n';
import type PageTintPlugin from './main';
import { ENABLED_KEY } from './utils';

export class PageTintSettingTab extends PluginSettingTab {
  private readonly plugin: PageTintPlugin;

  constructor(app: App, plugin: PageTintPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const msg = getMessages();
    const { containerEl } = this;
    containerEl.empty();

    const stats = this.plugin.computeStats();
    const summaryEl = containerEl.createDiv({ cls: 'pagetint-settings-summary' });
    this.renderStatCard(summaryEl, msg.statPages, String(stats.pages.length));
    this.renderStatCard(summaryEl, msg.statMarks, String(stats.marks));
    this.renderStatCard(summaryEl, msg.statComments, String(stats.comments));

    if (this.plugin.extensionConflict) {
      containerEl.createDiv({
        cls: 'pagetint-settings-notice',
        text: msg.conflictNotice,
      });
    }

    new Setting(containerEl)
      .setName(msg.settingEnableName)
      .setDesc(msg.settingEnableDesc)
      .addToggle(toggle =>
        toggle.setValue(this.plugin.records[ENABLED_KEY] !== false).onChange(async value => {
          await this.plugin.storageSet({ [ENABLED_KEY]: value });
          this.display();
        })
      );

    new Setting(containerEl)
      .setName(msg.settingExtName)
      .setDesc(msg.settingExtDesc)
      .addToggle(toggle =>
        toggle.setValue(this.plugin.settings.registerHtmlExtension).onChange(async value => {
          this.plugin.settings.registerHtmlExtension = value;
          await this.plugin.persistData();
          new Notice(msg.noticeReloadForExt);
        })
      );

    new Setting(containerEl)
      .setName(msg.settingToolbarName)
      .setDesc(msg.settingToolbarDesc)
      .addToggle(toggle =>
        toggle.setValue(this.plugin.settings.showToolbarBar).onChange(async value => {
          this.plugin.settings.showToolbarBar = value;
          await this.plugin.persistData();
        })
      );

    new Setting(containerEl)
      .setName(msg.settingExportFolderName)
      .setDesc(msg.settingExportFolderDesc)
      .addText(text =>
        text
          .setPlaceholder(msg.settingExportFolderPlaceholder)
          .setValue(this.plugin.settings.exportFolder || '')
          .onChange(async value => {
            this.plugin.settings.exportFolder = value.trim().replace(/^\/+|\/+$/g, '');
            await this.plugin.persistData();
          })
      );

    new Setting(containerEl)
      .setName(msg.settingBackupName)
      .setDesc(msg.settingBackupDesc)
      .addButton(btn =>
        btn.setButtonText(msg.btnExportJson).onClick(() => this.plugin.downloadBackupJson())
      )
      .addButton(btn =>
        btn.setButtonText(msg.btnImportJson).onClick(() => this.triggerImportJson())
      )
      .addButton(btn =>
        btn.setButtonText(msg.btnExportSummary).onClick(() => {
          void this.plugin.exportAllAnnotationsSummary();
        })
      );

    new Setting(containerEl).setName(msg.headingAnnotatedPages).setHeading();

    if (!stats.pages.length) {
      containerEl.createDiv({
        cls: 'pagetint-settings-notice',
        text: msg.emptyPagesNotice,
      });
      return;
    }

    const listEl = containerEl.createDiv({ cls: 'pagetint-settings-pages' });
    for (const page of stats.pages) {
      const row = listEl.createDiv({ cls: 'pagetint-settings-page-row' });
      const info = row.createDiv({ cls: 'pagetint-settings-page-info' });
      info.createDiv({ cls: 'pagetint-settings-page-title', text: page.title });
      info.createDiv({
        cls: 'pagetint-settings-page-sub',
        text: msg.pageSubStats(page.vaultPath || page.url, page.marks, page.comments),
      });

      const acts = row.createDiv({ cls: 'pagetint-settings-page-actions' });
      if (page.vaultPath) {
        const openBtn = acts.createEl('button', { text: msg.btnOpen });
        const targetPath = page.vaultPath;
        openBtn.addEventListener('click', () => {
          void this.plugin.openVaultHtmlPath(targetPath);
        });
      }
      const delBtn = acts.createEl('button', { cls: 'pagetint-settings-danger', text: msg.btnClear });
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(msg.confirmClearPage(page.title, page.marks))) return;
        await this.plugin.storageRemove(page.keys);
        new Notice(msg.noticePageCleared(page.marks));
        this.display();
      });
    }
  }

  private renderStatCard(parent: HTMLElement, label: string, value: string): void {
    const card = parent.createDiv({ cls: 'pagetint-settings-card' });
    card.createDiv({ cls: 'pagetint-settings-card-label', text: label });
    card.createDiv({ cls: 'pagetint-settings-card-value', text: value });
  }

  private triggerImportJson(): void {
    const msg = getMessages();
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const result = await this.plugin.importBackupJsonText(await file.text());
        new Notice(msg.noticeImportedBackup(result.added, result.skipped));
        this.display();
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        new Notice(msg.noticeImportFailed(errMsg));
      }
    });
    input.click();
  }
}
