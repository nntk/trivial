// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { getUiText } from '../../i18n';
import { SyncSettingsSection } from '../ai/SyncSettingsSection';
import type { CompanionSyncConfig, CourseData, GitHubSyncConfig } from '../../types';

const baseGh: GitHubSyncConfig = {
  enabled: false,
  owner: '',
  repo: '',
  branch: 'main',
  filePath: 'trivial-sync.json',
  token: '',
  sessionOnly: true,
  autoSync: false
};

const baseComp: CompanionSyncConfig = {
  enabled: false,
  baseUrl: 'http://127.0.0.1:43123',
  token: '',
  includeProofImage: false
};

describe('SyncSettingsSection unsaved-draft auto-commit', () => {
  afterEach(() => {
    cleanup();
  });
  it('commits unsaved GitHub draft fields immediately when clicking Sync Now or toggling Auto-Sync', async () => {
    const onUpdateGitHubConfig = vi.fn();
    const onGitHubSyncNow = vi.fn(async () => ({ ok: true, msg: 'Synced!' }));
    const onGitHubManualPull = vi.fn(async () => ({
      ok: false as const,
      error: 'Not found'
    }));

    render(
      <SyncSettingsSection
        companionConfig={baseComp}
        companionStatus="off"
        onUpdateCompanionConfig={vi.fn()}
        githubConfig={baseGh}
        onUpdateGitHubConfig={onUpdateGitHubConfig}
        onGitHubSyncNow={onGitHubSyncNow}
        onGitHubManualPull={onGitHubManualPull}
        courses={[] as CourseData[]}
        progressByCourse={{}}
        locale="en"
        t={{
          ...getUiText('de'),
          syncNowBtn: 'Sync Now',
          syncPullBtn: 'Pull & Preview',
          syncAutoToggleLabel: 'Auto-Sync with GitHub'
        }}
      />
    );

    const ownerInput = screen.getByPlaceholderText('owner');
    const repoInput = screen.getByPlaceholderText('trivial-sync');
    const tokenInput = screen.getByPlaceholderText('github_pat_...');

    fireEvent.change(ownerInput, { target: { value: 'alice' } });
    fireEvent.change(repoInput, { target: { value: 'my-sync' } });
    fireEvent.change(tokenInput, { target: { value: 'github_pat_abc' } });

    // Click Sync Now WITHOUT clicking Save first
    const syncBtn = screen.getByRole('button', { name: /Sync Now/i });
    fireEvent.click(syncBtn);

    await waitFor(() => {
      expect(onUpdateGitHubConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          owner: 'alice',
          repo: 'my-sync',
          token: 'github_pat_abc'
        })
      );
      expect(onGitHubSyncNow).toHaveBeenCalledWith(
        expect.objectContaining({
          owner: 'alice',
          repo: 'my-sync',
          token: 'github_pat_abc'
        })
      );
    });

    // Toggling Auto-Sync also preserves draft fields
    const autoCheckbox = screen.getByRole('checkbox', { name: /Auto-Sync with GitHub/i });
    fireEvent.click(autoCheckbox);
    expect(onUpdateGitHubConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({
        owner: 'alice',
        repo: 'my-sync',
        token: 'github_pat_abc',
        enabled: true,
        autoSync: true
      })
    );
  });
});
