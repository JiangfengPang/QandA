import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http.js';
import { isSupportedImageBuffer } from './avatarStorage.js';

export const MAX_MARKDOWN_IMAGE_BYTES = 5 * 1024 * 1024;
const extensions = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif']
]);

// Check both the format signature and its container markers. No client-provided
// filename or extension is used for a publicly served file.
function matchesFormat(bytes: Buffer, extension: string) {
  if (extension === 'gif') {
    return bytes.length >= 26
      && ['GIF87a', 'GIF89a'].includes(bytes.toString('latin1', 0, 6))
      && bytes.readUInt16LE(6) > 0 && bytes.readUInt16LE(8) > 0
      && bytes.includes(0x2c, 13) && bytes.at(-1) === 0x3b;
  }
  if (!isSupportedImageBuffer(bytes, extension)) return false;
  if (extension === 'png') {
    return bytes.length >= 57 && bytes.readUInt32BE(8) === 13
      && bytes.toString('latin1', 12, 16) === 'IHDR'
      && bytes.readUInt32BE(16) > 0 && bytes.readUInt32BE(20) > 0
      && bytes.includes('IDAT', 33) && bytes.toString('latin1', bytes.length - 8, bytes.length - 4) === 'IEND';
  }
  if (extension === 'jpg') {
    const scan = bytes.indexOf(Buffer.from([0xff, 0xda]));
    return bytes.length >= 32 && scan >= 2 && bytes.includes(Buffer.from([0xff, 0xd9]), scan + 2);
  }
  return bytes.length >= 26 && bytes.readUInt32LE(4) === bytes.length - 8
    && ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('latin1', 12, 16));
}

export async function saveMarkdownImage(bytes: unknown, contentType?: string) {
  const extension = extensions.get(contentType?.split(';')[0].trim().toLowerCase() || '');
  if (!extension) throw new HttpError('仅支持 PNG、JPG、WebP 或 GIF 图片', 415);
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw new HttpError('图片文件为空，请重新选择', 400);
  if (bytes.length > MAX_MARKDOWN_IMAGE_BYTES) throw new HttpError('单张图片不能超过 5 MB', 413);
  if (!matchesFormat(bytes, extension)) throw new HttpError('图片已损坏或格式与文件内容不匹配', 400);

  const directory = path.resolve(env.uploadDir, 'markdown');
  const filename = createHash('sha256').update(bytes).digest('hex') + '.' + extension;
  // Publish complete files atomically. Duplicate uploads share the same cacheable URL.
  const temporary = path.join(directory, '.' + randomUUID());
  try {
    await fs.mkdir(directory, { recursive: true });
    await fs.writeFile(temporary, bytes, { flag: 'wx' });
    await fs.rename(temporary, path.join(directory, filename));
  } catch (error) {
    await fs.unlink(temporary).catch(() => {});
    if ((error as NodeJS.ErrnoException).code === 'ENOSPC') {
      throw new HttpError('服务器存储空间不足，无法保存图片', 507);
    }
    throw new HttpError('图片保存失败，请检查服务器上传目录的写入权限', 500);
  }
  return '/uploads/markdown/' + filename;
}
