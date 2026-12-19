@echo off
chcp 65001 >nul
echo ====================================
echo Git Auto-Commit для wekingsrepo
echo ====================================
echo.

:: Настраиваем Git (если ещё не настроен)
git config user.name "iKreved"
git config user.email "krevedkozavr@gmail.ru"

:: Проверяем, есть ли изменения
git status --short
if %errorlevel% neq 0 (
    echo Ошибка: не удалось получить статус репозитория
    pause
    exit /b 1
)

:: Спрашиваем сообщение коммита
set /p commit_msg="Введите сообщение коммита: "

if "%commit_msg%"=="" (
    set commit_msg=auto-commit %date% %time%
)

:: Добавляем все изменения
echo.
echo Добавляем изменения...
git add .

:: Делаем коммит
echo.
echo Создаём коммит: %commit_msg%
git commit -m "%commit_msg%"

if %errorlevel% neq 0 (
    echo.
    echo Нет изменений для коммита или ошибка коммита
    pause
    exit /b 0
)

:: Пушим
echo.
echo Пушим в репозиторий...
git push origin main

if %errorlevel% equ 0 (
    echo.
    echo ====================================
    echo Успешно закоммичено и запушено!
    echo ====================================
) else (
    echo.
    echo Ошибка при пуше. Проверьте подключение к интернету.
)

pause