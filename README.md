# narva cybersecurity workshop

three browser challenges for the TalTech career and technology fair: hashing, an audio/shadow puzzle, and Python. finish all three to unlock the cat shield badge.

## run locally

use Node.js 18 or newer. no `npm install` is needed.

```bash
node server.js
```

open `http://localhost:3000/`. for a phone on the same network, use the computer's LAN IP instead of `localhost`. the default server listens on all interfaces; set `HOST` and `PORT` if needed. restart the server after changing `server.js`.

Pyodide is included in `vendor/pyodide`, so Python loads from the workshop server and runs in a browser worker. the first load transfers roughly 13 MB. the MD5/SHA-256 sites need internet; Plyr uses a CDN and falls back to native audio controls if unavailable. use HTTPS for the public site so browser APIs work reliably.

run the local checks with:

```bash
node --test tests/smoke.cjs
```

## how it works

- **hashing:** look up an MD5 hash, reverse the word, and submit its SHA-256 digest.
- **audio:** slow down the recording, tune both frequency limits, and rotate the shadow. combine the spoken and visible words as `flag{"..."}`.
- **python:** write `get_sus_addresses(logs)` to return IP addresses with at least three failed logins. run the fixed and generated checks; passing completes the task.
- **badge:** select “Reveal my badge” once all three tasks are complete. the SVG can be downloaded and added to a website.

the hashing and audio challenges are randomly selected per browser and saved with progress in local storage, so a refresh keeps the same challenges. clearing site data resets them. this is a client-side learning exercise, not a secure competition platform: answers can be found in the source.

## deploy with nginx (recommended)

nginx can serve the site directly. no Node.js process or extra systemd service is needed on the server. the included config mounts it at `https://kafeshka.cc/narva/` without replacing the existing site.

from this project folder on Windows, upload the prepared archive:

```powershell
scp .\dist\narva-workshop.tar.gz dima@kafeshka.cc:/tmp/
```

on the server:

```bash
sudo mkdir -p /var/www/narva-workshop
sudo tar -xzf /tmp/narva-workshop.tar.gz -C /var/www/narva-workshop
sudo chmod -R a+rX /var/www/narva-workshop
sudo mkdir -p /etc/nginx/snippets
sudo cp /var/www/narva-workshop/deploy/nginx-static.conf /etc/nginx/snippets/narva-workshop.conf
```

inside the **existing HTTPS `server { ... }` block** for `kafeshka.cc`, add:

```nginx
include /etc/nginx/snippets/narva-workshop.conf;
```

check for an existing `/narva/` location first; don't define the same location twice. then:

```bash
sudo nginx -t && sudo systemctl reload nginx
curl -I https://kafeshka.cc/narva/
curl -I https://kafeshka.cc/narva/vendor/pyodide/pyodide.asm.wasm
```

the WASM response should be `200` with `Content-Type: application/wasm`. open the site on a phone and run the Python checks too. this configuration assumes HTTPS is already working on the existing site; it doesn't create a certificate.

to create the archive again from PowerShell:

```powershell
New-Item -ItemType Directory -Force dist | Out-Null
tar -czf dist/narva-workshop.tar.gz README.md index.html server.js src assets audio vendor deploy tests
```

## optional: Node.js service

only use this if you want a separate Node.js service. it uses more resources than static nginx. install Node.js 18+ as `/usr/bin/node`, or edit `ExecStart` in the unit. the supplied unit runs as `dima` and listens only on `127.0.0.1:3080`.

```bash
sudo cp /var/www/narva-workshop/deploy/narva-workshop.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now narva-workshop.service
sudo systemctl status narva-workshop.service
```

use `deploy/nginx-proxy.conf` in the existing HTTPS server block **instead of** the static config, then run `sudo nginx -t && sudo systemctl reload nginx`. to troubleshoot: `journalctl -u narva-workshop.service -e`.

## project files

- `index.html`, `src/`: interface, challenge selection, workers, and styles
- `audio/`: recordings used by the shadow puzzle
- `vendor/pyodide/`: local Python WASM runtime
- `server.js`, `deploy/`: optional local server and deployment configs
- `assets/`: icon, badge, logos, and original image/audio source files
- `tests/`: repeatable workshop checks

## facilitator notes

<details>
<summary>answers and hints</summary>

the possible hashing words are `password`, `dragon`, `monkey`, `sunshine`, `football`, `computer`, `welcome`, `rainbow`, `butterfly`, and `elephant`. reverse the selected word and calculate its SHA-256 digest.

audio pairs (spoken word + shadow word): `touch grass`, `skill issue`, `byte soup`, `pixel cat`, `wifi frog`, `cyber duck`, `sleepy cat`, `banana cat`, `space cat`, `beep boop`. concatenate the pair in `flag{"..."}`. for the shadow, use horizontal rotation 37, vertical rotation -18, and frequencies around 450–1950 Hz.

for Python, split each line, count failures by address, and return addresses with three or more failures.

</details>

the Pyodide distribution is provided under the MPL-2.0 license; see `vendor/pyodide/LICENSE`.
