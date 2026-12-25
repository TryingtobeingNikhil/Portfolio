import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const owner = 'TryingtobeingNikhil';
const target = new URL('../assets/data/pull-requests.json', import.meta.url);
const query = `
query($after: String) {
  search(query: "is:pr is:merged is:public author:${owner} sort:updated-desc", type: ISSUE, first: 100, after: $after) {
    pageInfo { hasNextPage endCursor }
    nodes {
      ... on PullRequest {
        number title mergedAt additions deletions
        author { login }
        repository { nameWithOwner isPrivate owner { avatarUrl(size: 64) } }
      }
    }
  }
}`;

const entries = [];
let after;
do {
  const args = ['api', 'graphql', '-f', `query=${query}`];
  if (after) args.push('-f', `after=${after}`);
  const { data } = JSON.parse(execFileSync('gh', args, { encoding: 'utf8' }));
  for (const pull of data.search.nodes) {
    if (!pull?.mergedAt || pull.author?.login?.toLowerCase() !== owner.toLowerCase() || pull.repository?.isPrivate !== false) continue;
    entries.push({
      number: pull.number,
      title: pull.title,
      repository: pull.repository.nameWithOwner,
      mergedAt: pull.mergedAt,
      additions: pull.additions,
      deletions: pull.deletions,
      avatar: pull.repository.owner.avatarUrl,
    });
  }
  after = data.search.pageInfo.hasNextPage ? data.search.pageInfo.endCursor : null;
} while (after);

entries.sort((a, b) => b.mergedAt.localeCompare(a.mergedAt));
writeFileSync(target, `${JSON.stringify(entries, null, 2)}\n`);
console.log(`Saved ${entries.length} public merged pull requests.`);
