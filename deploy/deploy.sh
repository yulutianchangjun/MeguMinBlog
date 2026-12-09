#!/usr/bin/env bash
#
# 服务器端部署脚本：由 GitHub Actions 通过 SSH 调用，也可以在服务器上手动执行。
#
# 前置条件：
#   /tmp/dist.tgz  前端产物压缩包（内容为 dist 目录里的文件）
#   /tmp/app.jar   后端可执行 jar
#
# 用法：
#   bash /var/www/blog/deploy.sh
#
# 行为：
#   1. 备份当前 dist 与 app.jar（按时间戳）
#   2. 原子替换前端、替换 jar 并重建 backend 容器
#   3. 等待健康检查，超时自动回滚
#   4. 执行幂等的数据库结构迁移
#
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/blog}"
HOST_HEADER="${HOST_HEADER:-cy-666.xyz}"
# 保留最近几份备份（部署成功后才清理，回滚仍然有上一个版本可用）
KEEP_BACKUPS="${KEEP_BACKUPS:-3}"
# 备份放在 web 根之外：/var/www/blog 由 Nginx 提供服务，备份留在里面
# 一旦 root 写错一层就会被直接下载（源码/配置泄露），必须隔离
BACKUP_DIR="${BACKUP_DIR:-/var/backups/blog}"
cd "$APP_DIR"

TS=$(date +%m%d%H%M)
DIST_PKG=/tmp/dist.tgz
JAR_PKG=/tmp/app.jar

log() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$1"; }

# ---------- 0. 产物校验 ----------
[ -s "$DIST_PKG" ] || { echo "缺少 $DIST_PKG" >&2; exit 1; }
[ -s "$JAR_PKG" ] || { echo "缺少 $JAR_PKG" >&2; exit 1; }
tar -tzf "$DIST_PKG" >/dev/null || { echo "dist 包损坏" >&2; exit 1; }

# ---------- 1. 备份（web 根之外） ----------
mkdir -p "$BACKUP_DIR"
log "备份当前版本到 $BACKUP_DIR（$TS）"
cp -a dist "$BACKUP_DIR/dist-$TS"
cp -a backend/app.jar "$BACKUP_DIR/app.jar-$TS"

# ---------- 2. 前端原子替换 ----------
log "替换前端"
rm -rf dist.new
mkdir dist.new
tar -xzf "$DIST_PKG" -C dist.new
rm -rf dist
mv dist.new dist

# ---------- 3. 后端重建 ----------
log "替换后端 jar 并重建容器"
mv "$JAR_PKG" backend/app.jar
docker compose up -d --build backend

# ---------- 4. 健康检查（失败回滚） ----------
log "等待 backend 健康检查"
healthy=0
for i in $(seq 1 30); do
  status=$(docker ps --filter name=blog-backend --format '{{.Status}}' || true)
  if echo "$status" | grep -q healthy; then
    healthy=1
    break
  fi
  sleep 2
done

if [ "$healthy" -ne 1 ]; then
  echo "健康检查超时，开始回滚" >&2
  docker logs --tail 60 blog-backend >&2 || true
  rm -rf dist
  mv "$BACKUP_DIR/dist-$TS" dist
  cp -a "$BACKUP_DIR/app.jar-$TS" backend/app.jar
  docker compose up -d --build backend
  exit 1
fi

# ---------- 5. 数据库迁移（幂等） ----------
log "执行数据库迁移"
docker compose exec -T mysql sh -c \
  'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' <<'SQL'
SET @exist := (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'blog_anniversary' AND column_name = 'visible'
);
SET @stmt := IF(@exist = 0,
  'ALTER TABLE blog_anniversary ADD COLUMN visible TINYINT(1) NOT NULL DEFAULT 1 COMMENT ''1 显示 / 0 隐藏'' AFTER sort',
  'SELECT 1');
PREPARE s FROM @stmt;
EXECUTE s;
DEALLOCATE PREPARE s;
SQL

# ---------- 6. 接口自检 ----------
log "接口自检"
for path in /api/posts /api/site; do
  code=$(curl -s -o /dev/null -w '%{http_code}' -k -H "Host: $HOST_HEADER" "https://127.0.0.1$path")
  echo "  $path -> $code"
  [ "$code" = "200" ] || { echo "接口 $path 异常" >&2; exit 1; }
done

# ---------- 7. 清理历史备份 ----------
old_dist=$(ls -dt "$BACKUP_DIR"/dist-* 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | wc -l)
old_jar=$(ls -t "$BACKUP_DIR"/app.jar-* 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | wc -l)
ls -dt "$BACKUP_DIR"/dist-* 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -rf
ls -t "$BACKUP_DIR"/app.jar-* 2>/dev/null | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm -f
log "清理历史备份：dist ${old_dist} 个 / jar ${old_jar} 个（保留最近 $KEEP_BACKUPS 份）"

log "部署完成：dist=$TS jar=$TS"
echo "回滚点：$BACKUP_DIR/dist-$TS / $BACKUP_DIR/app.jar-$TS"
