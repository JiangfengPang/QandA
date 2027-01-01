import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readSmtpConfig } from './smtp.js';

const settings = { NODE_ENV: 'production', SMTP_USER: 'sample@qq.com', SMTP_PASS: 'test-only' };

test('QQ SMTP uses implicit TLS and authenticates with the sender mailbox by default', () => {
  const smtp = readSmtpConfig({ ...settings, SMTP_FROM: '' })!;
  assert.equal(smtp.from, settings.SMTP_USER);
  assert.equal(smtp.transport.host, 'smtp.qq.com');
  assert.equal(smtp.transport.tls.servername, 'smtp.qq.com');
  assert.equal(smtp.transport.port, 465);
  assert.equal(smtp.transport.secure, true);
  assert.equal(smtp.transport.forceAuth, true);
  assert.deepEqual(smtp.transport.auth, { user: settings.SMTP_USER, pass: settings.SMTP_PASS });
});

test('SMTP credentials are optional only outside production', () => {
  assert.equal(readSmtpConfig({ NODE_ENV: 'development' }), undefined);
  assert.equal(readSmtpConfig({ NODE_ENV: 'test' }), undefined);
  assert.throws(() => readSmtpConfig({ NODE_ENV: 'production' }), /SMTP_USER/);
  for (const pass of ['', '   ', '你的QQ邮箱授权码', 'authorization_code']) {
    assert.throws(() => readSmtpConfig({ ...settings, SMTP_PASS: pass }), /SMTP_PASS/);
  }
});

test('an explicit sender and mandatory STARTTLS work with other SMTP providers', () => {
  const smtp = readSmtpConfig({
    ...settings, SMTP_HOST: 'smtp.example.org', SMTP_USER: 'mail-account',
    SMTP_FROM: 'sender@example.org', SMTP_PORT: '587', SMTP_SECURE: 'false'
  })!;
  assert.equal(smtp.transport.tls.servername, 'smtp.example.org');
  assert.equal(smtp.transport.auth.user, 'mail-account');
  assert.equal(smtp.from, 'sender@example.org');
  assert.equal(smtp.transport.secure, false);
  assert.equal(smtp.transport.requireTLS, true);
});

test('invalid SMTP settings fail before any connection, without printing the password', () => {
  for (const invalid of [
    { SMTP_PORT: 'NaN' }, { SMTP_PORT: '0' }, { SMTP_PORT: '65536' },
    { SMTP_SECURE: 'invalid' }, { SMTP_SECURE: 'false' }, { SMTP_PORT: '587' },
    { SMTP_FROM: 'a@qq.com, b@qq.com' }
  ]) {
    assert.throws(() => readSmtpConfig({ ...settings, ...invalid }), (error: Error) => {
      assert.match(error.message, /SMTP_/);
      assert.ok(!error.message.includes(settings.SMTP_PASS));
      return true;
    });
  }
});
