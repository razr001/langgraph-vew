# Deployment / 部署

Set a strong secret key and start the production stack:

```bash
export LANGGRAPH_VIEW_SECRET_KEY="$(openssl rand -hex 32)"
docker compose up --build -d
curl --fail http://127.0.0.1:3030/api/health
```

Open `http://127.0.0.1:3030`, add a `docker` connection, and use
`http://fixture:2024` for the bundled representative service. Persist `/data`
and back it up before upgrades. The container runs as the unprivileged `node`
user and exposes health checks.

设置高强度 `LANGGRAPH_VIEW_SECRET_KEY` 后启动 Compose。浏览器访问 3030
端口；容器内 LangGraph 地址使用 `http://fixture:2024`。升级前备份 `/data`。
远程连接必须使用 HTTPS，密钥仅在服务端加密保存。
