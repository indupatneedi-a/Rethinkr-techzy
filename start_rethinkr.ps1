# Starts both RETHINKR backend (FastAPI on port 8000) and frontend (Vite on port 5173)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting RETHINKR FastAPI backend on http://localhost:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"

Start-Sleep -Seconds 2

Write-Host "Starting RETHINKR React frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host "`nBoth servers launched! Open http://localhost:5173 in your browser." -ForegroundColor Yellow
