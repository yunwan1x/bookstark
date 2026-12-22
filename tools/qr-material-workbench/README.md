# 二维码生成（二维码物料工作台）

维护入口为单个 HTML：**web/index.html**。页面生成和导出不需要额外资源或网络。它对应市场条目 **#148**，并非仓库中另一个二维码工具 qr-studio（#249）。

## 发布来源

市场 #148 来自原文章 /shares/blog-6c42990e06d223ef（来源 ID share-1782975783363711711）。
公开接口 GET /api/tool-market/148 在版本 **1.0.0** 返回的 content 已逐字归档到本目录入口，原修订：
59ea5065607ed0a7f1af7396ba305f94b52981e9a6e48d28d0e9870763a7767d。
原文为 64,345 字节，SHA-256 715bbb819676b85755f58ca019ef816ee0c2fea01952fb5282ad68f26eaf9e5c。

拟发布 **1.0.1**，用原文章更新既有条目，不新建市场记录、不转为 ZIP 工具，也不修改作者、权限、公开范围或附加资源。审核通过后，核对原编号、文章来源、无额外资源，并比较公开 content 和已验 HTML 的 SHA-256。

## 修复范围与验证

- 文本统一编码为标准 UTF-8。非 ASCII 内容声明 ECI 26，不添加 BOM；符号大小按真实字节、声明和实际的数据码字容量选择。
- 透明 SVG 的三个寻像定位环真正挖空；非透明边框、PNG/PDF 原有渲染及其他样式不变。
- 保留 L/M/Q/H 四档，允许编码值为 0 的 M，补齐旧第 15 版 H 档缺少的纠错数据分组；近容量边界仍显示正常的生成成功或内容过长状态。
- 离线回归入口：node tools/qr-material-workbench/tests/scan.cjs [候选 HTML] [原版 HTML]。需要 Node 和 @napi-rs/canvas；独立读取器取自仓库中 #249 的现有测试用资源，不进入发布物。
- 可选 BOOKSTARK_QR_ZBAR=1（系统 libzbar 和 Python 3）及 BOOKSTARK_QR_PDF=1（Poppler 的 pdftoppm），用于第二扫描器和 PDF 实际光栅化。测试只用自造的文本、记录和文件，不使用用户数据、真实摄像头或线上服务。
