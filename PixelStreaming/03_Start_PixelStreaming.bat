@echo off
setlocal EnableExtensions
title Start Warrior-Kings Pixel Streaming
rem Starts Epic's UE 5.3 signalling/web server, then launches the packaged game
rem connected to it with the UE 5.3 flags:
rem   -AudioMixer -PixelStreamingIP=127.0.0.1 -PixelStreamingPort=8888
rem
rem Browser on this PC:        http://127.0.0.1/?HoveringMouse=true
rem Browser on the same Wi-Fi: http://<this PC's IPv4 address>/?HoveringMouse=true
rem
rem Optional: 03_Start_PixelStreaming.bat offscreen
rem   runs the game without a window, so minimizing it cannot stop the stream.

for %%I in ("%~dp0..") do set "PROJECT_ROOT=%%~fI"
set "PS_DIR=%~dp0"
set "INFRA_DIR=%PS_DIR%Infrastructure"
set "ARCHIVE=%PROJECT_ROOT%\Package\PixelStreaming"
set "SERVER_CMD=%INFRA_DIR%\SignallingWebServer\platform_scripts\cmd"
set "HTTP_PORT=80"
set "STREAMER_PORT=8888"

if not exist "%PROJECT_ROOT%\Lyra.uproject" (
    echo.
    echo ERROR: Could not find Lyra.uproject in:
    echo   %PROJECT_ROOT%
    echo These scripts must stay in the PixelStreaming folder of this repository.
    goto :fail
)

if not exist "%INFRA_DIR%\SignallingWebServer\Public\player.html" (
    echo Pixel Streaming Infrastructure is not ready yet. Downloading it now.
    call "%PS_DIR%01_Get_PixelStreaming_Infrastructure.bat" --no-pause
    if errorlevel 1 goto :fail
)

if not exist "%SERVER_CMD%\run_local.bat" (
    echo.
    echo ERROR: Could not find run_local.bat in:
    echo   %SERVER_CMD%
    goto :fail
)

if not exist "%SERVER_CMD%\node\node.exe" (
    echo Pixel Streaming Node.js is missing. Running setup again.
    call "%PS_DIR%01_Get_PixelStreaming_Infrastructure.bat" --no-pause
    if errorlevel 1 goto :fail
)

call :find_game_exe
if not defined GAME_EXE (
    echo.
    echo ERROR: The packaged game was not found under:
    echo   %ARCHIVE%
    echo Run PixelStreaming\02_Package_Game.bat first.
    goto :fail
)

call :port_listening %HTTP_PORT%
if not errorlevel 1 (
    echo.
    echo ERROR: Port %HTTP_PORT% is already in use.
    echo Close the program using it, or close an earlier Pixel Streaming server window.
    echo To see which program is using the port, run:
    echo   netstat -ano ^| findstr :%HTTP_PORT%
    goto :fail
)

call :port_listening %STREAMER_PORT%
if not errorlevel 1 (
    echo.
    echo ERROR: Port %STREAMER_PORT% is already in use.
    echo Close an earlier Pixel Streaming server window, then try again.
    goto :fail
)

net session >nul 2>&1
if errorlevel 1 (
    echo Note: Port 80 sometimes needs Administrator rights on Windows.
    echo If the server window says it cannot listen on port 80, close this script,
    echo right-click 03_Start_PixelStreaming.bat, and choose Run as administrator.
    echo.
)

echo Starting the signalling and web server in a new window...
start "Pixel Streaming Server" /D "%SERVER_CMD%" cmd /k run_local.bat

echo Waiting for the web server on port %HTTP_PORT% and the streamer port %STREAMER_PORT%.
echo The first start can take a few minutes while dependencies finish installing.
set /a TRIES=0

:wait_server
call :port_listening %HTTP_PORT%
if errorlevel 1 goto :wait_more
call :port_listening %STREAMER_PORT%
if not errorlevel 1 goto :server_ready

