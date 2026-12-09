import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  CODE_FREQUENCY_RETRY_DELAYS_MS,
  fetchWeeklyCodeFrequency,
  isRefreshDue,
  updateGithubStats,
} from './update-github-stats.mjs';

const now = new Date('2026-12-09T12:00:00.000Z');
const validRepo = { name: 'portfolio', isPrivate: false, isFork: false };

test('refresh is due at 30 days, but not before; force and missing dates are due', () => {
  const generatedAt = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();

  assert.equal(isRefreshDue({ generatedAt }, now), false);
  assert.equal(isRefreshDue({ generatedAt: thirtyDaysAgo }, now), true);
  assert.equal(isRefreshDue({ generatedAt }, now, true), true);
  assert.equal(isRefreshDue({}, now), true);
  assert.equal(isRefreshDue({ generatedAt: 'not-a-date' }, now), true);
});

test('code-frequency retries HTTP 202 and aggregates additions/deletions', async () => {
  let requests = 0;
  const delays = [];
  const result = await fetchWeeklyCodeFrequency(
    [validRepo, { name: 'fork', isPrivate: false, isFork: true }],
    {
      username: 'AnsBenO',
      headers: {},
      sleep: async (delay) => delays.push(delay),
      fetchImpl: async () => {
        requests++;
        if (requests === 1) {
          return { status: 202, ok: false };
        }

        return {
          status: 200,
          ok: true,
          async json() {
            return [[1796688000, 12, -5]];
          },
        };
      },
    },
  );

  assert.equal(requests, 2);
  assert.deepEqual(delays, [CODE_FREQUENCY_RETRY_DELAYS_MS[0]]);
  assert.equal(result.complete, true);
  assert.equal(result.activity[0].additions, 12);
  assert.equal(result.activity[0].deletions, 5);
});

