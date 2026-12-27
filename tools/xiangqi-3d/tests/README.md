# 中国象棋回归测试

在 `tools/xiangqi-3d` 目录运行。准备 Rust 和 `wasm32-unknown-unknown` 目标，以及能解析 Playwright 的 Node.js 22.18+ 和 Chromium。已有 Chromium 时可通过 `CHROMIUM_PATH` 指定路径。

```bash
set -eu
work=$(mktemp -d)
cargo test --locked --manifest-path engine/Cargo.toml --lib -- --test-threads=1
python3 build.py --output "$work"
python3 -m zipfile -e "$work"/bookstark-xiangqi-3d-*.zip "$work/web"
node tests/rules.mjs "$work/web/xiangqi.wasm"
XIANGQI_EVIDENCE="$work/shots" node tests/browser.cjs "$work/web"
```

- Rust 测试覆盖初始局面走法计数、撤回、将帅照面、炮架、蹩马腿、将死和困毙。
- 规则脚本使用包内 WASM 和源码中的棋局逻辑，核对三次重复、单方长将、连续 60 回合无吃子、搜索预算、中文记谱与全套残局。该工具采用简化的重复局面判定，未实现完整竞赛长捉裁决。
- 浏览器脚本直接读取解压后的工具资源，拦截外部请求，使用隔离的存储。可在目录后追加场景名，如 `layout-600 retry-after-review puzzles-offline`。断网测试基于已加载的页面，未覆盖平台首次安装或系统缓存淘汰。
