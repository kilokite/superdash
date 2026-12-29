# SuperDash AI Agent 接入指南

SuperDash 是一个**目录即面板**的服务器管理面板。无需调用 CLI，也无需重新编译或重启主服务，只需在 `panels/` 目录下创建文件，浏览器就会自动热加载出新板块。

---

## 1. 目录结构

在 `panels/` 下创建一个英文小写目录（仅允许字母、数字、`-`、`_`）：

```text
panels/
└── <service-id>/
    ├── index.html          # 必填：前端管理页面
    ├── icon.svg            # 可选（推荐）：板块图标，24x24 矢量 SVG
    ├── meta.json           # 可选：元信息、图标底色与健康探测入口
    └── actions/            # 可选：服务端执行脚本，自动映射为 HTTP API
        ├── status.mjs      # 支持 .sh / .mjs / .js / .py（Windows 亦支持 .ps1）
        ├── reload.mjs
        └── install.mjs
```

### 图标支持

主壳会自动识别 `panels/<id>/icon.svg`（也支持 `icon.png` / `icon.webp`），并渲染在侧边栏、总览和任务抽屉里：

- `icon.svg` 用纯白图形 + 透明背景时，可在 `meta.json` 配 `iconColor`（`charcoal` / `orange` / `blue` / `green` / `violet` / `teal` / `rose` / `amber` 或任意 `#RRGGBB`）作为圆角底色；
- `icon.svg` 本身已有完整配色与背景时，将 `meta.json` 的 `"iconColor"` 设为 `"none"` 即可原样展示；
- 若不提供图标文件，也可在 `meta.json` 写 `"icon"`（常用图标名如 `server` / `database` / `terminal` / `globe` / `docker` / `shield` / `clock` 等，或单个 Emoji）。

### `meta.json` 示例

```json
{
  "name": "Nginx",
  "category": "REVERSE PROXY",
  "description": "反向代理与静态资源网关",
  "port": "80 / 443",
  "version": "v1.24.0",
  "iconColor": "charcoal",
  "order": 10,
  "statusAction": "status"
}
```

- 不写 `meta.json` 也能正常工作：主壳会自动读取 `index.html` 的 `<title>` 或目录名。
- 若 `actions/status.{sh,mjs,py}` 向 `stdout` 输出 JSON（如 `{"status":"running","statusText":"运行中","version":"v1.24.0","port":"80 / 443"}`，`status` 支持 `running` / `warning` / `stopped` / `unknown`），主壳会自动同步状态。


### 声明定时任务（`schedules`）

板块可在 `meta.json` 中通过 `schedules` 字段声明可供用户在主壳「定时任务」页面开关和调整周期的定时任务（仅可指向当前板块 `actions/` 下已有脚本）：

```json
{
  "name": "PostgreSQL",
  "schedules": [
    {
      "id": "nightly-backup",
      "name": "每日全库逻辑备份",
      "description": "自动执行 pg_dumpall 压缩归档",
      "action": "backup",
      "cron": "0 3 * * *",
      "enabled": false,
      "body": {},
      "lock": "pg-backup",
      "timeoutSec": 600
    }
  ]
}
```

- `cron` 为标准 5 位表达式（`分 时 日 月 周`），默认按主壳配置的时区（默认 `Asia/Shanghai`）调度。
- `enabled` 建议默认 `false`；用户在「定时任务」页面修改的开关状态与自定义周期持久化在 `data/schedules.json`，不覆写板块源码，且修改 `meta.json` 后自动热重载。
- 定时触发复用后台任务引擎（支持并发锁 `lock`、实时日志、进度解析与超时保护）。

---

## 2. 脚本网关 API（3 种执行模式）

在 `panels/<id>/index.html` 中，统一使用**相对路径** `./api/<脚本名>` 调用 `actions/` 下的同名脚本：

### ① 同步模式（默认，适合秒级操作）
```js
const res = await fetch('./api/reload', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ target: 'all' })
}).then(r => r.json());
```
- 请求体通过 `stdin` 传给脚本；查询参数通过环境变量 `SUPERDASH_QUERY`（JSON）传入；HTTP 方法为 `SUPERDASH_METHOD`。
- `stdout` 为合法 JSON 时直接以 JSON 返回，否则返回 `{ ok, exitCode, stdout, stderr, durationMs }`。
- 默认超时 30 秒；`POST` / `PUT` / `DELETE`（或带 `?record=1`）会自动记入执行历史。

### ② 实时监听流（`?stream=1`，适合 `tail -f` / `journalctl -f` / `docker logs -f`）
```js
const es = new EventSource('./api/logs?stream=1&file=error');
es.onmessage = (e) => {
  const { text } = JSON.parse(e.data);
  logEl.textContent += text;
};
```
- 浏览器关闭或切页时，网关自动终止子进程。

### ③ 后台耗时任务（`?async=1`，适合安装、拉取镜像、备份、构建）
```js
const { taskId } = await fetch('./api/install?async=1&lock=nvm&label=nvm%20install%2022', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ version: '22' })
}).then(r => r.json());

window.parent.postMessage({ type: 'superdash:openTasks', taskId }, '*');
```
- 立刻返回 `202` 与 `{ ok: true, taskId, status: "running" }`，子进程脱离 HTTP 连接独立运行，日志持久化至 `data/tasks/<taskId>.log`。
- 输出包含百分比（如 `68.4%` 或单独一行 `PROGRESS:68`）时，主壳自动更新进度条。
- 传 `&lock=<key>` 可防止并发重入（冲突返回 `409`）；初始化可查 `GET /api/tasks?panel=<id>&status=running` 恢复运行态。

---

## 3. 前端页面编写

- `index.html` 完全自由编写原生 HTML/CSS/JS，没有固定模板或风格限制。
- 请按当前服务的实际用途自行设计页面，**不要照抄 `panels/` 里其他已有板块的布局**。
- 外层主壳为浅色画布（`#FFFFFF`），保持底色清爽协调即可；`/shared/panel.css` 仅为可选基础样式，不强制引入。
- 操作完成后如需刷新外层侧边栏状态，可调用：
  ```js
  window.parent.postMessage({ type: 'superdash:refresh' }, '*');
  ```

---

## 4. 安全守则

1. **绝不执行前端传入的任意裸 shell 字符串**，命令、参数与可写路径必须在脚本内白名单校验。
2. **绝不向前端暴露凭据**（如 `config.json`、`.env` 密钥/Token），本地 API 鉴权仅在服务端脚本内完成。
3. **修改配置前先备份、先校验**，失败自动回滚。
4. **高危操作加前端二次确认**（停止容器、重启服务、卸载、删数据等）。
