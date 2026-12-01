# Honala Open Campus

`bsky.honala.xyz` 经 Cloudflare Tunnel 回源到宿主机的 `127.0.0.1:18081`。Podman 将这个端口转发给 Web 网关的 8080 端口。网关通过容器私网连接 API。宿主 Nginx 还提供独立的公网 IP HTTPS 入口。核对日期为 2026-12-01（北京时间）。

## 生产版本

| 组件 | 运行镜像 | 本机镜像 ID（SHA-256） |
| --- | --- | --- |
| Web 网关 | `localhost/open-campus-edge:ecs` | `20c14a38465c704a4b3ed1e942dbdb83e91903dc53c0197b0c3b0d2586e8ba30` |
| API | `localhost/open-campus-server:ncut-check` | `f41947907b2bcc84e26361508fad24334fac0a251c19b32080db10f65d134a57` |
| 同步器 | `localhost/campus-sync:ncut-check` | `cba4150405d7ef703b2eb2af01bc4fbfac3eb0655a49c82b72e25d3aa8e03567` |

前端主包的 source map 中，能对应到上游 Git 路径的 1,642 个源文件逐个核对后，全部匹配 `64e2d15`。Open Campus 的 `61cb43e` 将前端子模块固定在这个提交。该提交同时提供本目录网关补丁的基线。[前端源码](https://github.com/open-ncut/social-app/tree/64e2d15b0385aa6edfed278b1e417fc3983d2e0f) · [Open Campus 源码](https://github.com/open-ncut/open-campus/tree/61cb43eb77fd5a13166d032b47a2c6112a6e8d59)

API 与同步器镜像均缺少源码提交标签。核对时，上游在镜像生成前最近的主线提交分别为 `61cb43e` 和 `4aa2259`。这两个后端可执行文件与源码提交的精确对应关系仍待验证。可用容器内可执行文件的 SHA-256 识别线上版本。[同步器参考源码](https://github.com/open-ncut/campus-sync/tree/4aa2259e3245e6ce17487cb1ebf211fe399f9050)

| 可执行文件 | SHA-256 |
| --- | --- |
| `/usr/local/bin/open-campus-server` | `cf36f63f322df1db0c72a992fcf6d54773bad85eaec2b4cc4a2443d3ab1fddf1` |
| `/usr/local/bin/campus-sync` | `310259b40ac3b582054232c0f07a372acc8a6b411b7d2f1be680b25912cd53c9` |

## 站点部署文件

`etc/` 按宿主机目录排列，包含六个 Podman Quadlet 单元、宿主 HTTPS 入口、证书续期服务和定时器，以及 Nginx 重载脚本。HTTPS 模板用文档地址 `192.0.2.10` 代替实际公网 IP。使用时需要填写目标 IP，配置证书路径，并让 `etc/open-campus/tls/reload-nginx` 具备可执行权限。

`edge-nginx.patch` 保存生产网关的差异。它启用内部 relay 配置，将网关监听端口改为 8080，并将 API 上游指向 Podman 私网服务名。在上述 Open Campus 基线的 Linux 检出目录中运行 `git apply /path/to/edge-nginx.patch` 后，`deploy/closed/nginx.conf` 的 SHA-256 应为 `8ff6762b91c8d7c47cdf3b9e9b05cb5c96fd10c25b8ceabcbc3b2b4bda743cdb`。容器内 `/etc/nginx/open-campus-relay.conf` 与上游 `8b204e3` 的文件逐字节相同。[relay 配置](https://github.com/open-ncut/open-campus/blob/8b204e3a853553482fd3cb4f0c7905c3cd2fc468/deploy/podman/relay.conf)

部署时须预先准备 Quadlet 引用的三个本机镜像，并在宿主机提供 `/etc/open-campus/server.env` 和 `/etc/open-campus/sources.toml`。数据库和媒体保存在 `open-campus-data` 持久卷。上游提供配置样例及后续版本的 Podman 构建说明。[API 配置样例](https://github.com/open-ncut/open-campus/blob/61cb43eb77fd5a13166d032b47a2c6112a6e8d59/deploy/closed/server.env.example) · [同步器配置样例](https://github.com/open-ncut/campus-sync/blob/4aa2259e3245e6ce17487cb1ebf211fe399f9050/sources.example.toml) · [Podman 构建说明](https://github.com/open-ncut/open-campus/blob/8b204e3a853553482fd3cb4f0c7905c3cd2fc468/deploy/podman/README.md)
