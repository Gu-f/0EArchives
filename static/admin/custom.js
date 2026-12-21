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

  const decodePathSegment = (segment) => {
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  };

  const previewBaseForEntry = (entry) => {
    const path = String(entry?.get?.("path") || "")
      .trim()
      .replace(/\\/g, "/")
      .replace(/^\/+/, "");
    const collection = String(entry?.get?.("collection") || "");
    const slug = String(entry?.get?.("slug") || "").trim();

    // Hugo 的 URL 会转为小写；posts / docs 的最终资源目录优先按 slug 判断。
    if ((collection === "posts" || collection === "docs") && slug) {
      const segment = encodeURIComponent(decodePathSegment(slug)).toLowerCase();

      return new URL(`/${collection}/${segment}/`, window.location.origin).href;
    }

    const route = (() => {
      if (!path) {
        if (collection === "posts") return "posts/";
        if (collection === "docs") return "docs/";
        return "";
      }

      const repoPath = path.replace(/^.*?\/content\//, "");

      if (/^_index\./i.test(repoPath)) {
        return "";
      }

      return repoPath
        .replace(/\.(?:md|markdown|html)$/i, "/")
        .replace(/(^|\/)index\/$/i, "$1")
        .split("/")
        .filter(Boolean)
        .map((segment) => encodeURIComponent(decodePathSegment(segment)).toLowerCase())
        .join("/");
    })();

    const pagePath = route ? `/${route}/` : "/";

    return new URL(pagePath, window.location.origin).href;
  };

  const repoPathForSource = (entryPath, source) => {
    const cleanPath = String(source || "").trim().split(/[?#]/)[0];

    if (!cleanPath || isHttpUrl(cleanPath) || /^(?:data:|blob:)/i.test(cleanPath)) {
      return undefined;
    }

    // CMS 里的公开路径（/img/...）在仓库中通常位于 static/。
    if (cleanPath.startsWith("/")) {
      return `static${cleanPath}`;
    }

    const normalizedEntryPath = String(entryPath || "").replace(/\\/g, "/");
    const contentIndex = normalizedEntryPath.toLowerCase().indexOf("content/");

    if (contentIndex < 0) {
      return undefined;
    }

    const contentRoot = normalizedEntryPath.slice(0, contentIndex + "content/".length);
    const entrySegments = normalizedEntryPath
      .slice(contentIndex + "content/".length)
      .split("/")
      .filter(Boolean);

    // 去掉 entry 文件本身，得到 entry 所在目录。
    entrySegments.pop();

    const sourceSegments = cleanPath.split("/").filter((segment) => segment && segment !== ".");
    const targetSegments = [];

    for (const segment of sourceSegments) {
      if (segment === "..") {
        targetSegments.pop();
      } else {
        targetSegments.push(decodePathSegment(segment));
      }
    }

    return `${contentRoot}${[...entrySegments, ...targetSegments].join("/")}`;
  };

  const draftMediaFilesFor = (entry) => {
    const files = entry?.getIn?.(["mediaFiles"]);

    if (!files || typeof files.toJS !== "function") {
      return [];
    }

    try {
      const list = files.toJS();
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  };

  const draftBlobURLForSource = (source, entry) => {
    const cleanPath = String(source || "").trim().split(/[?#]/)[0];
    const fileName = decodePathSegment(cleanPath.split("/").pop() || "");

    if (!fileName) {
      return undefined;
    }

    return draftMediaFilesFor(entry).find((file) => {
      const filePath = String(file?.path || "").replace(/\\/g, "/");
      const url = String(file?.url || file?.displayURL || "");

      return (
        /^blob:/i.test(url) &&
        (filePath === cleanPath ||
          filePath.endsWith(`/${fileName}`) ||
          String(file?.name || "") === fileName)
      );
    })?.url;
  };

  const assetCandidatesForSource = (source, entryPath) => {
    const cleanSource = String(source || "").trim();
    const candidates = [cleanSource];
    const repoPath = repoPathForSource(entryPath, cleanSource);

    if (repoPath && !candidates.includes(repoPath)) {
      candidates.push(repoPath);
    }

    return candidates;
  };

  const previewAssetURL = (source, entry, getAsset) => {
    const value = String(source || "").trim();

    if (!value) {
      return undefined;
    }

    // 尚未保存/发布的草稿文件通常已经是 blob URL；已保存但未发布的文件由 getAsset 提供。
    if (isHttpUrl(value) || /^(?:data:|blob:)/i.test(value)) {
      return value;
    }

    const draftURL = draftBlobURLForSource(value, entry);

    if (draftURL) {
      return draftURL;
    }

    const entryPath = entry?.get?.("path") || "";

    for (const candidate of assetCandidatesForSource(value, entryPath)) {
      try {
        const asset = getAsset?.(candidate);
        const url = asset?.url;

        // Sveltia 的 AssetProxy 初始值可能是 /content/...，甚至带上站点域名的 HTTP URL；
        // 加载完成后才会换成 blob: URL。这里只接受 blob，其余交给下方按 Hugo URL 拼接，
        // 避免预览指向线上不存在的 /content/...。
        if (url && /^blob:/i.test(url)) {
          return url;
        }
      } catch {
        // 找不到 asset 时继续尝试其他路径。
      }
    }

    return undefined;
  };

  const previewSourceURL = (source, entry, getAsset) => {
    const value = String(source || "").trim();

    if (!value) {
      return undefined;
    }

    if (value.startsWith("/") || isHttpUrl(value) || /^(?:data:|blob:)/i.test(value)) {
      return value;
    }

    const blobURL = previewAssetURL(value, entry, getAsset);

    if (blobURL) {
      return blobURL;
    }

    try {
      return new URL(value, previewBaseForEntry(entry)).href;
    } catch {
      return undefined;
    }
  };

  const markdownBodyForPreview = (body, entry, getAsset) => {
    const value = String(body || "");

    // Sveltia 的 renderRichText 只处理 CMS 自己理解的媒体路径；Hugo page bundle 的
    // `./image.webp` 会被它留在原处，再被 iframe 的 <base href="/"> 解析成根路径。
    // 因此这里在送入 CMS 渲染器前，只对预览副本做 Hugo URL / 草稿 blob URL 替换。
    const rewrittenHTML = value.replace(
      /(<img\b[^>]*\bsrc=)(["'])(.*?)(\2)([^>]*>)/gis,
      (match, prefix, quote, source, quoteEnd, suffix) => {
        const nextSource = previewSourceURL(source, entry, getAsset);

        return nextSource ? `${prefix}${quote}${nextSource}${quoteEnd}${suffix}` : match;
      },
    );

    return rewrittenHTML.replace(
      /(!\[[^\]]*\]\()([^)]+)(\))/g,
      (match, prefix, destination, suffix) => {
        const details = destination.trim().match(/^(\S+)(?:\s+([^]+))?$/);

        if (!details) {
          return match;
        }

        const nextSource = previewSourceURL(details[1], entry, getAsset);

        if (!nextSource) {
          return match;
        }

        return `${prefix}${nextSource}${details[2] ? ` ${details[2]}` : ""}${suffix}`;
      },
    );
  };

  /**
   * 用 Sveltia 官方的 renderRichText 渲染正文。它会走 CMS 内置管线：
   * Markdown -> HTML、内部图片地址 -> blob URL、代码高亮、DOMPurify 清理。
   * 这比我们直接用 marked + DOMPurify 更适合未发布/草稿图片。
   */
  const RichTextPreview = ({ body, className = "article-content mb-20 max-w-prose" }) => {
    let destroy;
    let host;

    return html`<div
      class=${className}
      ref=${(element) => {
        if (element) {
          host = document.createElement("div");
          destroy = CMS.renderRichText(
            host,
            String(body || "").replace(
              /\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/g,
              "",
            ),
            { fieldConfig: { breaks: true } },
          );
          element.replaceChildren(host);
        } else if (typeof destroy === "function") {
          destroy();
          destroy = undefined;
          host = undefined;
        }
      }}
    ></div>`;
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

  const ArticlePreview = ({ entry, getAsset, title = "正文" }) => {
    const data = dataAsObject(entry);
    const showDate = data.showDate !== false;
    const previewBody = markdownBodyForPreview(data.body, entry, getAsset);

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
          ${RichTextPreview({ body: previewBody })}
        </section>
      </article>
    </div>`;
  };

  ["posts", "docs"].forEach((collection) => {
    CMS.registerPreviewTemplate(collection, ArticlePreview);
  });

  CMS.registerPreviewTemplate("home", ArticlePreview);
  CMS.registerPreviewTemplate("about", (props) => ArticlePreview(props));

  CMS.registerPreviewTemplate("contributor", ({ entry, getAsset }) => {
    const data = entry?.getIn?.(["data"])?.toJS?.() ?? {};
    const contributors = Array.isArray(data.contributors) ? data.contributors : [];
    const body = typeof data.body === "string" ? data.body : "";
    const shortcodePattern = /\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/;
    const hasShortcode = shortcodePattern.test(body);
    const previewBody = markdownBodyForPreview(body, entry, getAsset);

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
                    const avatarURL =
                      previewAssetURL(contributor.avatar, entry, getAsset) ||
                      contributor.avatar;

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
                            src=${avatarURL}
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
            ${RichTextPreview({ body: previewBody, className: "article-body mt-8" })}
          </div>
        </section>
      </article>
    </div>`;
  });
})();
