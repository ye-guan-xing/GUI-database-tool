# GUI Database Tool

一个面向新手的数据库可视化工具，可用Agent提问，来进行学习

## 项目简介

这个项目主要解决三件事：

- 连 MySQL，查看表结构，浏览和修改数据
- 连 Redis，执行常用 key/value 命令
- 把当前数据库上下文交给独立 Agent，做结构解释、SQL 草拟和查询排错

适合本地学习、调试、演示和轻量实验。

## 功能特性

- MySQL 连接管理
- 自动尝试创建目标数据库
- 表列表和字段结构查看
- 分页、筛选、排序
- 行级新增、编辑、删除
- SQL 预览
- Redis 连接管理
- `PING`、`SET`、`GET`、`TTL`、`INCR`
- Agent 健康检查
- `explain_schema`、`draft_sql`、`debug_query`

## 架构

```text
frontend (Vue 3 / Vite, :5173)
  -> /api
backend (NestJS, :3000)
  -> MySQL
  -> Redis
  -> Agent Service
agent-service (FastAPI + LangGraph, :8000)
  -> OpenAI-compatible API
```

## 技术栈

- Frontend: Vue 3, Vite, Axios
- Backend: NestJS, TypeScript, mysql2, ioredis
- Agent Service: FastAPI, LangGraph, LangChain, langchain-openai

## 目录结构

```text
.
├─ frontend/
├─ backend/
├─ agent-service/
└─ 开发文档/
```

## 快速开始

### 1. 启动后端

```bash
cd backend
npm install
npm run start:dev
```

后端默认端口：`3000`

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

前端默认端口：`5173`

开发环境下，前端会把 `/api` 代理到 `http://localhost:3000`。

### 3. 启动 Agent 服务

```powershell
cd C:\Users\acye\Desktop\Side_Project\GUI-database-tool\agent-service

uv venv
.\.venv\Scripts\Activate.ps1

uv pip install -r requirements.txt

$env:OPENAI_API_KEY="你的key"
$env:OPENAI_MODEL="gpt-4o-mini"
# 如果要自定义网关，再加这一行
# $env:OPENAI_BASE_URL="你的base_url"

uv run uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

Agent 服务默认端口：`8000`

## 环境变量

### `agent-service`

必填：

- `OPENAI_API_KEY`

可选：

- `OPENAI_MODEL`，默认 `gpt-4o-mini`
- `OPENAI_BASE_URL`

### `backend`

可选：

- `LANGGRAPH_SERVICE_URL`，默认 `http://127.0.0.1:8000`

## 页面能力

### Connections

- 连接和断开 MySQL
- 连接和断开 Redis
- 查看当前连接状态

### MySQL

- 查看数据库内表列表
- 查看表结构
- 浏览表数据
- 条件筛选
- 字段排序
- 分页查询
- 新增行
- 编辑行
- 删除行
- 查看最近一次操作对应的 SQL 预览

### Redis

- `PING`
- `SET`
- `GET`
- `TTL`
- `INCR`
- 查看最近一次命令结果和命令预览

### Agent

- `explain_schema`：解释表结构和字段含义
- `draft_sql`：根据需求草拟 SQL
- `debug_query`：辅助排查 SQL 或查询问题

Agent 请求会自动带上当前数据库、当前表和表结构上下文。

