#!/bin/sh
# Cloudflare Pages build: copy ONLY the public site into dist/.
# The repo is private and also holds paper/, research/, diagrams/ etc.,
# which must never be served. Add new public files to the list below.
set -eu
rm -rf dist
mkdir -p dist/fonts
cp index.html _headers site.webmanifest favicon.ico dist/
cp ./*.png dist/
cp fonts/*.woff2 dist/fonts/
echo "Built dist/:"
ls -la dist dist/fonts
