import nodemailer from 'nodemailer';
import { readSmtpConfig } from '../config/smtp.js';

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--send-self')) {
    throw new Error('用法：npm run mail:check [-- --send-self]');
  }
  const smtp = readSmtpConfig(process.env);
  if (!smtp) throw new Error('请配置 SMTP_USER 和 SMTP_PASS');
  const options = { ...smtp.transport, forceAuth: true };
  const transporter = nodemailer.createTransport(options);
  try {
    if (args[0] === '--send-self') {
      const name = process.env.APP_NAME || 'QandA 刷题系统';
      await transporter.sendMail({
        from: { name, address: smtp.from },
        to: smtp.from,
        envelope: { from: smtp.from, to: [smtp.from] },
        subject: `${name} 邮件服务测试`,
        text: '这是一封部署检查邮件，无需回复。请确认收件时间和发件人。'
      });
      console.log('SMTP 已接受发往发件邮箱的测试邮件。请检查收件箱和垃圾邮件。');
    } else {
      await transporter.verify();
      console.log('SMTP 加密连接和账号认证成功。未发送邮件。');
    }
  } catch (error) {
    // Server replies can contain addresses or authentication data.
    switch ((error as { code?: string }).code) {
      case 'EAUTH': throw new Error('SMTP 认证失败，请检查邮箱地址、SMTP 服务开关和授权码。');
      case 'ETLS': throw new Error('SMTP 加密连接失败，请检查主机、端口、加密模式和证书。');
      case 'EDNS': case 'ECONNECTION': case 'ETIMEDOUT': case 'ESOCKET':
        throw new Error('SMTP 连接失败，请检查域名解析、服务器出站端口和 TLS 设置。');
      default: throw new Error('SMTP 检查失败，请查看邮件服务商的发信限制和账号状态。');
    }
  } finally {
    transporter.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
