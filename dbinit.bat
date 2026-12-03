@echo off
if not exist ".env" (
    echo [ERROR] .env file not found. Copy .env.example to .env first.
    exit /b 1
)

for /f "usebackq eol=# tokens=1* delims==" %%A in (".env") do (
    if not "%%A"=="" set "%%A=%%B"
)

if "%DB_HOST%"=="" set "DB_HOST=127.0.0.1"
if "%DB_PORT%"=="" set "DB_PORT=3306"
if "%DB_USER%"=="" set "DB_USER=root"

if "%DB_PASSWORD%"=="" (
    mysql -h "%DB_HOST%" -P "%DB_PORT%" -u "%DB_USER%" < "mysql\schema.sql"
) else (
    mysql -h "%DB_HOST%" -P "%DB_PORT%" -u "%DB_USER%" -p"%DB_PASSWORD%" < "mysql\schema.sql"
)