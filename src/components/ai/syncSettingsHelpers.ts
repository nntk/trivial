import type { CompanionSyncConfig, GitHubSyncConfig } from '../../types';

export interface GitHubDraftFields {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  token: string;
}

export interface CompanionDraftFields {
  baseUrl: string;
  token: string;
}

export function buildCommittedGitHubConfig(
  current: GitHubSyncConfig,
  draft: GitHubDraftFields,
  patch?: Partial<GitHubSyncConfig>
): GitHubSyncConfig {
  return {
    ...current,
    owner: draft.owner,
    repo: draft.repo,
    branch: draft.branch,
    filePath: draft.filePath,
    token: draft.token,
    ...(patch || {})
  };
}

export function buildCommittedCompanionConfig(
  current: CompanionSyncConfig,
  draft: CompanionDraftFields,
  patch?: Partial<CompanionSyncConfig>
): CompanionSyncConfig {
  return {
    ...current,
    baseUrl: draft.baseUrl,
    token: draft.token,
    ...(patch || {})
  };
}
