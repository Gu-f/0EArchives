# 0EArchives

零异(0E)档案 - 用于记录一些奇幻世界的人、物介绍等等。  
详细介绍见[Website](https://0e.pw)

### hugo_extended 版本安装

建议版本：hugo_extended v0.172.3（Blowfish v3.13.0 要求 0.169.0 ~ 0.172.3，且必须为 extended）  
[hugo](https://github.com/gohugoio/hugo/releases)

### Themes

Theme Ver: 3.13.0

#### 主题目录

`themes/blowfish/` 是 [Blowfish](https://github.com/nunocorcao/blowfish) v3.13.0 的完整拷贝
（已去掉 `exampleSite/`、`images/`、`.github/` 等与站点运行无关的内容，保留 LICENSE）。
克隆仓库后无需任何额外步骤即可直接构建。

`hugo server --bind="0.0.0.0" --port=12345 -D --baseURL="http://127.0.0.1:12345"` # 开发Server  

#### 升级主题

`scripts/update-theme.sh`  # 同步到默认版本（脚本内的 v3.13.0）  
`scripts/update-theme.sh v3.14.0`  # 同步到指定 tag；随后更新上面的 Theme Ver 并提交  
`git config --global url.git@github.com:.insteadOf https://github.com/`  # 可选

### 网页编辑后台

站点提供网页编辑能力，入口为 `https://0e.pw/admin/`。

后台文件位于 `static/admin/`，随 Hugo 构建原样发布：

- `static/admin/index.html`：后台入口页面
- `static/admin/config.yml`：内容模型配置（集合、字段、发布流程）
- `static/admin/custom.css`：后台界面微调（与站点蓝色主题保持一致）
- `static/admin/custom.js`：站点预览模板、自动作者、贡献者页的自定义卡片预览
- `static/admin/preview.css`：预览容器校正样式（预览是独立 iframe，需单独注入）
- `layouts/index.html`：在构建时把站点 CSS 发布为 `/admin/site-preview.min.css`，
  供 CMS 预览使用稳定 URL，避免 Hugo 指纹文件名变化导致预览失效

后台脚本固定为 `@sveltia/cms@5.15.1`；升级时请同步检查 `custom.js` 用到的
`CMS.registerPreviewTemplate` / `CMS.registerPreviewStyle` API 是否仍然兼容。

采用 **Open Authoring** 模式：任何 GitHub 用户登录后，改动会保存在其自己的 fork 分支中，
并通过 Pull Request 提交到本仓库的 `main` 分支，由维护者审核后合并。维护者本人拥有仓库写权限，
可直接在仓库分支上使用完整的 Editorial Workflow。

「贡献者」单页使用结构化的 `contributors` 列表（名称、主页链接、头像、简介），
正文中的 `{{< contributors >}}` 短代码会把列表渲染成卡片；卡片样式在 `assets/css/custom.css`。

后台保存「档案」或「文档」时，`custom.js` 的 `preSave` 钩子会自动把当前登录用户的
GitHub login 写入 `authors`；该用户已在列表中时不会重复添加。

新贡献者的信息也会自动同步：编辑并保存「贡献者」单页时，CMS 会补上当前登录用户；
对普通页面的 Pull Request，`.github/workflows/auto-contributor.yml` 会在 PR 合入后
读取 PR 作者资料并追加到 `content/contributor.md`。已存在的贡献者不会重复添加。

### 部署（Cloudflare Workers）

站点与 CMS 鉴权端点部署为**同一个 Worker**（`0earchives`），由 Workers Builds 在 push 时自动构建：

| 设置 | 值 |
| --- | --- |
| Production branch | `main` |
| Build command | `hugo --gc --minify` |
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

