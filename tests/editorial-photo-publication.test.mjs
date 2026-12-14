import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, cp, symlink, writeFile, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join, dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const suites = ['tests/editorial-content.test.mjs', 'tests/image-framing.test.mjs'];
const editableFiles = ['src/content/home.json', 'src/content/pages/climatisation.json'];

async function workspace(t) {
  const project = await mkdtemp(join(tmpdir(), 'jlm-editorial-photo-regression-'));
  t.after(() => rm(project, {recursive:true, force:true}));
  // Only public sources and test dependencies are copied. No private configuration,
  // private files, previous build, deployment state or credentials are required.
  await Promise.all([
    cp(join(root, 'src'), join(project, 'src'), {recursive:true}),
    cp(join(root, 'design/accueil/assets'), join(project, 'design/accueil/assets'), {recursive:true}),
    mkdir(join(project, 'scripts'), {recursive:true}),
    mkdir(join(project, 'tests'), {recursive:true})
  ]);
  await cp(join(root, 'scripts/prepare-media.mjs'), join(project, 'scripts/prepare-media.mjs'));
  await cp(join(root, 'tests/helpers'), join(project, 'tests/helpers'), {recursive:true});
  for (const file of suites) await cp(join(root, file), join(project, file));
  await writeFile(join(project, 'package.json'), '{"type":"module"}\n');
  await symlink(join(root, 'node_modules'), join(project, 'node_modules'), 'dir');
  return project;
}

async function editJson(project, file, edit) {
  const path = join(project, file);
  const data = JSON.parse(await readFile(path, 'utf8'));
  edit(data);
  await writeFile(path, JSON.stringify(data, null, 2) + '\n');
}

function runRenderingSuites(project) {
  const env = {...process.env};
  // A nested runner must start independently of the parent node:test process.
  delete env.NODE_TEST_CONTEXT;
  return spawnSync(process.execPath, [
    '--test', '--test-reporter=tap', '--test-concurrency=1', ...suites
  ], {cwd:project, env, encoding:'utf8', timeout:120_000, maxBuffer:2 * 1024 * 1024});
}

function assertRenderingSuitesPassed(result) {
  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  assert.equal(result.error, undefined, output || result.error?.message);
  assert.equal(result.signal, null, output);
  assert.equal(result.status, 0, output);
  // A zero exit code alone must not accept a missing, skipped or cancelled suite.
  assert.match(result.stdout, /^TAP version 13$/m, output);
  assert.match(result.stdout, /# Subtest: Une modification éditoriale est rendue comme du texte/, output);
  assert.match(result.stdout, /# Subtest: les positions et le zoom restent numériques/, output);
  const count = Number(/^# tests (\d+)$/m.exec(result.stdout)?.[1]);
  const passed = Number(/^# pass (\d+)$/m.exec(result.stdout)?.[1]);
  assert.ok(Number.isInteger(count) && count > 0, output);
  assert.equal(passed, count, output);
  for (const key of ['fail', 'cancelled', 'skipped', 'todo']) {
    assert.match(result.stdout, new RegExp(`^# ${key} 0$`, 'm'), output);
  }
}

const scenarios = [
  {
    name:'Ajouter une vraie photo à la galerie sans width, height ni srcset',
    async edit(project) {
      const uploads = join(project, 'src/assets/uploads');
      await mkdir(uploads, {recursive:true});
      const filename = `codex-regression-${randomUUID()}.png`;
      const photo = await sharp({create:{width:96, height:64, channels:3, background:{r:30,g:100,b:160}}})
        .png().toBuffer();
      await writeFile(join(uploads, filename), photo, {flag:'wx'});
      await editJson(project, 'src/content/home.json', home => {
        home.gallery = {...home.gallery, images:[...(home.gallery?.images || []), {
          src:`/assets/uploads/${filename}`,
          alt:'Photo ajoutée dans la galerie par le test',
          caption:'Une photo sans dimensions calculées dans le contenu éditorial.',
          fit:'cover',
          framing:{x:23,y:71,zoom:1.4}
        }]};
      });
    }
  },
  {
    name:'Supprimer toutes les photos de la section s2 de climatisation',
    async edit(project) {
      await editJson(project, 'src/content/pages/climatisation.json', page => {
        const section = page.sections.find(section => section.id === 's2');
        assert.ok(section, 'L’ancre historique s2 doit exister.');
        section.images = [];
      });
    }
  },
  {
    name:'Vider entièrement la galerie de l’accueil',
    async edit(project) {
      await editJson(project, 'src/content/home.json', home => {
        home.gallery = {...home.gallery, images:[]};
      });
    }
  }
];

test('Les suites exécutées avant publication acceptent les modifications de photos autorisées', {timeout:420_000}, async t => {
  for (const scenario of scenarios) await t.test(scenario.name, async t => {
    const project = await workspace(t);
    await scenario.edit(project);
    const expectedContent = await Promise.all(editableFiles.map(file => readFile(join(project, file), 'utf8')));
    // Run the actual suites, before any build, against the modified on-disk JSON.
    // Listing the two files explicitly also prevents recursive execution here.
    assertRenderingSuitesPassed(runRenderingSuites(project));
    const actualContent = await Promise.all(editableFiles.map(file => readFile(join(project, file), 'utf8')));
    assert.deepEqual(actualContent, expectedContent, 'Les tests ne doivent pas réécrire les contenus administrables.');
  });
});
