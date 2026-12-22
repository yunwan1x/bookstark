# 世界电视与统一服务端拉取代理

全球电视频道已集成在内置「直播电视」（`tools/live-tv`）工具的「全球」分类与「全球电视 M3U 订阅」设置页中，不再维护服务端定时任务或 `upload-files/worldtv/channels.json` 静态缓存文件。

## 统一服务端代理接口

`GET /api/proxy/fetch?url=<https_url>[&refresh=1]`

由前端工具按需触发、服务端代为发起上游 HTTPS GET 请求，用于解决浏览器直连 GitHub / GitHub Pages 等公网源受限的问题。

- **域名白名单**（含重定向目标复检）：`github.com`、`raw.githubusercontent.com`、`gist.githubusercontent.com`、`api.github.com`、`codeload.github.com`、`objects.githubusercontent.com`、`release-assets.githubusercontent.com` 以及 `*.github.io`。
- **SSRF 防护**：复用 `services/worldtv` 的 HTTPS 校验与公网 IP 固定拨号（拒绝内网、回环、链路本地、CGNAT 及携带认证信息的地址，最多 5 跳重定向）。
- **响应安全**：大小上限 8 MiB，剥离上游 `Set-Cookie`，对 HTML/SVG/JS 等活跃类型降级为 `text/plain; charset=utf-8`，并强制 `X-Content-Type-Options: nosniff` 与 `Content-Security-Policy: sandbox; default-src 'none'`。
- **缓存与防抖**：内存有界缓存（TTL 5 分钟、并发同 URL 请求合并），支持 `refresh=1` 触发 `If-None-Match` ETag 复检；对回源请求按客户端 IP 限流（每分钟 30 次）。

## 直播电视工具行为

- 默认订阅源 `https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8` 及内置 `iptv-org.github.io` 预设源由前端触发，优先经 `/api/proxy/fetch` 拉取；仅在独立离线运行或代理不可达时回退浏览器直连。
- 用户手动点击「立即拉取」时附带 `refresh=1`，强制服务端向 GitHub 复检更新；打开工具超过配置周期（默认 6 小时）时自动触发刷新。
- 非白名单的自定义 HTTPS M3U 源继续由浏览器直接请求；导入本地 `.m3u` 仍保存在个人私有工具空间中。
