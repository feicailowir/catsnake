@echo off
chcp 65001 >nul
title CatSnake - 长条猫贪吃蛇
cd /d "%~dp0"

set "PY_CMD="
where python >nul 2>nul && set "PY_CMD=python"
if not defined PY_CMD (
    where py >nul 2>nul && set "PY_CMD=py"
)

if not defined PY_CMD (
    echo [错误] 未检测到 Python，请先安装 Python 3 或手动使用其他静态服务器打开本目录。
    pause
    exit /b 1
)

echo 正在启动本地服务: http://localhost:8765
echo 玩完后直接关闭此窗口即可停止服务。
echo.

start "" /b cmd /c "timeout /t 1 /nobreak >nul & start "" http://localhost:8765"
%PY_CMD% -m http.server 8765

if errorlevel 1 (
    echo.
    echo [提示] 本地服务已退出，如果 8765 端口被占用可编辑 play.bat 更换端口号。
    pause
)
