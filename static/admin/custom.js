/*
 * 零异档案后台扩展
 * - 给「贡献者」单页注入预览样式
 * - 用自定义预览模板把 contributors 结构化数据渲染成卡片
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

  // 预览面板是独立 iframe，需要单独注入样式
  if (typeof CMS.registerPreviewStyle === "function") {
    CMS.registerPreviewStyle("/admin/preview.css", {
      collection: "pages",
      file: "contributor",
    });
  }

  CMS.registerPreviewTemplate("contributor", ({ entry }) => {
    const data = entry?.getIn?.(["data"])?.toJS?.() ?? {};
    const contributors = Array.isArray(data.contributors) ? data.contributors : [];
    const body = typeof data.body === "string" ? data.body : "";
    const shortcodePattern = /\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/;
    const hasShortcode = shortcodePattern.test(body);

    let bodyHtml = "";

    if (body && window.marked && window.DOMPurify) {
      // 短代码在预览里不需要显示，卡片由上方模板单独渲染
      const markdown = body.replace(
        /\{\{[<%]\s*contributors\s*\/?\s*[>%]\}\}/g,
        "",
      );
      const rendered = window.marked.parse(markdown);

      if (typeof rendered === "string") {
        bodyHtml = window.DOMPurify.sanitize(rendered);
      }
    }

    return html`
      <article class="contributors-preview">
        <h1 class="preview-title">${data.title || "贡献者"}</h1>
        ${data.description
          ? html`<p class="preview-description">${data.description}</p>`
          : null}
        <div class="preview-note">
          预览：贡献者卡片（保存后按站点样式渲染）
        </div>
        ${hasShortcode
          ? html`<div class="contributors-grid">
              ${contributors.map((contributor) => {
                const url =
                  typeof contributor.url === "string" &&
                  /^https?:\/\//i.test(contributor.url)
                    ? contributor.url
                    : undefined;

                return html`
                  <a
                    class="contributor-card"
                    href=${url}
                    target=${url ? "_blank" : undefined}
                    rel=${url ? "noopener noreferrer" : undefined}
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
                    <span class="contributor-name">
                      ${contributor.name || "未命名"}
                    </span>
                    ${contributor.bio
                      ? html`<span class="contributor-bio">
                          ${contributor.bio}
                        </span>`
                      : null}
                    ${url
                      ? html`<span
                          class="contributor-link"
                          title=${url}
                        >
                          ${url.includes("github.com")
                            ? "GitHub"
                            : "访问主页"}
                        </span>`
                      : null}
                  </a>
                `;
              })}
            </div>`
          : html`<div class="preview-warning">
              正文缺少 <code>${"{{< contributors >}}"}</code> 短代码，贡献者卡片不会显示。
            </div>`}
        ${bodyHtml
          ? html`<section
              class="preview-body"
              dangerouslySetInnerHTML=${{ __html: bodyHtml }}
            />`
          : null}
      </article>
    `;
  });
})();
