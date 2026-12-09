import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STATS_REFRESH_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
export const CODE_FREQUENCY_RETRY_DELAYS_MS = [5000, 15000, 30000, 60000];

const API = 'https://api.github.com';
const GRAPHQL_API = `${API}/graphql`;
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const defaultOutputPath = path.resolve(scriptDirectory, '../public/stats.json');

export function isRefreshDue(stats, now = new Date(), force = false) {
  if (force) {
    return true;
  }

  const generatedAt = Date.parse(stats?.generatedAt ?? '');
  const currentTime = now instanceof Date ? now.getTime() : now;

  return !Number.isFinite(generatedAt) || currentTime - generatedAt >= STATS_REFRESH_INTERVAL_MS;
}

async function readPreviousStats(outputPath) {
  try {
    return JSON.parse(await readFile(outputPath, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') {
      return null;
    }

    throw error;
  }
}

async function githubRest(endpoint, headers, fetchImpl) {
  const response = await fetchImpl(`${API}${endpoint}`, { headers });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub REST API ${response.status}: ${text}`);
  }

  return response.json();
}

async function githubGraphQL(query, variables, headers, fetchImpl) {
  const response = await fetchImpl(GRAPHQL_API, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GitHub GraphQL API ${response.status}: ${text}`);
  }

  const result = await response.json();

  if (result.errors) {
    throw new Error(`GraphQL Errors: ${JSON.stringify(result.errors)}`);
  }

  return result.data;
}

async function fetchUser(username, headers, fetchImpl) {
  const query = `
    query($username: String!) {
      user(login: $username) {
        name
        contributionsCollection {
          commitContributionsByRepository(maxRepositories: 100) {
            repository {
              name
            }
            contributions(first: 100) {
              nodes {
                commitCount
                occurredAt
                isRestricted
              }
            }
          }
        }
        pullRequests(first: 1) {
          totalCount
        }
        issues(first: 1) {
          totalCount
        }
        followers {
          totalCount
        }
        repositories(
          first: 100
          ownerAffiliations: OWNER
          orderBy: { field: STARGAZERS, direction: DESC }
        ) {
          nodes {
            name
            url
            description
            stargazerCount
            forkCount
            isPrivate
            isFork
            updatedAt
            languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
              edges {
                size
                node {
                  name
                }
              }
            }
          }
        }
      }
    }
  `;

  return githubGraphQL(query, { username }, headers, fetchImpl);
}

function getWeekStart(dateString) {
  const date = new Date(dateString);
  const day = date.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;

  date.setUTCDate(date.getUTCDate() + diff);

  return date.toISOString().split('T')[0];
}

function fetchWeeklyCommits(user) {
  const weekly = {};
  const repositories = user.contributionsCollection.commitContributionsByRepository ?? [];

  for (const repository of repositories) {
    for (const contribution of repository.contributions.nodes) {
      const week = getWeekStart(contribution.occurredAt);
      weekly[week] = (weekly[week] ?? 0) + contribution.commitCount;
    }
  }

  return Object.entries(weekly)
    .map(([week, count]) => ({ week, count }))
    .sort((a, b) => new Date(a.week) - new Date(b.week));
}

