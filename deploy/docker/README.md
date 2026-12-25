# BookStark 镜像构建

从仓库根目录运行下列命令。脚本只将镜像加载到本机 Docker，默认标签为 `bookstark:local`。

```bash
./deploy/docker/build.sh
docker image inspect bookstark:local --format '{{index .Config.Labels "org.opencontainers.image.revision"}}'
```

也可以传入完整标签，例如 `./deploy/docker/build.sh bookstark:trial`。构建使用当前工作区和根目录的 `.dockerignore`。有未提交的改动时，版本号带 `-dirty`，没有 Git 版本信息时标为 `unknown`。

## 所有机器共用的构建规则

本地构建、[远程发布](../../deploy.sh) 和 [GitHub Release 镜像任务](../../.github/workflows/release.yml) 都用 [build-common.sh](build-common.sh) 在构建前计算上限。

- CPU 取逻辑核总数的 50%，保留半核。日志中的 `CPUQuota=100%` 表示一个完整的逻辑核。
- 内存取机器报告的总内存的 50%，向下取整到 MiB。上限按总量计算，其他服务已占用的内存仍可能造成压力。
- Docker 从当前 Docker 上下文的守护进程读取核数和内存。原生编译从 Linux 读取在线核数和 `MemTotal`。旧的 `BUILD_CPU_QUOTA`、`BUILD_MEMORY_MAX` 和 `BUILD_MEMORY_HIGH` 环境变量不再覆盖这套规则。
- Go 的 `GOMAXPROCS` 取 CPU 配额向上取整。`go build -p` 每 1 GiB 构建内存允许一个并发包，至少为 1，最多为 `GOMAXPROCS`。`BUILD_GO_MEMORY` 默认为 `300MiB`，用作每个 Go 进程的软内存目标。

| 检测到的逻辑核 / 内存 | CPU 上限 | 内存上限 | GOMAXPROCS | 并发包数 |
| --- | --- | --- | --- | --- |
| 2 核 / 1975 MiB | 1 核 | 987 MiB | 1 | 1 |
| 3 核 / 8 GiB | 1.5 核 | 4 GiB | 2 | 2 |
| 8 核 / 4 GiB | 4 核 | 2 GiB | 4 | 2 |
| 8 核 / 16 GiB | 4 核 | 8 GiB | 4 | 4 |

所有机器默认最多额外使用 192 MiB swap，目的是限制内存紧张时的磁盘读写。构建不会创建或预留 swap。可在单台机器上用 `BUILD_SWAP_MAX` 指定上限，例如 `BUILD_SWAP_MAX=256M ./deploy/docker/build.sh`。支持整数加 `M` 或 `G`，填 `0` 可禁用构建 swap。

## 限额检查

- 本地构建需要 Bash、`flock` 和支持 `docker buildx build --resource` 的 Docker 构建器，构建容器需能读取 cgroup v2 限额。脚本先用一个小型 Alpine 容器核对 CPU、内存和 swap。检查失败时请检查构建器与镜像源，保留限额后重试。
- Docker 的 `memory-swap` 表示内存上限与额外 swap 上限之和。本地限额作用于 Dockerfile 的 `RUN` 步骤，包括 Go 编译和 UPX 压缩。拉取镜像、传送上下文和导出镜像由 Docker 自身处理。GitHub Release 的两个目标架构共用一个受限的 BuildKit 容器。
- 同一台机器上，同一用户的本地构建和发布共用一把锁。避免同时运行测试或其他编译任务。
- 只在用户要求发布时执行 `./deploy.sh`。发布脚本从已提交的快照构建。在具备 Go、UPX、Python 3、systemd 和 cgroup v2 的 Linux 机器上，它在 systemd 单元内核对限额、编译并用 `Dockerfile.release` 打包。其余机器使用上述 Docker 构建路径。发布还会推送代码并更新服务。默认通过镜像仓库传输镜像，在生产机上可显式使用 `DEPLOY_TRANSPORT=local ./deploy.sh` 更新本机 Compose 服务，详见[部署手册](../../docs/usage-and-deployment.md)。
