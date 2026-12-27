@echo off
setlocal EnableExtensions DisableDelayedExpansion
cd /d "%~dp0" || exit /b 1
if not exist "package.json" goto misplaced
if not exist "main.cjs" goto misplaced

call :findtools
if not errorlevel 1 goto dependencies
set "WINGET=%LOCALAPPDATA%\Microsoft\WindowsApps\winget.exe"
if not exist "%WINGET%" goto manual
echo Node.js 20 or newer and npm are required.
echo Windows may ask you to approve the Node.js LTS installer.
"%WINGET%" install --id OpenJS.NodeJS.LTS --exact --source winget
if errorlevel 1 goto manual
call :findtools
if errorlevel 1 goto manual

:dependencies
echo Node.js and npm ready.
call :checkdeps
if not errorlevel 1 goto ready

echo Installing project dependencies...
if exist "package-lock.json" (
    call npm.cmd ci --no-audit --no-fund
) else (
    call npm.cmd install --no-audit --no-fund
)
if errorlevel 1 goto fail
call :checkdeps
if errorlevel 1 goto fail

:ready
echo Dependencies ready.
if /i "%~1"=="--deps-only" exit /b 0
node.exe main.cjs %*
if errorlevel 1 goto fail
exit /b 0

:checkdeps
node.exe -e "const fs=require('node:fs');for(const [name,version] of Object.entries(require('./package.json').dependencies||{})){try{const p=JSON.parse(fs.readFileSync('node_modules/'+name+'/package.json','utf8'));if(/^\d+\.\d+\.\d+$/.test(version)&&p.version!==version)throw Error();require.resolve(name)}catch{console.error('Missing or outdated: '+name);process.exitCode=1}}"
exit /b %errorlevel%

:findtools
if exist "%ProgramFiles%\nodejs\node.exe" if exist "%ProgramFiles%\nodejs\npm.cmd" set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node.exe >nul 2>&1 || exit /b 1
where npm.cmd >nul 2>&1 || exit /b 1
node.exe -e "process.exit(Number(process.versions.node.split('.')[0]) >= 20 ? 0 : 1)" || exit /b 1
call npm.cmd --version >nul 2>&1
exit /b %errorlevel%

:manual
echo Could not set up Node.js and npm automatically.
echo Install or repair Node.js LTS with npm at https://nodejs.org/en/download
echo Then close this window and reopen Start.cmd.
goto fail

:misplaced
echo Place Start.cmd beside main.cjs and package.json.

:fail
echo Runner stopped. See the messages above.
if /i not "%~1"=="--deps-only" pause
exit /b 1

