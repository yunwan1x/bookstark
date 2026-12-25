# BookStark 服务端镜像

在任何机器上构建 BookStark 镜像前，先读 [构建说明](deploy/docker/README.md)。

- 只构建镜像时，在仓库根目录执行 `./deploy/docker/build.sh`，需要自定义标签时把完整的 `镜像名:标签` 作为唯一参数。默认生成 `bookstark:local`。
- 所有机器统一使用逻辑 CPU 总数的 50% 和总内存的 50%。脚本自动计算 Go 并发，额外 swap 默认上限为 192 MiB。不要自行改配额或并行运行其他编译和测试。
- 限额校验失败时，报告错误。不要改用直接 `docker build`、`docker compose up --build` 或无资源限制的编译命令。
- 仅在用户明确要求发布时使用 `./deploy.sh [版本号]`。单纯构建时不要推送代码、推送镜像、重启或替换服务。
