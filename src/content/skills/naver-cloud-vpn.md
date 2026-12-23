---
title: NAVER Cloud VPN
summary: "macOS NAVER Cloud SSL VPN을 화면 자동화 없이 점검하고, 사용자가 승인한 경우에만 인증과 연결을 실행하는 Python 스킬입니다."
summary_en: "Inspect, authenticate, and connect NAVER Cloud SSL VPN on macOS without GUI automation, while keeping credentials in a private local file."
tags: [skill, naver-cloud, vpn, macos, openvpn, security, python]
source: https://github.com/cskwork/naver-cloud-vpn-skill
mirror_of: https://raw.githubusercontent.com/cskwork/naver-cloud-vpn-skill/main/SKILL.md
author: cskwork
order: 70
trigger: "NAVER Cloud SSL VPN / 네이버 클라우드 VPN 연결 / VPN 자격증명 확인 / naver-cloud-vpn"
install: "git clone https://github.com/cskwork/naver-cloud-vpn-skill ~/.codex/skills/naver-cloud-vpn"
---

## 한 줄

설치된 NAVER Cloud SSL VPN 프로필을 읽고, GUI 자동화(화면을 대신 누르는 방식) 없이 Python으로 상태 점검·인증 확인·연결을 수행합니다. ID와 비밀번호는 채팅이나 명령 인자에 넣지 않고 권한 `0600`의 로컬 `.env`에만 둡니다.

## 언제 쓰는가

- `--check`: 자격증명을 읽지 않는 연결 준비 상태 점검
- `--auth-check`: 사용자가 명시적으로 요청한 경우에만 TLS(서버 인증서를 검증하는 암호화 통신) 엔드포인트로 자격증명 전송
- `--connect`: 사용자가 바로 전에 승인하고 `sudo` 인증을 준비한 경우에만 OpenVPN(암호화된 VPN 터널 프로그램) 실행

## 주의

`AUTH_OK`는 자격증명 확인만 뜻합니다. `CONNECTED`는 OpenVPN 프로세스가 터널 초기화를 마쳤다는 뜻입니다. 실제 경로와 내부 서비스 접근은 별도로 확인해야 합니다. 프로필 별칭(alias: 설치된 프로필의 표시 이름)은 사용자의 `alias.json`에 있는 정확한 값을 써야 합니다.

````markdown
---
name: naver-cloud-vpn
description: VPN for AIDT dev/audit private network (10.0.x): status, connect, switch, or disconnect the NAVER Cloud SSL VPN dev or audit tunnel from the terminal. Use when ssh/connect.sh, kubectl, or the dev/audit DB times out on 10.0.x, or the user asks "vpn 연결", "심사 DB 터널", "개발계/심사계 VPN". Production excluded.
---

# NAVER Cloud VPN

Use `scripts/vpn.py` for the default dev (`vpn2361`) and audit (`vpn2203`) profiles. Production is excluded. Run commands from the skill directory. For other installed profiles, use the generic `scripts/naver_vpn.py` connector described in README.md.

## Authorization and secrets

- An explicit user request to connect, switch, or disconnect authorizes that network change. Do not ask again for the same authorized action.
- `--status` is read-only. It reads no credentials, performs no authentication, and reports process identity, management state, and mode separately.
- `--setup` only saves ID/password locally. Enter secrets directly in the user's Mac Terminal through `getpass`; never accept or expose them in chat, command arguments, environment variables, or logs.
- Store credentials only in `~/.config/naver-cloud-vpn/{dev,audit}.env`, mode `0600`, in a private directory. OTP is interactive and never stored persistently. A sudo prompt needs the **Mac login password** (or Touch ID when enabled, see README). When `root/install.sh` installed the root launcher, there is no sudo prompt. With Full Disk Access for Terminal, the OTP is filled from the forwarded SMS.

## Commands

```bash
python3 scripts/vpn.py --status
python3 scripts/vpn.py --setup
python3 scripts/vpn.py audit
python3 scripts/vpn.py dev
python3 scripts/vpn.py --disconnect
```

