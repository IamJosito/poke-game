# Deployment

[← Back to the README](../README.md)

Merging `dev` into `master` publishes the game. No other branch is deployed.

| Part     | Where                        | Settings                               |
| -------- | ---------------------------- | -------------------------------------- |
| Frontend | [Vercel](https://vercel.com) | `frontend/vercel.json`                 |
| API      | [Render](https://render.com) | `render.yaml` and `backend/Dockerfile` |
| Database | [Neon](https://neon.com)     | Its connection is set in Render        |

## Frontend

Vercel publishes the prerendered site from `frontend/` and forwards `/api` to the API. Live battles and trades connect to the API directly, as they use a WebSocket.

## API

Render deploys the Docker image when a push to `master` changes `backend/` and CI passes. CI builds that same image and checks that it starts. Database migrations run on startup.

To set it up the first time:

1. Create a Neon project and copy its direct connection string (connection pooling off).
2. In Render, choose **New > Blueprint** and connect this repository with the `master` branch.
3. Fill in the variables Render asks for. They are listed in `render.yaml`.

Their values live only in the Render dashboard: never commit them.

`/health` answers without touching the database. Point any uptime check there.
