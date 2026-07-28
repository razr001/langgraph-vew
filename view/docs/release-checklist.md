# Release Checklist / 发布检查清单

- Run `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm test:integration`,
  and `pnpm test:e2e`.
- Build the image and verify `/api/health`, `/api/diagnostics`, and the browser
  shell.
- Confirm `LANGGRAPH_VIEW_SECRET_KEY` is supplied through the deployment secret
  manager and `/data` is writable only by the service account.
- Review compatibility limitations, localized journeys, dependency audit, and
  the immutable `cli/` reference hash.
- Record the prior image digest. Roll back by restoring the prior image and
  workspace backup; never downgrade the workspace file without a backup.

发布前执行全部验证、镜像冒烟测试、密钥与数据目录权限检查，并记录上一镜像摘要。
回滚时恢复旧镜像和工作区备份，不要直接降级持久化格式。