export async function fetchWeeklyCodeFrequency(
  repositories,
  {
    username,
    headers,
    fetchImpl = fetch,
    sleep = (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
  },
) {
  const eligibleRepositories = repositories.filter(
    (repository) => !repository.isPrivate && !repository.isFork,
  );

  const results = await Promise.all(
    eligibleRepositories.map(async (repository) => {
      for (let attempt = 0; attempt <= CODE_FREQUENCY_RETRY_DELAYS_MS.length; attempt++) {
        try {
          const response = await fetchImpl(
            `${API}/repos/${encodeURIComponent(username)}/${encodeURIComponent(repository.name)}/stats/code_frequency`,
            { headers },
          );

          if (response.status === 202) {
            if (attempt === CODE_FREQUENCY_RETRY_DELAYS_MS.length) {
              console.warn(
                `Code frequency remained unavailable for ${repository.name} after retries`,
              );
              return { complete: false, data: [] };
            }

            const delay = CODE_FREQUENCY_RETRY_DELAYS_MS[attempt];
            console.log(`Retrying code frequency for ${repository.name} in ${delay / 1000}s`);
            await sleep(delay);
            continue;
          }

          if (response.status === 204) {
            return { complete: true, data: [] };
          }

          if (!response.ok) {
            console.warn(
              `Could not fetch code frequency for ${repository.name}: ${response.status}`,
            );
            return { complete: false, data: [] };
          }

          const data = await response.json();

          if (
            !Array.isArray(data) ||
            data.some(
              (week) =>
                !Array.isArray(week) ||
                week.length < 3 ||
                !Number.isFinite(week[0]) ||
                !Number.isFinite(week[1]) ||
                !Number.isFinite(week[2]),
            )
          ) {
            console.warn(`Invalid code frequency response for ${repository.name}`);
            return { complete: false, data: [] };
          }

          return { complete: true, data };
        } catch (error) {
          console.warn(`Could not fetch code frequency for ${repository.name}:`, error.message);
          return { complete: false, data: [] };
        }
      }

      return { complete: false, data: [] };
    }),
  );

  const weekly = {};

  for (const result of results) {
    if (!result.complete) {
      continue;
    }

    for (const [timestamp, additions, rawDeletions] of result.data) {
      const week = new Date(timestamp * 1000).toISOString().split('T')[0];
      weekly[week] ??= { additions: 0, deletions: 0 };
      weekly[week].additions += additions;
      weekly[week].deletions += Math.abs(rawDeletions);
    }
  }

  return {
    activity: Object.entries(weekly)
      .map(([week, values]) => ({ week, ...values }))
      .sort((a, b) => new Date(a.week) - new Date(b.week)),
    complete: results.every((result) => result.complete),
  };
}

export async function updateGithubStats({
  outputPath = defaultOutputPath,
  username = process.env.GITHUB_USERNAME ?? 'AnsBenO',
  token = process.env.GITHUB_TOKEN,
  force = false,
  fetchImpl = fetch,
  sleep,
  now = () => new Date(),
}) {
  const previousStats = await readPreviousStats(outputPath);
  const startedAt = now();

  if (!isRefreshDue(previousStats, startedAt, force)) {
    console.log('GitHub statistics are up to date; next refresh is due after 30 days.');
    return { updated: false };
  }

  if (!token) {
    throw new Error('GITHUB_TOKEN is required to fetch GitHub statistics.');
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-stats-updater',
  };
  const data = await fetchUser(username, headers, fetchImpl);
  const user = data.user;

  if (!user) {
    throw new Error(`GitHub user '${username}' not found.`);
  }

  const profile = await githubRest(`/users/${username}`, headers, fetchImpl);
  const repositories = [];
  const languageMap = {};
  let totalStars = 0;
  let totalForks = 0;

  for (const repository of user.repositories.nodes) {
    totalStars += repository.stargazerCount;
    totalForks += repository.forkCount;

    repositories.push({
      name: repository.name,
      url: repository.url,
      description: repository.description,
      stars: repository.stargazerCount,
      forks: repository.forkCount,
      language: repository.languages.edges[0]?.node.name ?? null,
      isFork: repository.isFork,
      updatedAt: repository.updatedAt,
    });

    for (const language of repository.languages.edges) {
      languageMap[language.node.name] = (languageMap[language.node.name] ?? 0) + language.size;
    }
  }

  const codeFrequencyResult = await fetchWeeklyCodeFrequency(user.repositories.nodes, {
    username,
    headers,
    fetchImpl,
    ...(sleep ? { sleep } : {}),
  });
  const codeActivity = codeFrequencyResult.activity;

  if (!codeFrequencyResult.complete) {
    if (Array.isArray(previousStats?.codeActivity) && previousStats.codeActivity.length > 0) {
      console.warn(
        'Code frequency is incomplete; leaving the previously published stats file untouched.',
      );
    }

    throw new Error('Code frequency is unavailable; refusing to publish an incomplete result.');
  } else if (
    codeActivity.length === 0 &&
    Array.isArray(previousStats?.codeActivity) &&
    previousStats.codeActivity.length > 0
  ) {
    console.warn(
      'Code frequency returned no activity; leaving the previously published stats file untouched.',
    );
    throw new Error(
      'Code frequency unexpectedly returned no activity; refusing to replace populated previous data.',
    );
  }

  const stats = {
    generatedAt: now().toISOString(),
    username,
    name: user.name,
    followers: user.followers.totalCount,
    following: profile.following,
    publicRepositories: profile.public_repos,
    commits: fetchWeeklyCommits(user),
    prs: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    stars: totalStars,
    forks: totalForks,
    repositories,
    codeActivity,
    languages: Object.entries(languageMap)
      .map(([name, size]) => ({ name, size }))
      .sort((a, b) => b.size - a.size),
  };

  const temporaryPath = `${outputPath}.tmp`;
  await writeFile(temporaryPath, `${JSON.stringify(stats, null, 2)}\n`, 'utf8');
  await rename(temporaryPath, outputPath);
  console.log(`Updated GitHub statistics at ${outputPath}.`);

  return { updated: true, stats };
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  updateGithubStats({
    force: process.argv.includes('--force') || process.env.FORCE_REFRESH === 'true',
  }).catch((error) => {
    console.error('Failed to update GitHub statistics:', error);
    process.exitCode = 1;
  });
}
