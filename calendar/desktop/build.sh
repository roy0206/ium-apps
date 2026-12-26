#!/bin/sh
# 일정 앱 화면을 빌드해 dist/ 에 넣는다. host 에 node 가 없어도 된다(전부 container 안).
#   1) image build — npm install 만 network 를 쓴다
#   2) 단위 시험(node --test) — --network none
#   3) dist/ 꺼내기 — --network none
set -e
cd "$(dirname "$0")"
docker build -f Dockerfile.build -t ium-calendar-web .
docker run --rm --network none ium-calendar-web npm test
rm -rf dist && mkdir dist
docker run --rm --network none --user "$(id -u):$(id -g)" -v "$PWD/dist:/out" ium-calendar-web sh -c 'cp -r /dist/. /out/'
echo "dist/ 갱신됨"
