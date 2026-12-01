# Test Lab Tracker – self-hosted

A small web app for the lab: engineers sign in and log their day (plan and actual hours, TC / clause counts, blockers). The admin manages setup and accounts, and everyone sees the live dashboard.

- **No internet needed.** It runs on a single VM and needs only **Node.js 12 or newer** (18+ recommended), with no `npm install`.
- **Everything is in one file.** All data lives in `data/db.json`, with a daily backup in `data/backups/`.

## Who can do what

| | Engineer | Admin |
|---|---|---|
| Log own day (check-in) | ✓ | ✓ |
| Change **another** engineer's entries | ✗ (refused by the server) | ✓ ("Logging for" picker) |
| See the dashboard | ✓ | ✓ |
| Change setup (engineers, projects, activities) | ✗ | ✓ |
| Create accounts, reset passwords, disable users | ✗ | ✓ |

Every rule is enforced by the server, not just hidden in the page.

- **Passwords:** stored as salted **scrypt** hashes, never as plain text.
- **Sessions:** HttpOnly, SameSite=Strict cookies.
- **Failed sign-ins:** 5 wrong passwords lock that username for 5 minutes.
- **New accounts:** start with a temporary password that must be changed at first sign-in.

## 1. Install on the VM

1. **Install Node.js 18+.** On Windows, use the LTS installer from nodejs.org. On Ubuntu or Debian, run `sudo apt install nodejs` or use the NodeSource packages. Then check the version with `node --version`.
2. **Copy this folder to the VM.** For example, `C:\lab-tracker` or `/opt/lab-tracker`.
3. **Start it once by hand:**
   ```
   cd lab-tracker
   node server.js
   ```
   On the first run it creates the **admin** account and prints a temporary password. The password is also saved in `data/INITIAL_ADMIN_PASSWORD.txt`.
4. **Sign in.** Open `http://<vm-name-or-ip>:8080` in a browser, sign in as `admin`, and choose a new password. Then delete `INITIAL_ADMIN_PASSWORD.txt`.

The Setup already contains your engineers, project categories, projects (including SEM and SA) and the activity lists from the latest Excel.

## 2. Create the engineers' logins

You can do this in either of two ways:

- **In the app:** Setup → **User accounts** → *Create account*. Pick the engineer, and the temporary password is shown once.
- **All at once:** stop the server, then run:
  ```
  node server.js --create-engineer-accounts
  ```
  This creates a login for every engineer in Setup who doesn't have one yet, and writes their usernames and temporary passwords to `data/initial-passwords.csv`. Hand those out, then **delete that file**.

To make someone else an admin (for example your lead), change their **Role** to *Admin* in User accounts.

## 3. (Optional) Import the Excel entries

`seed/excel-entries.json` holds the 253 entries from *Project_Tracker_v6_1.xlsx* (29 Oct – 17 Nov). To bring them in once, stop the server and run:

```
node server.js --import seed/excel-entries.json
```

Days that already exist in the app are skipped, unless you add `--overwrite`. Once the team logs in the app, stop updating the Excel; otherwise the same day ends up in both places.

## 4. Keep it running

**Linux (systemd):** copy `deploy/lab-tracker.service` to `/etc/systemd/system/`, edit the paths and user, then run:
```
sudo systemctl daemon-reload && sudo systemctl enable --now lab-tracker
```

**Windows:** run it as a service, using either of these:
- **NSSM** (nssm.cc): `nssm install LabTracker "C:\Program Files\nodejs\node.exe" "C:\lab-tracker\server.js"`, then set *Startup directory* to `C:\lab-tracker` and start the service.
- **Task Scheduler:** create a task that runs `deploy\start-windows.bat` *At startup*, whether the user is logged on or not.

Then open the port in the firewall:
- **Linux:** `sudo ufw allow 8080/tcp`
- **Windows:** `netsh advfirewall firewall add rule name="Lab Tracker" dir=in action=allow protocol=TCP localport=8080`

## 5. Use HTTPS (recommended)

Without HTTPS, passwords travel across the network as plain text. Use one of these:

- **Built in:** set `TLS_CERT` and `TLS_KEY` to PEM certificate and key files, plus `PORT=443` if you like. The server then speaks HTTPS and marks the session cookie *Secure*. Your IT team can issue an internal certificate for the VM's name.
- **Reverse proxy:** put the app behind IIS, nginx or Caddy that terminates HTTPS, and keep the app on `127.0.0.1:8080` with `HOST=127.0.0.1`.

## Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8080 | Port to listen on |
| `HOST` | 0.0.0.0 | Use `127.0.0.1` behind a reverse proxy |
| `DATA_DIR` | `./data` | Where `db.json` and backups live |
| `TLS_CERT` / `TLS_KEY` | – | PEM files to serve HTTPS |
| `SESSION_HOURS` | 12 | Sign-in lasts this long after the last activity |

## Backups and recovery

- **Automatic backups:** every day the first save copies the database to `data/backups/db-YYYY-MM-DD.json`. The last 60 days are kept.
- **Off the VM:** also copy the `data` folder to another place, such as a network share, on a schedule.
- **To restore:** stop the server, copy a backup over `data/db.json`, and start it again.
- **Forgotten admin password:** stop the server, run `node server.js --reset-admin`, and sign in with the printed temporary password.

## Tests

With the server freshly started on a test data folder, run:

```
node test/api-test.js http://localhost:8080 <admin temporary password>
```

This checks sign-in, password rules, that engineers can't change other engineers' entries or the setup, account disabling and the brute-force lockout. Run it only against a test copy: it creates accounts named `siva` and `hari`.

## Files

```
server.js                    the server (API, sign-in, storage) – no dependencies
public/index.html            the app (check-in, dashboard, setup)
seed/config.json             initial setup, used only when data/db.json doesn't exist yet
seed/excel-entries.json      optional one-time import of the Excel entries
deploy/lab-tracker.service   systemd unit (Linux)
deploy/start-windows.bat     start script (Windows)
test/api-test.js             permission tests
data/                        created on first run – back this up
```
