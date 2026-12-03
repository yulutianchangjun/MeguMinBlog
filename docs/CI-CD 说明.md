# CI / CD 说明

仓库内置两条 GitHub Actions 流水线，位于 `.github/workflows/`。

| 工作流 | 触发时机 | 作用 |
| --- | --- | --- |
| `ci.yml` | push 到 `main`、PR 到 `main`、手动 | 前端 `typecheck` + `build`、后端 `mvn package`，产物作为 artifact 保留 3 天 |
| `cd.yml` | 推送 `v*` 标签、手动 | 构建前后端 → 上传到服务器 → 执行 `deploy/deploy.sh`（备份、原子替换、健康检查、失败回滚、幂等迁移） |

> 只改 `docs/` 或 `*.md` 的提交不会触发 CI，避免文档改动白白消耗额度。

---

## 一、首次启用（只需做一次）

### 1. 生成部署专用密钥（在你本地执行）

```bash
ssh-keygen -t ed25519 -C "github-actions-deploy" -f ~/.ssh/blog_deploy -N ""
```

- 私钥 `~/.ssh/blog_deploy` → 后面填进 GitHub Secret
- 公钥 `~/.ssh/blog_deploy.pub` → 加到服务器：

```bash
ssh root@43.108.33.215 "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys" < ~/.ssh/blog_deploy.pub
```

### 2. 配置仓库 Secrets

GitHub 仓库 → **Settings → Secrets and variables → Actions → New repository secret**：

| Secret | 值 | 说明 |
| --- | --- | --- |
| `SSH_HOST` | `43.108.33.215` | 服务器地址 |
| `SSH_USER` | `root` | 登录用户 |
| `SSH_PRIVATE_KEY` | `blog_deploy` 私钥全文 | 包含 `-----BEGIN OPENSSH PRIVATE KEY-----` 与结尾 |
| `SSH_PORT` | `22` | 可选，不填默认 22 |

**没配置这些 Secret 时，打 tag 不会失败**：CD 会在第一步输出一条 warning 并跳过部署，只完成构建。

### 3. 服务器前置检查

`deploy.sh` 假定服务器上已有 `/var/www/blog`（`.env`、`docker-compose.yml`、`backend/`、`dist/`），这些在首次手工部署时已就位，无需额外准备。

服务器需要能执行 `docker compose`、`curl`、`tar`（Ubuntu 22.04 默认都有）。

---

## 二、日常发布流程

```bash
# 1. 改完代码，提交
git add -A
git commit -m "feat: 某功能"

# 2. 打标签并推送（标签推送才会触发 CD）
git tag v1.2.0
git push origin main
git push origin v1.2.0
```

推送后：

1. Actions 里 `CD` 开始构建（约 3-5 分钟，Maven 首次会久一些）
2. 构建成功 → SSH 上传 `dist.tgz`、`app.jar`、`deploy.sh` 到 `/tmp/`
3. 服务器执行 `deploy.sh`：
   - 备份为 `dist.bak-<时间戳>` / `app.jar.bak-<时间戳>`
   - 前端解压到 `dist.new` 再整体替换（避免 Nginx 读到半成品）
   - `docker compose up -d --build backend`
   - 轮询健康检查最长 60 秒，**超时自动回滚**并退出非 0
   - 执行幂等 SQL 迁移（当前只有 `blog_anniversary.visible` 一列）
   - `curl` 自检 `/api/posts`、`/api/site`

也可以在 Actions 页面点 **Run workflow** 手动触发 CD（用默认分支最新代码）。

---

## 三、手动部署（不走 Actions）

CI/CD 不是唯一路径，任何时候都可以手动：

```bash
# 本地
npm run build
cd backend && mvn -DskipTests package && cd ..
tar -czf /tmp/dist.tgz -C dist .
scp -C /tmp/dist.tgz backend/blog-admin/target/app.jar root@43.108.33.215:/tmp/
scp deploy/deploy.sh root@43.108.33.215:/tmp/

# 服务器
ssh root@43.108.33.215 "bash /tmp/deploy.sh"
```

`deploy.sh` 与 CD 调用的是同一个脚本，行为完全一致（含回滚）。

---

## 四、回滚

`deploy.sh` 只会在健康检查失败时自动回滚。发布后发现业务问题需要人工回滚：

```bash
ssh root@43.108.33.215
cd /var/www/blog
ls -d dist.bak-* | tail -3
mv dist dist.broken-$(date +%m%d%H%M)
mv dist.bak-11241829 dist

cp -a backend/app.jar.bak-11241829 backend/app.jar
docker compose up -d --build backend
```

---

## 五、注意事项

- **CD 不跑测试**：后端目前没有测试用例，`mvn -DskipTests`；前端只做 `vue-tsc` 类型检查。若后续加测试，把 `ci.yml` 里的 `npm run test` / `mvn test` 打开即可。
- **数据库迁移必须幂等**：`deploy.sh` 里用 `information_schema` 判断列是否存在，新增迁移时保持同样写法，否则重复部署会报错。
- **服务器磁盘**：每次部署都会新增一个 `dist.bak-*`，建议定期清理，只留最近 2-3 个。
- **标签即发布**：`v*` 标签会直接部署到生产，打标签前请确认分支是干净的、CI 是绿的。
