#!/usr/bin/env bash
# 将 Blowfish 指定版本同步到 themes/blowfish。
#
# 主题以普通文件的形式放在仓库里（不使用 git submodule）：Cloudflare Workers Builds 在克隆阶段
# 无法更新子模块（"error occurred while updating repository submodules"），而 Pages 没有这个问题。
# 同步时会排除 exampleSite/、images/（README 截图）、.github/ 等与站点运行无关的内容。
#
# 用法：
#   scripts/update-theme.sh              # 同步默认版本
#   scripts/update-theme.sh v3.14.0      # 同步指定 tag
#
# 国内网络访问 GitHub HTTPS 不稳定时，可以走 SSH：
#   git config --global url.git@github.com:.insteadOf https://github.com/
set -euo pipefail

VERSION="${1:-v3.13.0}"
REPO="${BLOWFISH_REPO:-https://github.com/nunocoracao/blowfish.git}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$ROOT/themes/blowfish"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git clone --quiet --depth 1 --branch "$VERSION" "$REPO" "$TMP/blowfish"

rsync -a --delete \
  --exclude='/.git' \
  --exclude='/exampleSite' \
  --exclude='/images' \
  --exclude='/.github' \
  --exclude='/.claude' \
  --exclude='/.claude-plugin' \
  --exclude='/.vscode' \
  --exclude='/.watchfire' \
  "$TMP/blowfish/" "$DEST/"

echo "Blowfish $VERSION 已同步到 themes/blowfish。"
echo "请同步更新 README 中的 Theme Ver，然后提交。"
