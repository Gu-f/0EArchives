/**
 * Worker 入口。
 *
 * 这个 Worker 同时承担两件事：
 *   1. 托管 Hugo 构建产物（wrangler.jsonc 的 assets.directory = ./public），静态请求不会执行本文件；
 *   2. 处理 CMS 鉴权路由（/auth、/callback、/oauth/*），由 run_worker_first 路由到这里。
 *
 * 如需增加其他动态路由，在这里分流后再调用 sveltia-cms-auth 的 fetch；不要改动 vendored 文件。
 */
export { default } from './sveltia-cms-auth.js';
