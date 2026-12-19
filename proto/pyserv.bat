@echo off
chcp 65001 >nul
echo Запуск сервера на http://localhost:8000
echo Ctrl+C для остановки
python -m http.server 8000
pause