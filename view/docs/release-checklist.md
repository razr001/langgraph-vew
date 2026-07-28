# Release Checklist / 发布检查清单

- Run `pnpm install --frozen-lockfile`, `pnpm verify`, `pnpm test:integration`,
  and `pnpm test:e2e`.
- Build the image and verify `/api/health`, `/api/diagnostics`, and the browser
  shell.
- Confirm `/data` is writable only by the service account and contains no
  connection addresses or credentials.
- Verify that opening a second server invalidates the first session handle.
- Review compatibility limitations, localized journeys, dependency audit, and
  the immutable `cli/` reference hash.
- Record the prior image digest. Roll back by restoring the prior image and
  workspace backup; never downgrade the workspace file without a backup.

- 执行依赖安装、完整质量门禁、集成测试和端到端测试。
- 构建镜像，并验证健康检查、诊断接口和浏览器界面。
- 确认 `/data` 仅允许服务账号写入，且不包含连接地址或凭据。
- 确认打开第二个服务器后，第一个会话句柄立即失效。
- 检查兼容性限制、中英文流程、依赖审计以及只读 `cli/` 的哈希。
- 记录上一版本镜像摘要；回滚时恢复旧镜像和工作区备份，不要直接降级工作区格式。
