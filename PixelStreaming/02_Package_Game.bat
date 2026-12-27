@echo off
setlocal EnableExtensions
title Package Warrior-Kings for Pixel Streaming
rem Packages Lyra.uproject for Windows with Unreal Engine 5.3.
rem Optional argument: the UE 5.3 install folder, for example:
rem   02_Package_Game.bat "D:\Epic Games\UE_5.3"
rem You can also set the UE_ROOT environment variable instead.

for %%I in ("%~dp0..") do set "PROJECT_ROOT=%%~fI"
set "PROJECT=%PROJECT_ROOT%\Lyra.uproject"
set "ARCHIVE=%PROJECT_ROOT%\Package\PixelStreaming"
set "TARGET=LyraGame"
set "CONFIG=Development"

if not exist "%PROJECT%" (
    echo.
    echo ERROR: Could not find Lyra.uproject in:
    echo   %PROJECT_ROOT%
    echo These scripts must stay in the PixelStreaming folder of this repository.
    goto :fail
)

set "UE_DIR="
if not "%~1"=="" set "UE_DIR=%~1"
if not defined UE_DIR if defined UE_ROOT set "UE_DIR=%UE_ROOT%"
if defined UE_DIR set "UE_DIR=%UE_DIR:"=%"

if not defined UE_DIR call :read_registry "HKLM\SOFTWARE\EpicGames\Unreal Engine\5.3"
if not defined UE_DIR call :read_registry "HKLM\SOFTWARE\WOW6432Node\EpicGames\Unreal Engine\5.3"
if not defined UE_DIR if exist "%ProgramFiles%\Epic Games\UE_5.3\Engine\Build\BatchFiles\RunUAT.bat" set "UE_DIR=%ProgramFiles%\Epic Games\UE_5.3"

if defined UE_DIR if "%UE_DIR:~-1%"=="\" set "UE_DIR=%UE_DIR:~0,-1%"

if not defined UE_DIR (
    echo.
    echo ERROR: Could not find Unreal Engine 5.3.
    echo Install UE 5.3 with the Epic Games Launcher, or pass the install folder:
    echo   02_Package_Game.bat "D:\Epic Games\UE_5.3"
    goto :fail
)

set "RUNUAT=%UE_DIR%\Engine\Build\BatchFiles\RunUAT.bat"
if not exist "%RUNUAT%" (
    echo.
    echo ERROR: RunUAT.bat was not found in:
    echo   %RUNUAT%
    echo Check that this folder is the Unreal Engine 5.3 install folder.
    goto :fail
)

set "MAJOR="
set "MINOR="
if not exist "%UE_DIR%\Engine\Build\Build.version" goto :version_missing
for /f "tokens=2 delims=:," %%A in ('findstr /c:"MajorVersion" "%UE_DIR%\Engine\Build\Build.version"') do set "MAJOR=%%A"
for /f "tokens=2 delims=:," %%A in ('findstr /c:"MinorVersion" "%UE_DIR%\Engine\Build\Build.version"') do set "MINOR=%%A"
if defined MAJOR set "MAJOR=%MAJOR: =%"
if defined MINOR set "MINOR=%MINOR: =%"
if "%MAJOR%.%MINOR%"=="5.3" goto :version_done
echo.
echo WARNING: This engine reports version %MAJOR%.%MINOR%, not 5.3:
echo   %UE_DIR%
echo Warrior-Kings is an Unreal Engine 5.3 project. Packaging with another version can fail.
echo.
goto :version_done

:version_missing
echo.
echo WARNING: Could not read the engine version file. Make sure this is Unreal Engine 5.3:
echo   %UE_DIR%
echo.

:version_done
set "INSTALLED_FLAG="
if exist "%UE_DIR%\Engine\Build\InstalledBuild.txt" set "INSTALLED_FLAG=-installed"

echo Project:  %PROJECT%
echo Engine:   %UE_DIR%
echo Target:   %TARGET% %CONFIG%
echo Output:   %ARCHIVE%
echo.
echo Packaging can take a long time the first time, often 30 minutes or more.
echo Close the Unreal Editor before you continue.
echo.

set "EDITOR_CMD=%UE_DIR%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe"
set "IMPORT_SCRIPT=%PROJECT_ROOT%\Tools\WarriorKings\import_models.py"
if exist "%EDITOR_CMD%" if exist "%IMPORT_SCRIPT%" (
    echo Trying to import the Warrior-Kings models into Unreal.
    echo If this step fails, packaging continues and the game loads the staged model files instead.
    "%EDITOR_CMD%" "%PROJECT%" -unattended -nop4 -nosplash -ExecutePythonScript="%IMPORT_SCRIPT%"
    if errorlevel 1 (
        echo Model import did not finish. The packaged game will use the staged OBJ models, or the blockout if those files are missing.
    )
) else (
    echo Unreal Editor command or import script was not found. The game will use the staged OBJ models.
)

call "%RUNUAT%" BuildCookRun -project="%PROJECT%" -noP4 -platform=Win64 -clientconfig=%CONFIG% -target=%TARGET% -build -cook -stage -pak -archive -archivedirectory="%ARCHIVE%" -utf8output %INSTALLED_FLAG%
if errorlevel 1 (
    echo.
    echo ERROR: Packaging failed. Scroll up to the first error.
    echo Common causes are listed in PIXEL_STREAMING.md under Troubleshooting.
    goto :fail
)

call :find_game_exe
if not defined GAME_EXE (
    echo.
    echo ERROR: Packaging finished, but the LyraGame executable was not found under:
    echo   %ARCHIVE%
    echo Looked for Windows\LyraGame.exe and LyraGame-Win64-Development.exe.
    goto :fail
)

echo.
echo Packaging succeeded.
echo Game: %GAME_EXE%
echo Next: run PixelStreaming\03_Start_PixelStreaming.bat
pause
exit /b 0

:read_registry
for /f "tokens=2,*" %%A in ('reg query "%~1" /v InstalledDirectory 2^>nul') do (
    if exist "%%B\Engine\Build\BatchFiles\RunUAT.bat" set "UE_DIR=%%B"
)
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

:fail
pause
exit /b 1
