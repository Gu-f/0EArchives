# 0EArchives

零异(0E)档案 - 用于记录一些奇幻世界的人、物介绍等等。  
详细介绍见[Website](https://0e.pw)

### hugo_extended 版本安装

建议版本：hugo_extended v0.172.3（Blowfish v3.13.0 要求 0.169.0 ~ 0.172.3，且必须为 extended）  
[hugo](https://github.com/gohugoio/hugo/releases)

### Themes

Theme Ver: 3.13.0

#### 拉取主题子模块

`git submodule update --init --recursive`  # 初始化并更新子模块  
`git submodule update --recursive --remote`  # 后续主仓如果更新了子模块指针，则使用该命令更新子模块  
`git submodule status`  # 检查子模块状态  

`hugo server --bind="0.0.0.0" --port=12345 -D --baseURL="http://127.0.0.1:12345"` # 开发Server  

#### 子模块版本切换

`cd themes/blowfish`  # 进入子模块文件夹  
`git fetch --tags`  # 拉取Tag版本号  
`git tag -l`  # 查看Tag版本号  
`git checkout tags/v3.13.0`  # 切换到3.13.0版本  
`git status`  # 确保处于分离状态，显示 HEAD detached at v3.13.0

### 网页编辑后台

站点提供网页编辑能力，入口为 `https://0e.pw/admin/`。

后台文件位于 `static/admin/`，随 Hugo 构建原样发布：

- `static/admin/index.html`：后台入口页面
- `static/admin/config.yml`：内容模型配置（集合、字段、发布流程）

采用 **Open Authoring** 模式：任何 GitHub 用户登录后，改动会保存在其自己的 fork 分支中，
并通过 Pull Request 提交到本仓库的 `main` 分支，由维护者审核后合并。维护者本人拥有仓库写权限，
可直接在仓库分支上使用完整的 Editorial Workflow。

### 部署（Cloudflare Workers）

站点与 CMS 鉴权端点部署为**同一个 Worker**（`0earchives`），由 Workers Builds 在 push 时自动构建：

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Build command | `git submodule update --init --recursive && hugo --gc --minify` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Root directory | 留空 |
| 构建变量（Settings > Build） | `HUGO_VERSION = 0.172.3` |
| 运行时变量（Settings > Variables and Secrets） | `GITHUB_CLIENT_ID`、`GITHUB_CLIENT_SECRET`（Encrypt）、`ALLOWED_DOMAINS = 0e.pw` |

- `wrangler.jsonc`：Worker 名称、静态资源目录 `./public`、404 处理；`run_worker_first` 把
  `/auth`、`/callback`、`/oauth/*` 交给 `worker/index.js`，其余请求（含 `/admin/`）全部走静态资源。
- `worker/sveltia-cms-auth.js`：从 [sveltia/sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth)
  复制的 GitHub OAuth 鉴权端点（MIT，见 `worker/LICENSE.sveltia-cms-auth.txt`）；更新时按文件头注释重新复制。
- GitHub OAuth App 的 Authorization callback URL 填 `https://0e.pw/callback`；
  `static/admin/config.yml` 的 `base_url` 为 `https://0e.pw`（与站点同源）。
- 自定义域名：Workers & Pages → `0earchives` → Settings → Domains & Routes → Add Custom domain `0e.pw`。

### License

**Apache-2.0 license**

[ZH]  
许可仅适用于原创内容，对于非原创的收录内容，请遵循原协议。  
由于内容来源于网友贡献，对于非原创内容，如无意中侵权，请提交相关原创证明，在[该处](https://github.com/Gu-f/0EArchives/issues)反馈，将会第一时间删除。

[EN]  
The license only applies to original content. For non-original included content, please follow the original agreement.  
Since some of the content is contributed by users, if any non-original material unintentionally infringes upon your rights, please submit proof of authorship
via [this link](https://github.com/Gu-f/0EArchives/issues). We will remove the content as soon as possible upon verification.  

