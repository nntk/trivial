import { describe, expect, it } from 'vitest';
import {
  buildCommittedCompanionConfig,
  buildCommittedGitHubConfig
} from '../../components/ai/syncSettingsHelpers';
import type { CompanionSyncConfig, GitHubSyncConfig } from '../../types';

describe('syncSettingsHelpers', () => {
  it('commits GitHub draft fields and applies optional patch overrides', () => {
    const current: GitHubSyncConfig = {
      enabled: false,
      owner: 'old',
      repo: 'old-repo',
      branch: 'main',
      filePath: 'trivial-sync.json',
      token: 'old-tok',
      sessionOnly: false,
      autoSync: false
    };
    const next = buildCommittedGitHubConfig(
      current,
      {
        owner: 'alice',
        repo: 'math-progress',
        branch: 'develop',
        filePath: 'data/sync.json',
        token: 'github_pat_123'
      },
      { enabled: true, autoSync: true }
    );
    expect(next).toEqual({
      enabled: true,
      owner: 'alice',
      repo: 'math-progress',
      branch: 'develop',
      filePath: 'data/sync.json',
      token: 'github_pat_123',
      sessionOnly: false,
      autoSync: true
    });
  });

  it('commits Companion draft fields and applies optional patch overrides', () => {
    const current: CompanionSyncConfig = {
      enabled: false,
      baseUrl: 'http://127.0.0.1:43123',
      token: '',
      includeProofImage: false
    };
    const next = buildCommittedCompanionConfig(
      current,
      {
        baseUrl: 'http://127.0.0.1:45000',
        token: 'secret-token'
      },
      { enabled: true, includeProofImage: true }
    );
    expect(next).toEqual({
      enabled: true,
      baseUrl: 'http://127.0.0.1:45000',
      token: 'secret-token',
      includeProofImage: true
    });
  });
});
