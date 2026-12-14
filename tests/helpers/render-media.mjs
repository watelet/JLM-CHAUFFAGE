import { before, after } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareMedia } from '../../scripts/prepare-media.mjs';
import { setMediaIndex } from '../../src/media.mjs';

const rootDir = fileURLToPath(new URL('../../', import.meta.url));

// Node runs each test file in its own process. Install the measured index in
// the same process as the renderer, without writing into src/ or dist/.
export function usePreparedMedia() {
  let outputDir;
  before(async () => {
    outputDir = await mkdtemp(join(tmpdir(), 'jlm-render-media-'));
    setMediaIndex(await prepareMedia({ rootDir, outputDir }));
  });
  after(async () => {
    try { setMediaIndex({}); }
    finally {
      if (outputDir) await rm(outputDir, { recursive: true, force: true });
    }
  });
}
