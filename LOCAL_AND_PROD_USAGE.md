# QandA 开发与生产运行说明

项目保留两套明确流程：

- 开发模式：TypeScript 热更新、Vite 开发服务器、本地 Docker MySQL。
- 生产模式：编译后的 Node.js API、Nginx 静态站点、Prisma 迁移。

## 本地开发

首次准备：

```bash
npm install
npm run docker:dev
npm run setup:dev
```

启动全部服务：

```bash
npm run dev
```

默认地址：

- 用户端：`http://127.0.0.1:5173`
- 管理端：`http://127.0.0.1:5174`
- API：`http://127.0.0.1:3000`

也可以单独启动：

```bash
npm run dev:user
npm run dev:admin
npm run dev:server
```

## 生产构建

安装、生成 Prisma Client、构建：

```bash
npm run prod:prepare
```

发布前检查：

```bash
npm run check
```

应用数据库迁移：

```bash
npm run prod:migrate
```

数据库迁移与普通构建已经分离。`npm run build` 不会创建管理员、导入题库或修改数据库。

启动编译后的 API：

```bash
npm run start:prod
```

前端构建产物：

- `user-web/dist`
- `admin-web/dist`

由 Nginx 提供静态服务，API 只监听服务器回环地址。

## 精简生产包

生成经过测试和构建的生产压缩包：

```bash
npm run release
```

输出：

```text
release/qanda-production.tar.gz
```

生产包只包含：

- 两个前端的 `dist`
- 后端 `dist` 与 Prisma migration
- 部署脚本、Nginx、systemd 配置
- 生产环境变量示例
- 题库初始化数据
- npm workspace 清单与 lockfile

不会包含 `node_modules`、源码 QA 截图、开发数据库、真实 `.env` 或 TypeScript 构建缓存。

服务器安装流程：

```bash
tar -xzf qanda-production.tar.gz
cd qanda
cp .env.production.example .env
cp server/.env.production.example server/.env
# 编辑 .env 和 server/.env，填入真实强密码、HTTPS 域名和邮件配置
# 单独管理发信配置时，先安装 server/.env.production，见下方 QQ 邮箱验证码说明
npm ci --no-audit --no-fund
npm run mail:check
npm run db:generate
npm run db:migrate
npm run prod:prune
npm start
```

全新服务器需要初始化管理员时，在移除开发依赖前执行：

```bash
npm run admin:sync
```

题库只应在首次部署或明确需要重新导入时手动执行：

```bash
npm run db:import
```

## 自动部署脚本

公网 IP + HTTP 临时部署：

```bash
cp .env.production.example .env
cp server/.env.production.example server/.env
# 编辑两个 .env，显式设置 IP_HTTP_MODE=true、COOKIE_SECURE=false 和 HTTP CORS_ORIGIN 后执行
sudo ALLOW_INSECURE_HTTP=1 bash deploy/scripts/deploy-ip-http.sh
```

默认不会导入题库或重建管理员。仅全新服务器使用：

```bash
sudo ALLOW_INSECURE_HTTP=1 QANDA_BOOTSTRAP_DATA=1 bash deploy/scripts/deploy-ip-http.sh
```

## 环境文件

开发：

- `.env.development`
- `server/.env.development`

生产：

- `/opt/qanda/.env`
- `/opt/qanda/server/.env`

示例文件：

- `.env.production.example`
- `server/.env.production.example`

不要把真实环境文件上传到仓库。更新程序时保留服务器已有配置。

## QQ 邮箱验证码

用户通过 QQ 邮箱和密码登录。注册、找回密码、修改密码和换绑邮箱使用邮件验证码。建议使用独立的发信账号，在 QQ 邮箱网页版的账号安全设置中开启 SMTP 服务并生成授权码。授权码仅用于后端发信。

生产后端按进程环境变量、`server/.env.production`、`server/.env` 的顺序读取配置。可以把以下六项单独保存在 `server/.env.production`，让其他生产参数继续由 `server/.env` 提供。两个文件都不随发布包分发。开发环境仅使用开发配置。

```dotenv
SMTP_HOST="smtp.qq.com"
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=""
SMTP_PASS=""
SMTP_FROM=""
```

填入完整的 QQ 邮箱地址和对应的 SMTP 授权码。`SMTP_FROM` 留空时使用 `SMTP_USER`。请勿将授权码写入前端、命令行参数、示例文件或 Git。

首次部署时通过 SSH 加密传输单独安装邮件配置到 `/opt/qanda/server/.env.production`。若目标文件已存在，保留其他配置，只更新所需的邮件字段。文件权限设为 `0600`，所有者应为运行后端的服务用户（默认 `qanda`）。升级时保留配置。确认服务器能出站访问 `smtp.qq.com` 的 TCP 465 端口，无需为它开入站端口。

安装依赖后，在项目根目录以服务用户执行 `npm run mail:check`。源码部署需先运行 `npm run build --workspace server`，发布包已包含编译产物。该命令只验证 SMTP 配置、TLS 连接和账号认证，不需要数据库，也不会发邮件。需要实际投递时，执行 `npm run mail:check -- --send-self` 只向发件地址发送一封测试邮件，并核对收件箱与垃圾邮件。服务商接受邮件后可能仍有投递延迟。

已有服务更新配置后需重启 `qanda-server`。上线验收时使用测试账号验证注册、密码登录、改密、找回密码和邮箱换绑。检查真实验证码能在 10 分钟内使用，生产接口响应不得包含开发验证码。

## 生产安全约束

线上不要执行：

```bash
npm run setup
npm run setup:dev
npm run db:push
npm run db:seed
npm run db:import
npx prisma migrate reset
docker compose down -v
```

除非你明确要初始化或重置对应数据。

## 本次修复的部署要求

生产启动、迁移、初始化、清理命令均显式选择 production，优先读取 `server/.env.production`，其次读取 `server/.env`；开发命令只读取开发配置。环境文件不能覆盖命令选择的模式。统计默认按 Asia/Shanghai 的自然日处理，服务和所有运行进程应保持相同 TZ。

正式环境使用 `deploy/nginx/qanda.conf.template`，填写域名并配置有效证书，保持 `COOKIE_SECURE=true`、`IP_HTTP_MODE=false`。HTTP 脚本仅供显式选择的临时环境，不应传输真实账户的敏感信息。

新增迁移 `20261007090000_activity_processing_marker` 会保留全部原始答案，重建每日活跃度汇总。部署时先停止旧后端进程，再备份数据库、应用迁移、启动新后端。重建期间后台活跃统计可能暂时不完整；后台任务会逐批恢复。不要同时运行使用旧聚合逻辑的进程。

清空个人练习记录会同时清除待处理任务、历史答案和每日活跃汇总；后台任务不能重新写回已经清除的任务。刷新统计接口最多等待答题处理 250 毫秒，大量答案入队时最终统计在后台处理后更新。

## 备份与恢复验证

发布前通过数据库客户端对生产数据库执行完整备份（包含表结构、数据、触发器，InnoDB 使用一致性快照），凭据使用客户端配置文件，不放入命令行或仓库。上传目录也需单独备份。确认备份文件非空，并记录当前部署版本。

恢复验证应在独立数据库中进行：导入备份，核对用户数、题目数和答题记录数，运行迁移状态检查，再执行登录、答题、统计和清空记录检查。验证成功后保留旧版本构建产物和备份；涉及数据库结构的回退先停止服务，按验证过的恢复流程处理，不能只替换代码。
