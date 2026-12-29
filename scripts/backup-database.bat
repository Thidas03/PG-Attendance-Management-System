@echo off
title Pathumi Garment - Local Backup Helper
setlocal
set "ROOT_DIR=%~dp0.."
set "BACKUP_DIR=%ROOT_DIR%\backups"

echo ============================================================
echo   Pathumi Garment - Local Database Backup
echo ============================================================
echo.
echo Opening local backups folder: %BACKUP_DIR%
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"
explorer "%BACKUP_DIR%"
echo.
echo To create a new backup from the application:
echo   1. Sign in as Administrator
echo   2. Go to "Backup & Restore" in the left menu
echo   3. Click "Create Manual Backup Now"
echo.
pause
