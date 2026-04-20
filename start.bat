@echo off
chcp 65001 >nul
title Анализ сужения рельсовой колеи

echo ========================================
echo    ЗАПУСК ПРИЛОЖЕНИЯ
echo ========================================
echo.

echo Проверка наличия Node.js...
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ОШИБКА] Node.js не установлен!
    echo Скачайте Node.js с https://nodejs.org/
    pause
    exit /b
)

echo Node.js найден: 
node --version
echo.

echo Проверка зависимостей...
if not exist "node_modules" (
    echo Зависимости не установлены. Выполняется установка...
    echo Это может занять несколько минут...
    call npm install
    echo.
)

echo Запуск сервера...
echo.
echo Сервер запускается на http://localhost:3000
echo Браузер откроется автоматически...
echo.
echo Для остановки сервера закройте это окно
echo ========================================
echo.

start http://localhost:3000
npm start

pause