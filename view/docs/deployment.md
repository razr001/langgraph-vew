# Deployment / 部署

Start the production stack and verify the health endpoint:

```bash
docker compose up --build -d
curl --fail http://127.0.0.1:3030/api/health
```

Open `http://127.0.0.1:3030`, enter `http://fixture:2024` in the address bar,
and press Enter. The active connection handle and its credentials are held only
in server memory and are replaced when another address is opened. `/data`
persists graph layouts and interface preferences; back it up before upgrades.
The container runs as the unprivileged `node` user.

启动生产环境并检查健康状态：

```bash
docker compose up --build -d
curl --fail http://127.0.0.1:3030/api/health
```

访问 `http://127.0.0.1:3030`，在地址栏输入 `http://fixture:2024` 并按回车。
活动连接句柄及其凭据仅保存在服务端内存中，打开其他地址时会被替换。`/data`
仅持久化图布局和界面偏好；升级前请先备份。容器使用非特权 `node` 用户运行。
