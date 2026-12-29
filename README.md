# SuperDash

面向 AI Agent 运维场景的极简服务器管理面板——**默认空白、目录即面板、HTML 自由发挥、脚本网关隔离执行、耗时任务后台托管**。

## 核心特性

- **默认空白，不言自明**：首次启动不预设固定功能，首页清晰展示监听目录与可直接发给 AI 的提示词。
- **目录即注册表**：AI 通过 SSH 部署完服务后，只需阅读服务器上的 `AGENT.md`，将 `index.html` 与 `actions/` 脚本写入 `panels/<服务名>/`，面板通过 `chokidar` 文件监听与 SSE 实时热加载，无需编译前端或重启主服务。
- **官方 shadcn/ui 主壳**：前端采用 React + Vite + Tailwind CSS v4 + 官方 `shadcn` CLI 组件（`components.json`），支持 `npx shadcn@latest add <组件>` 直接扩展；遵循去 1px 边框堆砌、克制阴影与色阶分层的极简设计。
- **脚本网关（进程隔离）**：支持 `.sh` / `.mjs` / `.js` / `.py`（Windows 同步支持 `.ps1`），主服务永不因板块脚本异常崩溃，禁止直接下载 `actions/` 目录源码，也不向浏览器暴露任意裸 Shell 执行接口。
- **三种执行模式**：
  - **同步模式**（`POST ./api/reload`）：秒级命令直接返回 JSON 或文本。
  - **实时流模式**（`GET ./api/logs?stream=1`）：给 `tail -f` / `journalctl -f` / `docker logs -f` 使用，浏览器关闭自动终止子进程。
  - **后台耗时任务**（`POST ./api/install?async=1&lock=nvm`）：脱离 HTTP 连接独立运行，日志持久化落盘到 `data/tasks/`，支持并发锁防重、自动提取进度百分比、刷新或切页后 SSE 无缝回放日志以及手动中止。
- **简易配置文件密码授权**：通过 `config.json` 存储 `scrypt` 加盐哈希密码与随机 `sessionSecret`（文件权限 `600`），修改后热生效无需重启；支持命令行脚本或网页左下角锁图标直接设置与修改。

---

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 开发模式（后端 :3100 + 前端 Vite :5173）
npm run dev

# 或生产构建并单端口运行（默认 :3100）
npm run build
npm start
```

### 体验参考板块（Nginx 与 NVM）

默认 `panels/` 目录为空以展示首次打开的空状态。如需本地快速体验 Nginx 反向代理面板与 NVM 后台异步安装任务，可运行：

```bash
# 导入 Nginx 与 NVM 示例板块到 panels/（运行中自动热加载）
npm run example:add

# 恢复为空面板
npm run example:clear
```

---

## 访问密码授权（config.json）

默认未配置密码（适合纯内网或 Tailscale 访问）。需要开启登录保护时，支持两种方式，且**均无需重启 SuperDash 即刻生效**：

### 方式一：命令行设置（推荐 SSH 直接操作）

```bash
# 交互式输入并设置密码（自动使用 Node 原生 scrypt 加盐哈希写入 config.json）
npm run set-password

# 或直接通过参数设置
npm run set-password -- "你的管理密码"

# 查看当前鉴权状态
npm run set-password -- --status

# 关闭密码保护（清空 config.json 中的 passwordHash）
npm run set-password -- --clear
```

### 方式二：浏览器界面设置

点击左侧边栏最右下角的 **锁图标**，即可直接设置初始密码、修改现有密码、关闭密码保护或退出登录。

### 配置文件格式（参考 `config.example.json`）

`config.json` 已加入 `.gitignore`，不会提交到 Git：

```json
{
  "auth": {
    "passwordHash": "scrypt$<16字节随机盐Hex>$<64字节派生密钥Hex>",
    "sessionSecret": "<32字节随机Hex>"
  }
}
```

- 每次更新密码会自动轮换 `sessionSecret`，旧浏览器会话立即失效。
- 内置登录防爆破限流（单 IP 5 分钟内最多失败 10 次）。
- 如果仍通过环境变量 `DASH_PASSWORD` 配置，当 `config.json` 未设置 `passwordHash` 时会自动兼容回退。

---

## Linux 服务器常驻部署（systemd --user）

无需 root 权限即可通过用户级 systemd 保活，开机自启且 SSH 断开不退出：

```bash
# 1. 开启用户级 systemd 持久保活（仅需执行一次）
loginctl enable-linger $USER

# 2. 创建服务文件 ~/.config/systemd/user/superdash.service
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/superdash.service <<EOF
[Unit]
Description=SuperDash AI-Extensible Server Dashboard
After=network-online.target

[Service]
Type=simple
WorkingDirectory=$HOME/superdash
Environment=HOME=$HOME
Environment=NODE_ENV=production
Environment=HOST=0.0.0.0
Environment=PORT=3100
Environment=PATH=$(dirname "$(which node)"):/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
ExecStart=$(which node) dist/server/index.js
Restart=always
RestartSec=3

[Install]
WantedBy=default.target
EOF

# 3. 启动并设为开机自启
systemctl --user daemon-reload
systemctl --user enable --now superdash.service
systemctl --user status superdash.service
```

> 如果需要在面板内直接管理本机 Docker 容器，请确保运行 SuperDash 的用户已加入 `docker` 组并刷新用户会话：`sudo usermod -aG docker $USER && sudo systemctl restart user@$(id -u).service`。

---

## 目录结构

```text
superDash/
├── AGENT.md               # 给 SSH AI Agent 阅读的板块编写规范
├── config.example.json    # 鉴权配置文件示例（实际运行读取 config.json）
├── components.json        # 官方 shadcn CLI 配置
├── panels/                # 监听目录（默认空，AI 写入即热加载）
├── examples/              # Nginx 与 NVM 参考面板模板
├── public/shared/         # 可选共享极简样式表 (/shared/panel.css)
├── scripts/               # set-password.mjs 与 examples.mjs
└── src/
    ├── server/            # Fastify 后端、鉴权、目录监听、脚本网关、任务引擎
    └── web/               # React + 官方 shadcn/ui 主壳
```

## 环境变量

| 变量 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `PORT` | `3100` | 服务监听端口 |
| `HOST` | `0.0.0.0` | 监听地址（若通过反向代理暴露，建议设为 `127.0.0.1`） |
| `SUPERDASH_CONFIG` | `./config.json` | 密码哈希与会话密钥配置文件路径 |
| `SUPERDASH_PANELS_DIR` | `./panels` | 自定义监听的板块目录 |
| `SUPERDASH_DATA_DIR` | `./data` | 后台任务日志与历史记录存储目录 |
| `DASH_PASSWORD` | 空（不启用） | 兼容环境变量密码（`config.json` 优先） |