test('incomplete code frequency leaves a populated previous snapshot unchanged', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'portfolio-stats-test-'));
  const outputPath = path.join(directory, 'stats.json');
  const previousActivity = [{ week: '2026-01-05', additions: 9, deletions: 3 }];
  const previousStats = {
    generatedAt: '2026-10-01T00:00:00.000Z',
    codeActivity: previousActivity,
  };
  await writeFile(outputPath, JSON.stringify(previousStats));
  let codeFrequencyRequests = 0;

  try {
    await assert.rejects(
      updateGithubStats({
        outputPath,
        username: 'AnsBenO',
        token: 'test-token',
        now: () => now,
        sleep: async () => {},
        fetchImpl: async (url) => {
          if (url.endsWith('/graphql')) {
            return {
              ok: true,
              async json() {
                return {
                  data: {
                    user: {
                      name: 'Test',
                      contributionsCollection: { commitContributionsByRepository: [] },
                      pullRequests: { totalCount: 0 },
                      issues: { totalCount: 0 },
                      followers: { totalCount: 8 },
                      repositories: {
                        nodes: [
                          {
                            ...validRepo,
                            url: 'https://github.com/AnsBenO/portfolio',
                            description: null,
                            stargazerCount: 2,
                            forkCount: 0,
                            updatedAt: '2026-12-01T00:00:00Z',
                            languages: { edges: [] },
                          },
                        ],
                      },
                    },
                  },
                };
              },
            };
          }

          if (url.endsWith('/users/AnsBenO')) {
            return {
              ok: true,
              async json() {
                return { following: 10, public_repos: 1 };
              },
            };
          }

          codeFrequencyRequests++;
          return { status: 202, ok: false };
        },
      }),
      /refusing to publish an incomplete result/,
    );

    assert.equal(codeFrequencyRequests, CODE_FREQUENCY_RETRY_DELAYS_MS.length + 1);
    assert.equal(await readFile(outputPath, 'utf8'), JSON.stringify(previousStats));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a fresh snapshot skips GitHub requests unless forced', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'portfolio-stats-test-'));
  const outputPath = path.join(directory, 'stats.json');
  const generatedAt = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString();
  await writeFile(outputPath, JSON.stringify({ generatedAt, followers: 8 }));

  try {
    const result = await updateGithubStats({
      outputPath,
      now: () => now,
      fetchImpl: async () => {
        throw new Error('Should not fetch while snapshot is fresh.');
      },
    });

    assert.deepEqual(result, { updated: false });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('a forced refresh updates a fresh snapshot and its successful timestamp', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'portfolio-stats-test-'));
  const outputPath = path.join(directory, 'stats.json');
  const generatedAt = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000).toISOString();
  await writeFile(outputPath, JSON.stringify({ generatedAt, codeActivity: [], followers: 1 }));

  try {
    const result = await updateGithubStats({
      outputPath,
      username: 'AnsBenO',
      token: 'test-token',
      force: true,
      now: () => now,
      fetchImpl: async (url) => {
        if (url.endsWith('/graphql')) {
          return {
            ok: true,
            async json() {
              return {
                data: {
                  user: {
                    name: 'Test',
                    contributionsCollection: { commitContributionsByRepository: [] },
                    pullRequests: { totalCount: 2 },
                    issues: { totalCount: 3 },
                    followers: { totalCount: 8 },
                    repositories: {
                      nodes: [
                        {
                          ...validRepo,
                          url: 'https://github.com/AnsBenO/portfolio',
                          description: null,
                          stargazerCount: 2,
                          forkCount: 0,
                          updatedAt: '2026-12-01T00:00:00Z',
                          languages: { edges: [] },
                        },
                      ],
                    },
                  },
                },
              };
            },
          };
        }

        if (url.endsWith('/users/AnsBenO')) {
          return {
            ok: true,
            async json() {
              return { following: 10, public_repos: 1 };
            },
          };
        }

        return {
          status: 200,
          ok: true,
          async json() {
            return [[1796688000, 12, -5]];
          },
        };
      },
    });

    const savedStats = JSON.parse(await readFile(outputPath, 'utf8'));
    assert.equal(result.updated, true);
    assert.equal(savedStats.generatedAt, now.toISOString());
    assert.equal(savedStats.followers, 8);
    assert.equal(savedStats.prs, 2);
    assert.equal(savedStats.issues, 3);
    assert.equal(savedStats.codeActivity[0].additions, 12);
    assert.equal(savedStats.codeActivity[0].deletions, 5);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('incomplete first refresh fails without replacing the snapshot', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'portfolio-stats-test-'));
  const outputPath = path.join(directory, 'stats.json');
  const previousContent = JSON.stringify({
    generatedAt: '2026-10-01T00:00:00.000Z',
    codeActivity: [],
    followers: 1,
  });
  await writeFile(outputPath, previousContent);

  try {
    await assert.rejects(
      updateGithubStats({
        outputPath,
        username: 'AnsBenO',
        token: 'test-token',
        now: () => now,
        sleep: async () => {},
        fetchImpl: async (url) => {
          if (url.endsWith('/graphql')) {
            return {
              ok: true,
              async json() {
                return {
                  data: {
                    user: {
                      name: 'Test',
                      contributionsCollection: { commitContributionsByRepository: [] },
                      pullRequests: { totalCount: 0 },
                      issues: { totalCount: 0 },
                      followers: { totalCount: 8 },
                      repositories: {
                        nodes: [
                          {
                            ...validRepo,
                            url: 'https://github.com/AnsBenO/portfolio',
                            description: null,
                            stargazerCount: 0,
                            forkCount: 0,
                            updatedAt: '2026-12-01T00:00:00Z',
                            languages: { edges: [] },
                          },
                        ],
                      },
                    },
                  },
                };
              },
            };
          }

          if (url.endsWith('/users/AnsBenO')) {
            return {
              ok: true,
              async json() {
                return { following: 10, public_repos: 1 };
              },
            };
          }

          return { status: 202, ok: false };
        },
      }),
      /refusing to publish an incomplete result/,
    );

    assert.equal(await readFile(outputPath, 'utf8'), previousContent);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
