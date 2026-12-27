@echo off
setlocal EnableExtensions
title Get Pixel Streaming Infrastructure (UE 5.3)
rem Downloads Epic's Pixel Streaming Infrastructure, branch UE5.3, into
rem PixelStreaming\Infrastructure. That folder is listed in PixelStreaming\.gitignore.

set "PS_DIR=%~dp0"
set "INFRA_DIR=%PS_DIR%Infrastructure"
set "REPO_URL=https://github.com/EpicGamesExt/PixelStreamingInfrastructure.git"
set "BRANCH=UE5.3"
set "NODE_EXE=%INFRA_DIR%\SignallingWebServer\platform_scripts\cmd\node\node.exe"
set "PLAYER_HTML=%INFRA_DIR%\SignallingWebServer\Public\player.html"

where git >nul 2>&1
if errorlevel 1 (
    echo.
    echo ERROR: Git was not found.
    echo Install Git for Windows from https://git-scm.com/download/win
    echo Then close this window, open a new one, and run this script again.
    goto :fail
)

where curl >nul 2>&1
if errorlevel 1 (
    echo.
    echo ERROR: curl was not found.
    echo Pixel Streaming setup uses curl to download Node.js. Use Windows 10 or Windows 11.
    goto :fail
)

if exist "%INFRA_DIR%\SignallingWebServer\cirrus.js" (
    echo Pixel Streaming Infrastructure is already in:
    echo   %INFRA_DIR%
    goto :setup
)

if exist "%INFRA_DIR%\.git" (
    echo The existing download looks incomplete. Trying to repair it...
    git -C "%INFRA_DIR%" fetch --depth 1 origin %BRANCH%
    if not errorlevel 1 git -C "%INFRA_DIR%" checkout -B %BRANCH% FETCH_HEAD
    if exist "%INFRA_DIR%\SignallingWebServer\cirrus.js" goto :setup
    echo Repair failed. Removing the incomplete folder and downloading again.
    rmdir /s /q "%INFRA_DIR%"
)

if exist "%INFRA_DIR%" (
    echo.
    echo ERROR: This folder exists but does not look like the Pixel Streaming Infrastructure:
    echo   %INFRA_DIR%
    echo Rename or delete that folder, then run this script again.
    goto :fail
)

echo Downloading Pixel Streaming Infrastructure, branch %BRANCH% ...
echo From %REPO_URL%
git clone --branch %BRANCH% --single-branch "%REPO_URL%" "%INFRA_DIR%"
if errorlevel 1 (
    echo.
    echo ERROR: git clone failed. Check your internet connection and try again.
    if exist "%INFRA_DIR%" rmdir /s /q "%INFRA_DIR%"
    goto :fail
)

:setup
set "CMD_DIR=%INFRA_DIR%\SignallingWebServer\platform_scripts\cmd"
if not exist "%CMD_DIR%\setup.bat" (
    echo.
    echo ERROR: Could not find setup.bat in:
    echo   %CMD_DIR%
    goto :fail
)

echo.
echo Installing the signalling server dependencies and building the web page.
echo The first run downloads Node.js 18 and can take several minutes.
echo.

rem Epic's setup.bat uses npm link, which writes into the bundled Node folder.
rem Keep npm from trying to use a machine-wide global directory.
set "NPM_CONFIG_PREFIX=%CMD_DIR%\node"
set "NPM_CONFIG_CACHE=%CMD_DIR%\npm-cache"

pushd "%CMD_DIR%"
call setup.bat
set "SETUP_RESULT=%ERRORLEVEL%"
popd

if not exist "%NODE_EXE%" (
    echo.
    echo ERROR: Node.js was not installed next to the signalling server.
    echo Expected file:
    echo   %NODE_EXE%
    echo Scroll up for download errors. The first setup needs internet access.
    goto :fail
)

if not exist "%PLAYER_HTML%" (
    echo.
    echo ERROR: The Pixel Streaming web page was not built.
    echo Expected file:
    echo   %PLAYER_HTML%
    echo Scroll up for npm or download errors. A failed download is often a network problem.
    goto :fail
)

echo.
echo Pixel Streaming Infrastructure is ready.
echo Branch: %BRANCH%
echo Folder: %INFRA_DIR%
if not "%SETUP_RESULT%"=="0" (
    echo Note: setup.bat returned code %SETUP_RESULT%, but Node.js and the web page exist, so continuing.
)
if /i not "%~1"=="--no-pause" pause
exit /b 0

:fail
if /i not "%~1"=="--no-pause" pause
exit /b 1
