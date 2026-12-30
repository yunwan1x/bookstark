# 如何复核《驾驶技巧课堂》

从 `tools/driving-classroom/` 操作。下列测试按顺序单独执行，浏览器测试使用 Playwright Chromium。可以通过 `CHROMIUM_PATH` 指定已有可执行文件。每次给 `ROUND` 一个新目录，脚本将证据保存到仓库的 `artifacts/driving-classroom/reviews/` 下。测试机的图形硬件和是否开启加速会直接影响结果。

## 先确认拿到的是同一份课

1. 在干净的工具目录依次运行 `npm ci`、`npm test` 和 `npm run package`。单元测试核对运动学、镜面可见性、护栏、邻车、各课分支和接触定格。
2. 构建会核对 `assets/lessons.json` 中的资源摘要。打包脚本同时生成独立 HTML、BookStark ZIP 和逐文件清单。检查单文件大小、展开总量和 ZIP 解压校验。
3. 在独立 HTML 里从左上角选一节课。观察无标注示范后再开跟课。点击找目标，先故意点偏，再打开提示。点中后切俯视，核对时间与物体。旋转、选对照、放大最小净距、返回。用方向键来回跨过同一个切镜点。关掉声音，改播放速度，再按区间回放。
4. 在同一个课程中分别改变座椅或镜面和选定的教学变量。镜中目标被遮挡时应隐藏。变体的距离、最近点、接触和时间必须用变体自己的状态。

## 自动化复验

下面的例子先运行打包脚本，再直接打开对应 HTML。路径中带空格时应对文件 URL 作转义。浏览器驱动对单文件页面禁用网络。

```sh
version=$(node -p 'require("./package.json").version')
export PAGE_PATH="file://$(realpath ../../artifacts/driving-classroom/downloads/driving-classroom-$version.html)"
ROUND=verify/film LONG=1 node tests/filmclock.mjs
ROUND=verify/posts-clock MOVIE_COURSE=posts node tests/filmclock.mjs
ROUND=verify/posts MUST_FILM=1 REPLAY=1 NO_STALE=1 node tests/posts-turn.mjs
ROUND=verify/near node tests/merge-range.mjs
ROUND=verify/portrait PIVOT=716 node tests/rotate-frame.mjs
ROUND=verify/traffic NEXT=encounter node tests/study-cycle.mjs
ROUND=verify/touch NEXT=encounter TOUCH=1 node tests/study-cycle.mjs
ROUND=verify/diagram NEXT=encounter PLAN=1 node tests/study-cycle.mjs
ROUND=verify/columns node tests/compare-panels.mjs
```

- `filmclock` 对照解码器给出的时间戳和课件源帧，记录跳转、循环及正常回放。判断旁白是否连贯还要听实际混音。
- `posts-turn` 核对两次换向的字幕、方向盘和车身朝向，按 1 倍、半速回放。用 `merge-range` 检查手选俯视近看本车后是否能原帧返回。
- `slow-view` 在实际慢机或指定测试环境采样讲解时钟。在流畅的 WebGL 设备上用 `NORMAL=1` 验证正常讲解，或用 `HOLD_MS=520 MUST_FILM=1` 人为延长测试页的栅栏等待并走通“切回高清”。换成 `UNIT_ID=parallel HOLD_MS=520` 可检查图解听讲和返回原机位。模拟延迟不计入设备性能结果。
- `rotate-frame` 在模拟竖屏中打开对照分支，横屏返回，跨过指定源帧的切镜点，再跳回。它会同时保留首屏和等待画面稳定后的截图。
- `study-cycle` 通过网页正式控件完成练习。支持第 2–11 课，`NEXT` 为课程标识。触屏模拟不能作为实体手机的测量结果。
- `compare-panels` 在高速汇入的三个并排画面逐列读取像素。要覆盖冻结、相同比例尺、全景变焦、前后车、回拖和重过首次接触点。读回像素会使渲染停顿，不能用这项测试报告播放帧率。

故障恢复需要能拦截单项请求的 HTTP 页面。去除单文件地址后，从本地构建目录运行以下检查。脚本只对测试浏览器临时拦截资源。

```sh
unset PAGE_PATH
ROUND=verify/recovery CASES=missing,disabled,maps,sound,lost,movie node tests/recovery.mjs
```

## 安装包与离线

`tests/bookstark.sh` 使用独立的 BookStark 测试副本以及本机 Go 工具链，不操作线上服务。先准备 `CLASSROOM_SCRATCH`，其中 `book/` 是不含 Git 目录的源代码快照，`go/` 是测试用 Go 目录，`gopath/` 和 `gocache/` 是依赖缓存。脚本拒绝把原仓库当作测试副本。请在支持 systemd 资源限制的机器上执行 `bash tests/bookstark.sh compile`。只有在服务端快照或 Go 测试装具变化时才需重新编译。

```sh
root=$(realpath ../../artifacts/driving-classroom)
version=$(node -p 'require("./package.json").version')
first=$(node -p 'require("./assets/lessons.json").clip.first')
FILM_START="$first" OFFLINE_UNITS=all bash tests/bookstark.sh \
  "$root/downloads/driving-classroom-$version.zip" "$root/reviews/verify/installed"
```

安装测试使用仓库自身的解包器、临时数据库和只监听回环地址的测试服务器。先访问安装页使本地缓存就绪，再断网刷新、依次进入未打开过的课程，记录音频 URL 类型、播放时钟、音量、镜面选点、同帧俯视、返回进度。确认音轨可解码与测量音画同步是两项不同的检查。

## 性能

复用同一测试机、视口、设备像素比、浏览器版本、课程和起点。把上节中的 `PAGE_PATH` 设回打包后的独立网页。

```sh
ROUND=verify/driver PROFILE_COURSE=merge START_FRAME=280 SCREEN=1920x1080 WINDOW=4600 node tests/performance.mjs
ROUND=verify/playback PULSE_COURSE=merge SCREEN=1920x1080 node tests/pulse.mjs
```

`performance` 逐机位记录不同源帧数、真实时间、间隔分布和按钮到第二次刷新之间的时间。浏览器工作集汇总可能重复计入共享内存。`pulse` 记录整课进度、音频时钟、解码器掉帧和连续帧跳跃。页面刷新回调、源帧推进和显示器最终呈现是不同的量，人工检查快速打方向、车轮接触地面和反射边缘仍然必要。

诊断 GPU 阻塞时单独加 `PROBE_QUEUE=1`，可用 `tests/compare-playback.mjs` 读取前后两次的结果目录。对照性能时撤去探针。未获远程设备使用许可时保持本地运行。
