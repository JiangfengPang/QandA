import { request } from '../../api/request';

export const imageFormats = 'image/png,image/jpeg,image/webp,image/gif';

export function validateImage(file: File) {
  if (!imageFormats.split(',').includes(file.type) && file.type !== 'image/jpg') {
    throw new Error('请选择 PNG、JPG、WebP 或 GIF 图片');
  }
  if (!file.size) throw new Error('图片文件为空');
  if (file.size > 5 * 1024 * 1024) throw new Error('单张图片不能超过 5 MB');
}

export function imageMarkdown(name: string, url: string) {
  const label = name.replace(/\.[^.]+$/, '').replace(/[\r\n]/g, ' ').trim().slice(0, 90)
    .replace(/[\\[\]`*_!<>]/g, '\\$&');
  return '![' + (label || '插图') + '](' + url + ')';
}

export async function uploadImage(file: File, signal: AbortSignal) {
  validateImage(file);
  const { url } = await request<{ url: string }>('/admin/markdown/images', {
    method: 'POST', body: file, headers: { 'Content-Type': file.type }, signal
  });
  return imageMarkdown(file.name, url);
}
