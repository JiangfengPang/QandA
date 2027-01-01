import { z } from 'zod';

// The deployment check and the API must use the same TLS and authentication settings.
export function readSmtpConfig(source: NodeJS.ProcessEnv) {
  const host = (source.SMTP_HOST || 'smtp.qq.com').trim().toLowerCase();
  const user = (source.SMTP_USER || '').trim();
  const pass = source.SMTP_PASS || '';
  const from = source.SMTP_FROM?.trim() || user;
  const port = Number(source.SMTP_PORT || 465);
  const secureValue = (source.SMTP_SECURE || 'true').trim().toLowerCase();
  const secure = ['true', '1', 'yes', 'on'].includes(secureValue);

  for (const [key, value] of Object.entries({ SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, SMTP_FROM: from })) {
    if (!value.trim() || /请填写|请在本地填写|你的|your_|change[_-]?me|authorization_code/i.test(value)) {
      if (source.NODE_ENV !== 'production') return undefined;
      throw new Error(`请在后端生产环境中填写 ${key}`);
    }
  }
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT 端口无效');
  if (!secure && !['false', '0', 'no', 'off'].includes(secureValue)) throw new Error('SMTP_SECURE 请填写 true 或 false');
  if (port === 465 && !secure) throw new Error('使用 465 端口时请设置 SMTP_SECURE=true');
  if (port === 587 && secure) throw new Error('使用 587 端口时请设置 SMTP_SECURE=false，启用 STARTTLS');
  if (!z.string().email().safeParse(from).success) throw new Error('SMTP_FROM 请填写单个发件邮箱地址');

  return {
    from,
    transport: {
      host, port, secure,
      requireTLS: !secure,
      // Nodemailer otherwise skips authentication if the greeting omits AUTH.
      forceAuth: host === 'smtp.qq.com',
      auth: { user, pass },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
      tls: { servername: host }
    }
  };
}