:wait_more
set /a TRIES+=1
if %TRIES% GEQ 150 (
    echo.
    echo ERROR: The signalling server did not start within about 5 minutes.
    echo Look at the "Pixel Streaming Server" window for the error.
    echo If Windows says it cannot listen on port 80, run this script as Administrator.
    echo If Windows Firewall asks about Node.js, allow it on private networks.
    goto :fail
)
timeout /t 2 /nobreak >nul
goto :wait_server

:server_ready
echo Signalling server is listening on ports %HTTP_PORT% and %STREAMER_PORT%.

for %%I in ("%GAME_EXE%") do set "GAME_DIR=%%~dpI"
set "EXTRA_ARGS=-windowed -ForceRes -ResX=1280 -ResY=720"
if /i "%~1"=="offscreen" set "EXTRA_ARGS=-RenderOffScreen -ForceRes -ResX=1280 -ResY=720"

echo Starting the game:
echo   %GAME_EXE%
start "Warrior-Kings" /D "%GAME_DIR%" "%GAME_EXE%" -AudioMixer -PixelStreamingIP=127.0.0.1 -PixelStreamingPort=%STREAMER_PORT% %EXTRA_ARGS% -log

echo.
echo ------------------------------------------------------------
echo On this PC, open:  http://127.0.0.1/?HoveringMouse=true
echo Click the page to connect, then click the Play button.
echo HoveringMouse=true keeps the mouse free so you can click Lyra menus.
echo.
echo From another device on the same Wi-Fi, open one of these:
call :print_lan_urls
echo.
echo If Windows Firewall asks about Node.js or LyraGame, allow private networks.
echo Keep both the server window and the game running while you play.
echo Close those windows when you are done.
echo.
echo Do not forward these ports to the public internet. See PIXEL_STREAMING.md.
echo ------------------------------------------------------------
echo.
pause
exit /b 0

:find_game_exe
set "GAME_EXE="
if exist "%ARCHIVE%\Windows\LyraGame.exe" set "GAME_EXE=%ARCHIVE%\Windows\LyraGame.exe"
if not defined GAME_EXE if exist "%ARCHIVE%\Windows\Lyra\Binaries\Win64\LyraGame.exe" set "GAME_EXE=%ARCHIVE%\Windows\Lyra\Binaries\Win64\LyraGame.exe"
if not defined GAME_EXE if exist "%ARCHIVE%\Windows\Lyra\Binaries\Win64\LyraGame-Win64-Development.exe" set "GAME_EXE=%ARCHIVE%\Windows\Lyra\Binaries\Win64\LyraGame-Win64-Development.exe"
if not defined GAME_EXE if exist "%ARCHIVE%" (
    for /r "%ARCHIVE%" %%F in (LyraGame.exe LyraGame-Win64-Development.exe) do if not defined GAME_EXE if exist "%%F" set "GAME_EXE=%%F"
)
exit /b 0

:port_listening
rem Match IPv4 and IPv6 listeners. ":%~1 " avoids treating :80 as a match for :8080.
netstat -ano | findstr /c:":%~1 " | findstr /i /c:"LISTENING" >nul
exit /b %ERRORLEVEL%

:print_lan_urls
set "FOUND_IP="
for /f "tokens=2 delims=:" %%A in ('ipconfig ^| findstr /c:"IPv4"') do (
    for /f "tokens=* delims= " %%B in ("%%A") do (
        set "LAN_IP=%%B"
        call :print_one_ip
    )
)
if not defined FOUND_IP echo   Could not read an IPv4 address. Run ipconfig and use the IPv4 Address.
exit /b 0

:print_one_ip
if "%LAN_IP:~0,4%"=="127." exit /b 0
if "%LAN_IP:~0,8%"=="169.254." exit /b 0
set "FOUND_IP=1"
echo   http://%LAN_IP%/?HoveringMouse=true
exit /b 0

:fail
pause
exit /b 1
