import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { createApp } from '../app.js';
import { env } from '../config/env.js';
import { MAX_MARKDOWN_IMAGE_BYTES, saveMarkdownImage } from './markdownImageStorage.js';

const fixtures = [
  ['png', 'image/png', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR4kAAAAASUVORK5CYII='],
  ['webp', 'image/webp', 'UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'],
  ['gif', 'image/gif', 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='],
  ['jpg', 'image/jpeg', '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEAAAAAAAAAAAAAAAAAAAAA/8QAFBEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCfA//Z']
];
const originalRoot = env.uploadDir;
let root: string;
before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'qanda-markdown-'));
  env.uploadDir = root;
});
after(async () => {
  env.uploadDir = originalRoot;
  if (root) await fs.rm(root, { recursive: true });
});

test('Markdown pictures are stored byte-for-byte under /uploads/markdown with stable URLs', async () => {
  for (const [extension, mime, base64] of fixtures) {
    const bytes = Buffer.from(base64, 'base64');
    const [url, duplicate] = await Promise.all([saveMarkdownImage(bytes, mime), saveMarkdownImage(bytes, mime)]);
    assert.equal(url, duplicate);
    assert.match(url, /^\/uploads\/markdown\/[0-9a-f]{64}\.(png|jpg|webp|gif)$/);
    assert.equal(path.extname(url), '.' + extension);
    assert.deepEqual(await fs.readFile(path.join(root, 'markdown', path.basename(url))), bytes);
  }
  assert.equal((await fs.readdir(path.join(root, 'markdown'))).length, fixtures.length);
});

test('Markdown upload rejects empty, oversized, unsupported, mislabeled or truncated images', async () => {
  const files = await fs.readdir(root, { recursive: true });
  await assert.rejects(saveMarkdownImage(Buffer.alloc(0), 'image/png'), { status: 400 });
  await assert.rejects(saveMarkdownImage(Buffer.alloc(MAX_MARKDOWN_IMAGE_BYTES + 1), 'image/png'), { status: 413 });
  await assert.rejects(saveMarkdownImage(Buffer.from('<svg/>'), 'image/svg+xml'), { status: 415 });
  await assert.rejects(saveMarkdownImage(Buffer.from(fixtures[0][2], 'base64'), 'image/jpeg'), { status: 400 });
  for (const [, mime, base64] of fixtures) {
    const incomplete = Buffer.from(base64, 'base64').subarray(0, 15);
    await assert.rejects(saveMarkdownImage(incomplete, mime), { status: 400 });
  }
  assert.deepEqual(await fs.readdir(root, { recursive: true }), files);
});

test('Markdown images can be read via the shared static endpoint but anonymous uploads require login', async t => {
  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => new Promise<void>(resolve => server.close(() => resolve())));
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address === 'object');
  const base = 'http://127.0.0.1:' + address.port;
  const bytes = Buffer.from(fixtures[0][2], 'base64');
  const upload = await fetch(base + '/api/admin/markdown/images', {
    method: 'POST', headers: { 'Content-Type': 'image/png', 'X-Qanda-Client': 'admin' }, body: bytes
  });
  assert.equal(upload.status, 401);
  const url = await saveMarkdownImage(bytes, 'image/png');
  const read = await fetch(base + url);
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await read.arrayBuffer()), bytes);
});
