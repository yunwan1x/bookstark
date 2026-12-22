# 手写工坊 · Handwrite Studio

基于开源项目 [`yuanshengbo8-sketch/handwrite-app`](https://github.com/yuanshengbo8-sketch/handwrite-app)（MIT License）移植改造的 **100% 离线纯前端 BookStark 工具包**。

将 Word (`.docx`)、PDF（可选中文本）、TXT（UTF-8 / GBK）或 Markdown 文稿直接转换为逼真的圆珠笔手写 A4 纸张，全程在浏览器本地 Web Worker 中完成，不上传任何文件。

## 核心特性（v2.0）

- **个人手写造字工坊（Tab ③ 我的字库）**：融合 `yashlamba/handwrite` 理念，支持「本文专属用字」按频次智能采写、英文数字 94 字、中文高频 100 字与自定义签名词表；提供**屏幕压感田字格采写（带入句实时校验）**与**打印 A4 模板拍照自动透视切格提取**双通道；内置轮廓追踪 + Chaikin/三次贝塞尔平滑 + `opentype.js` 纯前端编译可安装 `.ttf` 字体，支持导入外部 `.ttf` 及 BookStark WebDAV 跨端同步，并在预览页无缝复用全套手写微扰引擎。
- **13 款 SIL OFL 1.1 离线手写字库**：3 款中文字迹（龙藏体、智莽行、站酷快乐体）+ 10 款英文字迹，支持 TTF `cmap` 缺字检测与系统字体平滑回退提示。
- **像素级手写仿真引擎（Web Worker）**：3× 超采样字形、6×6 网格平滑波形笔画扭曲、3×3 笔压膨胀/腐蚀、相邻防重叠碰撞检测、行尾自然收紧、长词变懒、潦草档位 1–10 含中文行书混写、错字划掉/涂团与漏字 `^` 补写、圆珠笔不均匀墨水纹理及手机扫描倾斜暗角。
- **10 种纸张 × 10 种纸质 × 10 种笔色**：横线、窄行、宽行、活页、法律纸、5mm 方格、10mm 大方格、点阵、英语四线三格、空白；自定义取色器与专属笔迹 ID 本地记忆。
- **轻量数学公式与文档解析**：支持 `# 标题`、`x^2`、`H_{2}O`、`\frac{a}{b}`、`\sum_{i=1}^{n}`、`\hat{x}`、`\bar{x}`；内置零依赖 `.docx`（含 Word OMML 公式）解析器与离线 `pdf.js` 文本提取。
- **多格式导出 & 平台桥接**：导出多页可打印 A4 PDF、当前页高清 PNG（1654×2339）、全部页图片 ZIP，以及通过 `BookStark.files.write` 直接保存到 BookStark 工作区文件库。
- **双语 & 响应式**：完整中英文切换、桌面两栏与移动端 390px 底部抽屉交互。

## 构建与测试

```bash
# 构建工具包 ZIP（输出到 artifacts/handwrite/bookstark-handwrite-1.0.0.zip）
python3 source/tools/handwrite/build.py

# 运行单元测试
node --test source/tools/handwrite/tests/unit.mjs

# 运行 Playwright 端到端浏览器测试（针对构建后的离线包）
NODE_PATH=/root/.agents/skills/gstack/node_modules node --test source/tools/handwrite/tests/e2e.cjs
```

## 开源许可

- 代码基于 MIT 协议（见 `vendor/LICENSE-handwrite.txt`）。
- 内置 13 款字体均遵循 SIL Open Font License 1.1（见 `vendor/fonts/OFL-*.txt`）。
- 离线 PDF 解析器使用 Mozilla `pdfjs-dist`（Apache-2.0，见 `vendor/pdfjs/LICENSE-pdfjs.txt`）。
