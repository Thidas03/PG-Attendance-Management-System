@echo off
title Pathumi Garment - Attendance Management System
setlocal enabledelayedexpansion

set "ROOT_DIR=%~dp0.."
set "BACKEND_DIR=%ROOT_DIR%\backend"
set "MONGO_DATA=%ROOT_DIR%\data\db"
set "MONGOD_EXE=C:\Program Files\MongoDB\Server\8.0\bin\mongod.exe"

echo ============================================================
echo   Pathumi Garment - Employee Attendance Management System
echo ============================================================
echo.

:: 1. Check if MongoDB is already running on port 27017
netstat -ano | findstr ":27017 " | findstr "LISTENING" >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] MongoDB is already running on port 27017.
) else (
    echo [..] Starting MongoDB...
    net start MongoDB >nul 2>&1
    if %errorlevel% neq 0 (
        if exist "%MONGOD_EXE%" (
            if not exist "%MONGO_DATA%" mkdir "%MONGO_DATA%"
            start "Pathumi MongoDB" /MIN "%MONGOD_EXE%" --dbpath "%MONGO_DATA%" --bind_ip 127.0.0.1 --port 27017
            timeout /t 3 /nobreak >nul
        ) else (
            echo [ERROR] MongoDB service could not be started and mongod.exe was not found.
            pause
            exit /b 1
        )
    )
    echo [OK] MongoDB started.
)

:: 2. Check if Pathumi Backend is already running on port 5000
netstat -ano | findstr ":5000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel% equ 0 (
    echo [OK] Pathumi Attendance Server is already running on port 5000.
) else (
    echo [..] Starting Pathumi Attendance Server...
    pushd "%BACKEND_DIR%"
    start "Pathumi Attendance Server" /MIN cmd /c "set NODE_ENV=production && node server.js"
    popd
    timeout /t 3 /nobreak >nul
    echo [OK] Server started.
)

:: 3. Open the application in the default web browser
echo [..] Opening Pathumi Attendance System in your browser...
start "" "http://127.0.0.1:5000"

echo.
echo Application is running at http://127.0.0.1:5000
echo You may minimize this window. To stop the system safely, run stop-pathumi.bat.
timeout /t 3 /nobreak >nul
exit /b 0
