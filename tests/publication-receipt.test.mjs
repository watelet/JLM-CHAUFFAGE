import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { editorialDigests, publicationHistory, makePublicationReceipt } from '../scripts/publication-receipt.mjs';
import { EDITABLE_CONTENT_FILES, PUBLIC_ROUTES, canonicalJson, validateReceipt } from '../src/admin/publication-status.js';

const execute = promisify(execFile);
const commit = 'a'.repeat(40);
const env = { GITHUB_SHA: commit, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' };
const startedAt = '2026-12-08T17:00:00.000Z';

test('le reçu de succès du serveur respecte exactement le contrat lu par l’administration',()=>{
  const contentDigests=Object.fromEntries(EDITABLE_CONTENT_FILES.map(file=>[file,'b'.repeat(64)]));
  const files=Object.fromEntries(PUBLIC_ROUTES.map(route=>[route,'c'.repeat(64)]));
  const receipt=makePublicationReceipt({env,state:'published',startedAt,now:'2026-12-08T17:00:02.000Z',contentDigests,files,commits:[commit]});
  assert.equal(validateReceipt(receipt,Date.parse('2026-12-08T17:00:03.000Z')),receipt);
});

test('le reçu en cours ou en échec ne contient jamais une preuve de réussite', () => {
  for (const state of ['publishing', 'failed', 'superseded']) {
    const receipt = makePublicationReceipt({env, state, startedAt, contentDigests:{secret:'must not appear'}, files:{'/':'old'}, commits:[commit]});
    assert.equal(receipt.state, state);
    assert.equal(receipt.files, undefined);
    assert.equal(receipt.contentDigests, undefined);
    assert.equal(receipt.publishedAt, undefined);
    assert.equal(JSON.stringify(receipt).includes('secret'), false);
  }
  assert.throws(() => makePublicationReceipt({env, state:'published', startedAt}), /HISTORY|PROOF/);
  assert.throws(() => makePublicationReceipt({env, state:'failed', startedAt, reason:'raw private error'}), /REASON/);
});

test('le reçu ne conserve que les empreintes des vingt contenus éditables', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'jlm-receipt-inputs-'));
  try {
    for (const file of EDITABLE_CONTENT_FILES) {
      await mkdir(dirname(resolve(root,file)), {recursive:true});
      await writeFile(resolve(root,file), JSON.stringify({z:'Texte public',a:[1,{b:true}]}));
    }
    await mkdir(resolve(root,'private'), {recursive:true});
    await writeFile(resolve(root,'private/contact.php'), 'PRIVATE SMTP DO NOT READ');
    const digests = await editorialDigests(root);
    assert.equal(Object.keys(digests).length,20);
    const expected = createHash('sha256').update(canonicalJson({a:[1,{b:true}],z:'Texte public'})).digest('hex');
    for (const digest of Object.values(digests)) assert.equal(digest, expected);
    assert.equal(JSON.stringify(digests).includes('Texte public'), false);
    assert.equal(JSON.stringify(digests).includes('private'), false);
  } finally { await rm(root,{recursive:true,force:true}); }
});

test('l’historique vérifie le commit construit et contient ses parents, même si le JSON est inchangé', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'jlm-receipt-history-'));
  const git = (...args) => execute('git', args, {cwd:root});
  try {
    await git('init','--initial-branch=main');
    await git('-c','user.name=Publication test','-c','user.email=test@example.invalid','commit','--allow-empty','-m','Initial content');
    const first = (await git('rev-parse','HEAD')).stdout.trim();
    await git('-c','user.name=Publication test','-c','user.email=test@example.invalid','commit','--allow-empty','-m','Same JSON, replaced image');
    const second = (await git('rev-parse','HEAD')).stdout.trim();
    assert.deepEqual(await publicationHistory(root,second),[second,first]);
    await assert.rejects(publicationHistory(root,first),/CHECKOUT_MISMATCH/);
    await assert.rejects(publicationHistory(root,'main'),/COMMIT_INVALID/);
  } finally { await rm(root,{recursive:true,force:true}); }
});
