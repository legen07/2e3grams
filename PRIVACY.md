# Privacy Policy

**Last updated:** 2026-12-17  
**Operator:** Joe Legen ("we", "us", "our")  
**Service:** 2e3grams — an intelligent Telegram MTProto companion

## 1. Introduction

2e3grams is a **local-only, single-operator** Telegram companion. It runs on
your machine, not on a public server. There are no public user accounts, no
public website, and no telemetry. The control panel runs on `localhost:3000`
for the operator only.

This policy explains what personal data we collect, how we use it, where it is
stored, and your rights. Because everything runs locally, most of your data
never leaves your machine.

## 2. Data we collect

### Data you provide

- **Telegram API id and hash** — credentials for the Telegram app you create
  at my.telegram.org/apps. Needed to connect to Telegram.
- **Phone number (`TG_PHONE`)** — optional; pre-fills the phone-number prompt
  on first login.
- **2FA password (`TG_PASSWRD`)** — optional; skips the interactive 2FA prompt
  on first login.
- **AI endpoint URL and API key** — for the OpenAI-compatible endpoint you
  choose (OpenAI, DeepSeek, OpenRouter, local vLLM/Ollama, etc.).

### Data from Telegram

When you watch a group, the service stores:

- **Chat id** — the Telegram group's numeric identifier.
- **Group title** — the group's name.
- **Persona hint** — an optional focus description you set per group.
- **Message content** — text of messages in watched groups, stored in the
  `memory` table so the bot can maintain conversation context.
- **Message author and timestamp** — who sent each message and when.

### Product catalog

- **Product name, blurb, link, tags** — entries you add to the catalog the
  bot may mention in conversation.

### Research notes

When the optional web-research loop runs, it may store:

- **Verified facts** — questions, answers, source URLs, and titles from
  DuckDuckGo searches and page reads.
- **Timestamps** — when each fact was verified.

## 3. How we use your data

- **Telegram credentials** — to connect your account to Telegram and read
  messages in watched groups.
- **Phone / 2FA** — to log into your Telegram account (first run only).
- **AI key / endpoint** — to generate replies via your chosen AI provider.
- **Messages** — to decide whether and how to reply, and to maintain
  conversation context per group.
- **Products** — so the bot can recommend them when the conversation fits.
- **Research notes** — so replies are based on current, verified facts rather
  than stale training knowledge.

## 4. Where your data is stored

Everything is stored locally on your machine:

| Data                       | Location                            | Format    |
| -------------------------- | ----------------------------------- | --------- |
| `cordis.yml` (credentials) | repo root                           | plaintext |
| SQLite database            | `data/2e3grams.sqlite`              | plaintext |
| Telegram session           | `tg-session/`                       | plaintext |
| Log file                   | `data/logs/2e3grams.log` (optional) | plaintext |

Directories `data/` and `tg-session/` are restricted to owner-only
(`chmod 700`). There is no cloud sync, no remote database, and no third-party
hosting.

## 5. Third parties

- **Your AI provider** — messages and research queries are sent to the
  endpoint you configure. Review that provider's privacy policy.
- **DuckDuckGo** — the optional web-research loop queries DuckDuckGo's HTML
  endpoint and may fetch result pages. No API key is used; your IP address is
  visible to DuckDuckGo.
- **Telegram** — your account communicates with Telegram's servers as normal.

## 6. Data protection laws that likely apply

- **Ghana Data Protection Act, 2012 (Act 843)** — the operator is based in
  Accra, Ghana (phone prefix +233). This law applies to the processing of
  personal data in Ghana.
- **EU GDPR** — may apply if you process personal data of individuals in the
  European Union (e.g. if group members are in the EU). As a local,
  single-operator tool, you are the data controller for your own processing.

You are responsible for complying with the laws that apply to your use of the
service.

## 7. Your rights

Because data is stored locally on your machine, you have direct access:

- **Access:** open `data/2e3grams.sqlite` with any SQLite tool, or use the
  control panel to view watched groups, products, and research notes.
- **Rectification:** edit any value in the control panel; changes apply
  immediately (SQLite) or on next bot start (`cordis.yml`).
- **Erasure:** delete groups, products, or research notes in the control
  panel, or delete the SQLite file and `tg-session/` directory entirely.
- **Export:** use `sqlite3` or any SQLite client to export your data.
- **Withdrawal of consent:** stop using the service and delete all local
  data files.

## 8. Data retention

Data is retained indefinitely until you delete it. There is no automatic
retention schedule. Research notes expire from reuse after
`RESEARCH_NOTE_FRESH_MS` (default 6 hours) but remain stored until you clear
them.

## 9. Security

- Credentials and message content are stored in plaintext on disk.
- `data/` and `tg-session/` are owner-only (`chmod 700` / `chmod 600`).
- The control panel requires `ADMIN_PASSWORD` (session-based auth, HttpOnly
  cookie) and is localhost-only.
- There is no application-layer encryption (e.g. SQLCipher). For stronger
  protection, use filesystem encryption (LUKS, FileVault, BitLocker).

See "Security — data at rest" in the repository README.

## 10. Children

The service is not directed at children. The operator does not knowingly
collect personal data from children under 16.

## 11. Changes to this policy

The operator may update this policy at any time.

## 12. Contact

Operator: Joe Legen — see the repository for contact details.

---

**Note:** This document was drafted as part of a project audit and has **not
been reviewed by a lawyer**. A qualified legal professional should review it
before you rely on it. Data protection obligations depend on where you and
your users are located.
