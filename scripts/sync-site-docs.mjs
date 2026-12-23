import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const DOCS_DIR = path.join(process.cwd(), 'docs', 'site-search');
const BUCKET = 'bank-site-docs';
const INSTANCE_ID = 'bank-site-search';

async function main() {
  const entries = await fs.readdir(DOCS_DIR, { withFileTypes: true });
  const files = entries.filter((e) => e.isFile() && e.name.endsWith('.md')).map((e) => e.name);

  if (files.length === 0) {
    throw new Error(`No Markdown files found in ${DOCS_DIR}`);
  }

  console.log(`Uploading ${files.length} site-search docs to R2 bucket "${BUCKET}"...`);
  for (const name of files) {
    const fullPath = path.join(DOCS_DIR, name);
    await execFileAsync(
      'cf.cmd',
      ['r2', 'objects', 'put', name, '--bucket-name', BUCKET, '--content-type', 'text/markdown', '--file', fullPath],
      { shell: true, windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    console.log(`  uploaded: ${name}`);
  }

  if (process.argv.includes('--sync')) {
    console.log(`Triggering AI Search sync job on "${INSTANCE_ID}"...`);
    const { stdout } = await execFileAsync(
      'cf.cmd',
      ['ai-search', 'jobs', 'create', INSTANCE_ID],
      { shell: true, windowsHide: true, maxBuffer: 1024 * 1024 }
    );
    console.log(stdout.trim());
  } else {
    console.log(`\nDone (${files.length}/${files.length}). Pass --sync or wait for scheduled sync to refresh "${INSTANCE_ID}".`);
  }
}

main().catch((err) => {
  console.error(err.stderr || err.message || err);
  process.exit(1);
});