Agent flow: the agent cannot type the Mac password or OTP. Run `vpn --status` (`~/.local/bin/vpn` links to this folder's `vpn`); if `active` is empty, open the user's Terminal with `open -a Terminal <skill>/dev.command` (audit: `audit.command`). Open it once per request: the window closes itself after a verified connection, and a second open brings the window that is still waiting for the OTP to the front and closes itself instead of stacking. An unanswered OTP prompt gives up after 180 seconds so it no longer holds the switch lock; if the user says no SMS arrived, open the command once more for a fresh SMS. When the window prints that this Mac has received no SMS recently, tell the user to turn on iPhone Text Message Forwarding for this Mac. Then report what is already done, say that the OTP is needed in that Terminal, and end the turn. Do not wait in a polling loop: the user may not see the request, and work that finished meanwhile stays unreported (an agent once polled for 35 minutes while the deployment it had started was already done). When the user replies, run `vpn --status` once and continue only if `CONNECTED`. The terminal command is the only connect path: GUI app clicks and computer-use stay out of it.

A successful default connection runs the installed OpenVPN binary in its native daemon mode. The command returns only after the exact process identity, management PID, management `CONNECTED` state, and initialization-complete log marker agree. Closing Terminal afterward keeps that selected tunnel running. Only **one of dev or audit** runs at a time; switching reads the new OTP first, then gracefully stops the old tunnel and starts the new one. No Python supervisor or boot-time service is installed.

Running the already connected environment returns without OTP, sudo, or restarting it. An older foreground connection remains Terminal-dependent: the command says so. Migrate it only through an authorized explicit reconnect:

```bash
python3 scripts/vpn.py dev --reconnect
```

## Guardrails and failures

- Validate the installed profile, selected credential file, API TLS, app signature, and signer. Never disable TLS verification or deep, strict code-signature checks.
- OpenVPN accepts one management client. If the NAVER app owns it, stop before sudo/authentication or network changes and ask the user to click **Disconnect once in the NAVER app**, then rerun the requested command. Never take over the GUI connection.
- Disconnect only a verified dev/audit process whose management `pid` matches its executable/config/start identity. Recheck before `signal SIGTERM`, then require actual exit within 10 seconds. Never force kill. Unknown, production, ambiguous, and multiple VPN processes are refused.
- An app-generated `Contents/vpn/auth-file.txt` is the only tolerated pre-disconnect signature mismatch. With no tunnel remaining, move that regular, user-owned, single-link file without reading it into a private `app-auth-backup-*` directory, set `0600`, then require full strict signature verification.
- Daemon startup is bounded, and the OTP wait is not counted: after the launcher returns, 10 seconds to identify the daemon, 50 seconds for the server's first answer, 90 seconds overall, plus bounded graceful cleanup. A failure prints its cause class, never log text, and is never retried. `AUTH_FAILED` carries no proven reason: tell the user to rerun once with a new OTP, and if it is refused again to check whether the saved ID/password changed and save them again with `vpn <env> --setup` in their own Terminal. Never retry stored credentials yourself. A zero launcher exit is not connection proof. Remove the temporary OTP file on success and failure. Keep private profile/log files only while the tunnel or an uncertain launcher may still need them; remove them after verified disconnect.
- A pending startup record fences new transitions while its launcher is alive or cannot be identified. Report `pending`/unknown rather than disconnected. Preserve ownership and private files after an unverified stop; never overwrite that record with a new launch.
- When switching, the ID/password check and OTP prompt happen while the old tunnel still runs; a cancelled or empty OTP, or a rejected ID/password, keeps it connected. Only OpenVPN checks the OTP itself, after the old tunnel stops: a wrong or expired OTP leaves both disconnected; there is no automatic restoration. A same-environment `--reconnect` and the legacy app-auth-file case keep the stop-first order. Server session expiry or a network interruption can still end a daemon tunnel; a fresh OTP may be needed to reconnect.
- `CONNECTED` proves tunnel initialization, not the identity of services behind private addresses. Verify the target environment independently when needed.
````
