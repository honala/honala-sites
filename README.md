# Honala 网站项目

这份索引对应 2026-12-01 的 Honala 线上版本。站点按入口整理，独立维护的项目链接到各自的 GitHub 提交。

| 网站或功能 | 代码位置 | 版本说明 |
| --- | --- | --- |
| 主导航、个人主页、3D 展厅、云站、下载站、游戏大厅和游戏 1–4、实验室、相册 | [web-projects](https://github.com/honala/web-projects/tree/884aa9ffcb9f1b06e9483502ba0220ad48fea8b3) | 对应 `nav`、`www`、`3D`、`cloud`、`download`、`games`、`lab`、`photos` 目录 |
| AI 聊天与知识库 | [前端](https://github.com/honala/chat-frontend/tree/e4132d89bdda934ee405a3024baafc8848c01c3d) · [Python 后端](https://github.com/honala/chat-backend/tree/cccdfef3048c1f64f52e6dfd8d6d40e336e63d05) | 后端也提供相册接口。[知识库页面存档](sites/knowledge) |
| Dust Strike | [dust-strike](https://github.com/honala/dust-strike/tree/49e16b1348ce6ff80262bcbba46fd9254b3d04a2) | `games.honala.xyz/dust-strike/` 的 HTML 和脚本与该版本一致 |
| 校园墙 | [ECS 服务版本](https://github.com/honala/campus-wall/tree/7ad7f5c8b05ba212fdd42b448faa68aa9fd23ab1) · [Cloudflare Worker 版本](https://github.com/honala/campus-wall/tree/f2d988236cec3fb650556898d01f2eeb433a8b56/deploy/mobile-web) | 两个提交都已在校园墙主分支历史中 |
| Open Campus | [部署文件与上游版本说明](deploy/open-campus) | `bsky.honala.xyz` |
| AX‑01 概念电芯 | [多文件工程](source/ax01) · [线上单文件版](sites/ax01) | 原工程版本 `d53780ce3681252af7c0e1938659aecbb91c1875` |
| Honala ERP | [多文件工程](source/erp) · [线上单文件版](sites/erp) | 原工程版本 `31fa792f22c033d75abcaf6c24a93fa9aad37965` |
| 饭点俱乐部 | [页面源码](sites/food/index.html) | 原工程和线上版本均为单文件 HTML |
| Digital Ego | [完整静态发布目录](sites/digitalego) | 55 个文件逐一匹配原始静态交付包 |
| 博客、控制台 | [博客](sites/blog) · [控制台](sites/dash) | 各 22 个 Next.js 静态发布文件 |
| 私人影库 | [网页与播放器](sites/flix) · [媒体处理脚本](tools/flix) | 脚本来自本机 Honala 工程的版本库 |
| Hello | [页面源码](sites/hello/index.html) | `hello.honala.xyz` |

## 运行与路由

`sites/` 保留各站的目录结构。查看博客、控制台或 Digital Ego 时，请把对应的项目目录作为静态服务器的根目录，使 `/_next/` 能正确加载。此次找到这三个站点的发布版本，原始 Next.js 组件工程仍待补齐。

[Nginx 主配置与独立站点配置](deploy/nginx) 配合 [web-projects 中的主机路由](https://github.com/honala/web-projects/blob/884aa9ffcb9f1b06e9483502ba0220ad48fea8b3/nginx-chat.conf) 使用。实测 `admin`、`api`、`dev` 和 `game1` 至 `game4` 子域名的根路径返回主导航。四个游戏项目的发布文件位于 `games/game1` 至 `games/game4`。

仓库保存应用代码、项目自带的界面素材和部署配置。用户上传的照片、影片、下载文件、展厅模型，以及数据库、聊天记录、运行日志和生产凭据均在源码同步范围之外。
