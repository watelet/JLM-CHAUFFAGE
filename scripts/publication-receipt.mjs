import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { canonicalJson, EDITABLE_CONTENT_FILES } from '../src/admin/publication-status.js';

const execute = promisify(execFile);
const SHA = /^[a-f0-9]{40}$/;
const hash = data => createHash('sha256').update(data).digest('hex');

/** Only public editorial inputs are fingerprinted; values never enter the receipt. */
export async function editorialDigests(projectRoot) {
  const entries = await Promise.all(EDITABLE_CONTENT_FILES.map(async file => {
    const data = JSON.parse(await readFile(resolve(projectRoot, file), 'utf8'));
    return [file, hash(canonicalJson(data))];
  }));
  return Object.fromEntries(entries);
}

/** A bounded ancestry ties a CMS publication to the actual build, including images. */
export async function publicationHistory(projectRoot, commit) {
  if (!SHA.test(commit || '')) throw new Error('PUBLICATION_COMMIT_INVALID');
  const { stdout: head } = await execute('git', ['rev-parse', 'HEAD'], { cwd: projectRoot });
  if (head.trim() !== commit) throw new Error('PUBLICATION_CHECKOUT_MISMATCH');
  const { stdout } = await execute('git', ['rev-list', '--max-count=100', commit], { cwd: projectRoot });
  const commits = stdout.trim().split('\n');
  if (!commits.length || commits.length > 100 || commits[0] !== commit || commits.some(value => !SHA.test(value)) || new Set(commits).size !== commits.length) throw new Error('PUBLICATION_HISTORY_INVALID');
  return commits;
}

export function makePublicationReceipt({ env, state, startedAt, now = new Date().toISOString(), contentDigests, files, commits, reason }) {
  if (!SHA.test(env.GITHUB_SHA || '') || !/^[0-9]+$/.test(env.GITHUB_RUN_ID || '') || !/^[0-9]+$/.test(env.GITHUB_RUN_ATTEMPT || '1')) throw new Error('PUBLICATION_RECEIPT_CONTEXT_INVALID');
  if (!['publishing', 'published', 'failed', 'superseded'].includes(state)) throw new Error('PUBLICATION_RECEIPT_STATE_INVALID');
  const receipt = { schema: 1, state, commit: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID, runAttempt: env.GITHUB_RUN_ATTEMPT || '1', startedAt, updatedAt: now };
  if (state === 'published') {
    if (!Array.isArray(commits) || !commits.includes(env.GITHUB_SHA) || commits.length > 100 || commits.some(value => !SHA.test(value))) throw new Error('PUBLICATION_HISTORY_INVALID');
    if (!contentDigests || !files) throw new Error('PUBLICATION_PROOF_REQUIRED');
    Object.assign(receipt, { publishedAt: now, contentDigests, files, commits });
  } else if (reason) {
    if (!['PUBLICATION_FAILED', 'ROLLBACK_INCOMPLETE', 'NEWER_PUBLICATION_INPUTS'].includes(reason)) throw new Error('PUBLICATION_REASON_INVALID');
    receipt.reason = reason;
  }
  return receipt;
}
