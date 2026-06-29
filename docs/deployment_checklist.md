# QueryCraft AI Deployment Checklist

## Frontend: Vercel

- Set project root to the repository root.
- Build command: `cd frontend && npm install && npm run build`
- Output directory: `frontend/dist`
- Configure environment variables:
  - `VITE_API_URL=https://your-render-service.onrender.com`
  - `VITE_APP_NAME=QueryCraft AI`
  - `VITE_ENVIRONMENT=production`

## Backend: Render

- Use `render.yaml` or create a Node web service manually.
- Root directory: `backend`
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`
- Configure environment variables from `backend/.env.example`.
- Required production secrets:
  - `JWT_SECRET`
  - `JWT_REFRESH_SECRET`
  - `FRONTEND_URL`
  - `BACKEND_URL`

## Verification

- `/liveness` returns status `live`.
- `/readiness` returns status `ready` and database `ok`.
- `/api/health` returns version, database, AI, email, and timestamp.
- Frontend build completes with `npm run build`.
- Backend build completes with `npm run build`.
- Browser requests use `VITE_API_URL` in production.
- CORS allows the configured `FRONTEND_URL` and does not use `*`.
- Logs are written under `backend/logs`.
- Upload directory is created under `backend/uploads`.

