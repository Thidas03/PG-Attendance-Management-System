@echo off
title Stop Pathumi Attendance System
echo ============================================================
echo   Stopping Pathumi Garment Attendance System
echo ============================================================
echo.

:: Find and stop only the Node.js process listening on port 5000
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5000 " ^| findstr "LISTENING"') do (
    echo [..] Stopping server process PID %%a...
    taskkill /PID %%a /F >nul 2>&1
)

echo [OK] Pathumi Attendance Server stopped safely.
echo [INFO] MongoDB data remains safely persisted on disk.
timeout /t 3 /nobreak >nul
exit /b 0
