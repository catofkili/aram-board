@echo off
if not exist "%~dp0pull.ps1" (echo 请先把压缩包整个解压出来，再双击这个文件。 & pause & exit /b)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0pull.ps1" || pause
