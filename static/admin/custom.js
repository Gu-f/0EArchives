/*
 * 零异档案后台扩展
 * - 编辑时自动写入当前登录用户
 * - 使用 Hugo 构建发布的站点 CSS 渲染预览
 * - 为贡献者页渲染结构化卡片
 *
 * Sveltia CMS 会把 window.CMS、window.html（HTM）、window.marked、window.DOMPurify
 * 暴露到全局，因此这里不需要额外加载 React 或构建工具。
 */
(function () {
  const CMS = window.CMS;

  if (!CMS || typeof CMS.registerPreviewTemplate !== "function") {
    return;
  }

  const html = window.html;

  if (!html) {
    return;
  }

  const AUTO_AUTHOR_COLLECTIONS = new Set(["posts", "docs"]);

  const isHttpUrl = (value) => /^https?:\/\//i.test(String(value || ""));

  const normalize = (value) =>
    String(value || "")
      .trim()
      .replace(/^["']|["']$/g, "")
      .toLowerCase();

  const readSignedInUser = () => {
    try {
      const value = JSON.parse(window.localStorage.getItem("sveltia-cms.user") || "null");
      return value && typeof value === "object" ? value : {};
    } catch {
      return {};
    }
  };

  const compactList = (value) =>
    Array.isArray(value) ? value.filter((item) => String(item || "").trim()) : [];

  const uniqueAuthorList = (authors, login) => {
    const values = compactList(authors).map((item) => String(item).trim());
    return values.some((item) => item.toLowerCase() === login.toLowerCase())
      ? values
      : [...values, login];
  };

  const hasContributor = (contributors, account) => {
    const login = normalize(account.login);
    const profile = normalize(account.profileURL || (login && `https://github.com/${login}`));

    return contributors.some((contributor) => {
      if (!contributor || typeof contributor !== "object") {
        return false;
      }

      const url = normalize(contributor.url);
      const githubLogin = url.match(/^https?:\/\/(?:www\.)?github\.com\/([^/?#]+)/)?.[1];

      return (
        (profile && url === profile) ||
        (login && githubLogin && decodeURIComponent(githubLogin).toLowerCase() === login)
      );
    });
  };

  const autoContributor = (contributors, account) => {
    const login = String(account.login || "").trim();
    if (!login) return contributors;

    const item = {
      name: String(account.name || "").trim() || login,
      url: account.profileURL || `https://github.com/${login}`,
      avatar: account.avatarURL || `https://github.com/${login}.png`,
    };

    const bio = String(account.bio || "").trim();
    if (bio) item.bio = bio;

    return [...compactList(contributors), item];
  };

  const dataAsObject = (entry) =>
    typeof entry?.getIn?.(["data"])?.toJS === "function"
      ? entry.getIn(["data"]).toJS()
      : entry?.getIn?.(["data"]) ?? {};

  // 保存前自动写入当前用户；已在列表中的用户不会重复追加
  if (typeof CMS.registerEventListener === "function") {
    CMS.registerEventListener({
      name: "preSave",
      handler: ({ author, entry }) => {
        const data = dataAsObject(entry);
        const collection = entry?.get?.("collection");
        const path = entry?.get?.("path") || "";
        const storedUser = readSignedInUser();
        const login = String(author?.login || storedUser.login || "").trim();

        if (!login) return;

        const account = {
          ...storedUser,
          login,
          name: author?.name || storedUser.name,
        };

        if (AUTO_AUTHOR_COLLECTIONS.has(collection)) {
          const authors = uniqueAuthorList(data.authors, login);

          if (authors.join("\n") !== compactList(data.authors).join("\n")) {
            return entry.get("data").set("authors", authors);
          }
        }

        if (collection === "pages" && path.replace(/\\/g, "/").endsWith("/contributor.md")) {
          const contributors = Array.isArray(data.contributors) ? data.contributors : [];

          if (!hasContributor(contributors, account)) {
            return entry
              .get("data")
              .set("contributors", autoContributor(contributors, account));
          }
        }
      },
    });
  }

  // 预览面板是独立 iframe；site-preview.min.css 由 Hugo 构建时发布，保证和前台使用同一套 CSS
  if (typeof CMS.registerPreviewStyle === "function") {
    CMS.registerPreviewStyle("/admin/site-preview.min.css");
    CMS.registerPreviewStyle("/admin/preview.css");
  }

  const renderMarkdown = (body) => {
    if (!body || !window.marked || !window.DOMPurify) return "";

    const rendered = window.marked.parse(
      String(body).replace(/\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/g, ""),
    );

    return typeof rendered === "string" ? window.DOMPurify.sanitize(rendered) : "";
  };

  const renderTaxonomies = (data) => {
    if (data.showTaxonomies === false) return null;

    const taxonomies = [
      ["categories", data.categories],
      ["tags", data.tags],
    ].filter(([, values]) => Array.isArray(values) && values.length);

    if (!taxonomies.length) return null;

    return html`<div class="flex flex-row flex-wrap items-center">
      ${taxonomies.flatMap(([name, values]) =>
        values.map(
          (value) => html`<a class="relative mt-[0.5rem] me-2" href=${`/${name}/`}>
            <span class="flex cursor-pointer">
              <span
                class="rounded-md border border-primary-400 px-1 py-[1px] text-xs font-normal text-primary-700 dark:border-primary-600 dark:text-primary-400"
              >
                ${value}
              </span>
            </span>
          </a>`,
        ),
      )}
    </div>`;
  };

  const ArticlePreview = ({ entry, title = "正文" }) => {
    const data = dataAsObject(entry);
    const bodyHtml = renderMarkdown(data.body);
    const showDate = data.showDate !== false;

    return html`<div
      class="dark site-preview m-auto flex h-screen max-w-7xl flex-col px-6 text-lg leading-7 text-neutral-900 sm:px-14 md:px-24 lg:px-32 dark:text-neutral"
    >
      <article>
        <header class="mt-5 max-w-prose">
          <h1 class="mt-0 text-4xl font-extrabold text-neutral-900 dark:text-neutral">
            ${data.title || title}
          </h1>
          <div class="mt-1 mb-6 text-base text-neutral-500 dark:text-neutral-400">
            ${showDate && data.date
              ? html`<time datetime=${data.date}>${String(data.date).replace("T", " ")}</time>`
              : null}
          </div>
          ${renderTaxonomies(data)}
        </header>
        <section class="mt-0 flex max-w-full flex-col prose dark:prose-invert lg:flex-row">
          <div
            class="article-content mb-20 max-w-prose"
            dangerouslySetInnerHTML=${{ __html: bodyHtml }}
          ></div>
        </section>
      </article>
    </div>`;
  };

  ["posts", "docs"].forEach((collection) => {
    CMS.registerPreviewTemplate(collection, ArticlePreview);
  });

  CMS.registerPreviewTemplate("home", ArticlePreview);
  CMS.registerPreviewTemplate("about", (props) => ArticlePreview(props));

  CMS.registerPreviewTemplate("contributor", ({ entry }) => {
    const data = entry?.getIn?.(["data"])?.toJS?.() ?? {};
    const contributors = Array.isArray(data.contributors) ? data.contributors : [];
    const body = typeof data.body === "string" ? data.body : "";
    const shortcodePattern = /\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/;
    const hasShortcode = shortcodePattern.test(body);
    const bodyHtml = renderMarkdown(body);

    return html`<div
      class="dark site-preview m-auto flex h-screen max-w-7xl flex-col px-6 text-lg leading-7 text-neutral-900 sm:px-14 md:px-24 lg:px-32 dark:text-neutral"
    >
      <article class="contributors-preview">
        <header class="mt-5 max-w-prose">
          <h1 class="mt-0 text-4xl font-extrabold text-neutral-900 dark:text-neutral">
            ${data.title || "贡献者"}
          </h1>
        </header>
        <section class="mt-0 flex max-w-full flex-col prose dark:prose-invert lg:flex-row">
          <div class="article-content mb-20 max-w-prose">
            <div class="preview-note">预览：贡献者卡片（保存后按站点样式渲染）</div>
            ${hasShortcode
              ? html`<div class="contributors-grid">
                  ${contributors.map((contributor) => {
                    const url = isHttpUrl(contributor.url) ? contributor.url : undefined;

                    return html`<a
                      class="contributor-card"
                      href=${url}
                      target=${url ? "_blank" : undefined}
                      rel=${url ? "noopener noreferrer" : undefined}
                      aria-disabled=${url ? undefined : "true"}
                    >
                      ${contributor.avatar
                        ? html`<img
                            class="contributor-avatar"
                            src=${contributor.avatar}
                            alt=${contributor.name || ""}
                          />`
                        : html`<span
                            class="contributor-avatar contributor-avatar--fallback"
                            aria-hidden="true"
                          >
                            ${Array.from(contributor.name || "?")[0]}
                          </span>`}
                      <span class="contributor-name">${contributor.name || "未命名"}</span>
                      ${contributor.bio
                        ? html`<span class="contributor-bio">${contributor.bio}</span>`
                        : null}
                      ${url
                        ? html`<span class="contributor-link" title=${url}>
                            ${url.includes("github.com") ? "GitHub" : "访问主页"}
                          </span>`
                        : null}
                    </a>`;
                  })}
                </div>`
              : html`<div class="preview-warning">
                  正文缺少 <code>${"{{< contributors >}}"}</code> 短代码，贡献者卡片不会显示。
                </div>`}
            <div
              class="article-body"
              dangerouslySetInnerHTML=${{ __html: bodyHtml }}
            ></div>
          </div>
        </section>
      </article>
    </div>`;
  });
})();
