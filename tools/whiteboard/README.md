# FlowCanvas 画板

这是工具市场原有「画板」[#171](https://cloud.vs2010wy.top/shares?type=tool&selected=171) 的离线可重建维护目录，最初从同条目的官方公开文章 HTML 引入。原站条目是文章（article / references，0 个资源），不是 ZIP 应用、不是 BookStark 内置二进制工具。仓库里过去的画板截图不是源码。

基准 1.0.0：公开作者为 admin，发布 revision
e481a2e47ec766bae68649c95de5ab711bebdf667116312f8cb0bd84ecb46707，
HTML 共 572,870 字节，SHA-256
971524feb4a1ba7b2ceb1a180cc4da38c8b65a863e9b45b9a05996ac56cf507f。
初始引入提交的构建输出与这份已发布 HTML 逐字节一致。

## 构建与维护

运行：

    python3 tools/whiteboard/build.py --output /tmp/bookstark-whiteboard/index.html

web/index.template.html 保存产品代码、布局与样式；原始 polygon-clipping 压缩脚本仅保存在 vendor/ 一次，构建器校验其字节后内联回唯一占位处。无需下载已被金丝雀或新版覆盖的旧市场页面，也无需联网、安装 npm 依赖或重新压缩第三方代码。见 vendor/NOTICE.md。

交付只使用构建出的单份 HTML，更新原有 #171 文章并核对市场版本与产物 SHA；不要把 HTML 作为新的 ZIP 市场条目发布，不改原可见性/权限。可编辑项目导入导出格式仍为 FlowCanvas JSON v2，和市场版本不是一回事。

## 1.0.2 更新

改进画板快捷键、中文输入和对话框焦点。损坏的项目不会覆盖当前画板，取消录音后及时释放麦克风。
