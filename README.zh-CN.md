# LangGraph View

[English](./README.md) | [简体中文](./README.zh-CN.md)

一个双语(English / 简体中文)的 [LangGraph](https://github.com/langchain-ai/langgraph) 应用可视化调试器。连接任意 LangGraph API 服务器(`langgraph dev`、`langgraph up` 或兼容的远程端点),即可将图谱渲染为可交互画布、流式查看运行、单步执行、在中断处暂停、编辑 checkpoint 状态并进行调试——全部在浏览器中完成。

浏览器不会直接访问你的 LangGraph 服务器。容器内的服务端代理(BFF)负责持有连接并转发流;只有图谱布局和界面偏好会被持久化到磁盘。

![langgraph-view](./view.png "langgraph-view")

## 快速开始

```bash
docker run -d --name langgraph-view \
  -p 3030:3030 \
  -v langgraph-view-data:/data \
  drinkjs/langgraph-view:latest
```

打开 <http://localhost:3030>,在地址栏填入你的 LangGraph 服务器地址。

或使用 Docker Compose:

```bash
docker compose -f compose.prod.yaml up -d
```

## 连接到你的 LangGraph 服务器

在另一个项目中启动你的 LangGraph 应用,例如:

```bash
langgraph dev      # API 服务于 http://localhost:2024
```

由于 BFF 运行在**容器内部**,由它在服务端连接你的 LangGraph 服务器,因此你填写的地址必须能从容器内部访问(而不是从浏览器访问):

- **Docker Desktop(macOS / Windows):** `http://host.docker.internal:2024`
- **Linux:** `http://172.17.0.1:2024`(默认 `docker0` 网关),或加 `--add-host=host.docker.internal:host-gateway` 后用 `http://host.docker.internal:2024`
- **`--network host`:** `http://localhost:2024`

## 环境变量

| 变量 | 默认值(镜像内) | 说明 |
| --- | --- | --- |
| `LANGGRAPH_VIEW_DATA_DIR` | `/data` | 持久化工作区数据的目录(图谱布局、断点、界面偏好)。请在此挂载卷。 |
| `PORT` | `3030` | 服务监听的 HTTP 端口。 |
| `HOSTNAME` | `0.0.0.0` | 绑定的网络接口。在容器中保持 `0.0.0.0`,端口才能从宿主机访问。 |
| `NODE_ENV` | `production` | 运行模式。 |
| `NEXT_TELEMETRY_DISABLED` | `1` | 关闭 Next.js 遥测。 |

LangGraph 服务器地址**不是**环境变量——它在运行时于界面中填写(保存在你的浏览器),由 BFF 代理。

## 端口与卷

- **端口 `3030`** —— Web 界面与 BFF(API 路由)。用 `-p <宿主机端口>:3030` 覆盖宿主机端口。
- **`/data` 卷** —— 跨重启持久化工作区数据。可挂载命名卷(如上),或挂载宿主机目录(`-v "$PWD/data:/data"`)。

## 健康检查

镜像内置 Docker `HEALTHCHECK`,轮询 `http://127.0.0.1:3030/api/health`。查看状态:

```bash
docker inspect --format '{{.State.Health.Status}}' langgraph-view
```

## 许可证

MIT