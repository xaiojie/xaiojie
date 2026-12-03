# xaiojie Live Status Card

参考 `Yudaotor/nowplaying-workers` 打造的轻量级个人实时状态小卡片：由 **Mac 本地采集器 + Cloudflare Worker (KV)** 驱动，支持在 GitHub 主页 README 实时展示你的 Mac 状态（正在写的代码项目、正在听的音乐、或手动置顶的一句话状态），并自动适配 GitHub 深/浅色模式。

## 架构一览

```text
Mac 后台脚本 (collector.py)
  ├─ 检测手动置顶状态 (--set) / 正在听的歌 (Apple Music / Spotify) / 当前开发工具与项目
  └─ 状态变化或每 4 分钟心跳 POST /push ──▶ Cloudflare Worker + KV (免费额度足够)
                                              ├─ GET /badge?theme=dark|light  ──▶ GitHub README 实时 SVG 卡片
                                              └─ GET /status                  ──▶ JSON 接口（也可给 PapaBot 彩屏同步）
```

> 免费额度估算：每 4 分钟一次心跳 ≈ 每天最多 ~360 次 KV 写入，远低于 Cloudflare KV 免费版每日 1,000 次写入与 100,000 次读取额度。

---

## 3 分钟部署上线

### 1. 部署 Cloudflare Worker

```bash
cd live-status/worker
npm install
npx wrangler login

# 创建 KV 命名空间，将返回的 id 填入 wrangler.toml 中的 [[kv_namespaces]]
npx wrangler kv namespace create STATUS_KV

# 设置推送密钥（随便生成一个强随机字符串）
npx wrangler secret put PUSH_TOKEN

# 发布上线
npm run deploy
```

部署完成后会得到你的 Worker 地址，例如：
`https://xaiojie-live-status.<你的子域名>.workers.dev`
（也可以在 Cloudflare 后台绑定自定义域名，例如 `status.papaclaoud.top`。）

### 2. 开启 Mac 实时上报

先本地测试一次采集效果：

```bash
python3 live-status/mac-agent/collector.py --once --dry-run
```

确认无误后，一键安装为 macOS 后台自启任务（`LaunchAgent`）：

```bash
STATUS_WORKER_URL="https://xaiojie-live-status.<你的子域名>.workers.dev" \
STATUS_PUSH_TOKEN="你刚才设置的密钥" \
bash live-status/mac-agent/install_launchd.sh
```

随时可在终端手动置顶一句自定义状态（例如正在做硬件或外出）：

```bash
python3 live-status/mac-agent/collector.py --set "正在调试 PapaBot A5 步态" --subtitle "ESP32-S3 · PlatformIO"
# 恢复自动采集
python3 live-status/mac-agent/collector.py --clear
```

### 3. 在根目录 `README.md` 中切换为实时链接

将根目录 `README.md` 里的静态占位图片路径替换为你的 Worker `/badge` 地址即可：

```html
<p align="center">
  <a href="https://github.com/xaiojie/xaiojie/tree/main/live-status">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://xaiojie-live-status.<你的子域名>.workers.dev/badge?theme=dark">
      <img width="420" alt="Live status from Mac" src="https://xaiojie-live-status.<你的子域名>.workers.dev/badge?theme=light">
    </picture>
  </a>
  <br>
  <sub>Live from my Mac &middot; <a href="https://github.com/xaiojie/xaiojie/tree/main/live-status">how it's wired up</a></sub>
</p>
```
