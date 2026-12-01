@echo off
REM Starts the Test Lab Tracker. Use with Task Scheduler ("At startup") or NSSM.
cd /d "%~dp0.."
set PORT=8080
REM set TLS_CERT=C:\lab-tracker\certs\server.crt
REM set TLS_KEY=C:\lab-tracker\certs\server.key
node server.js >> data\server.log 2>&1
