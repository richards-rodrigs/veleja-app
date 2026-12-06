#!/usr/bin/env bash
set -e

echo "Iniciando PostgreSQL..."
sudo service postgresql start || true

echo "Iniciando Backend FastAPI (porta 8000)..."
cd /home/richard/veleja-app/veleja/backend
source venv/bin/activate
fuser -k 8000/tcp 2>/dev/null || true
uvicorn main:app --reload --host 0.0.0.0 --port 8000 &
BACK_PID=$!

echo "Iniciando Frontend Vite (porta 5173)..."
cd /home/richard/veleja-app/veleja/frontend
fuser -k 5173/tcp 2>/dev/null || true
npm run dev -- --host 0.0.0.0 --port 5173 &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null" EXIT
wait
