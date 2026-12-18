# Terms of Service

**Last updated:** 2026-12-17  
**Operator:** Joe Legen ("we", "us", "our")  
**Service:** 2e3grams — an intelligent Telegram MTProto companion

## 1. Acceptance of terms

By using the 2e3grams service (the Telegram account that participates in
watched groups and the local control panel), you agree to these Terms of
Service. If you do not agree, do not use the service.

## 2. What the service does

2e3grams listens to the Telegram groups you choose, participates in them like
a genuinely helpful member, and quietly recommends your products when the
conversation makes it natural — never as a pitch, never on a timer.

It is a **local-only, single-operator tool**. It is not a public platform, it
is not hosted for third parties, and there are no public-facing user accounts.
The control panel runs on `localhost:3000` for the operator only.

## 3. Community rules

Because the service acts as a Telegram user account in groups you select:

- You are responsible for the groups you watch and the products you add to the
  catalog. Only add groups you are a member of and products you genuinely use
  and like.
- Do not use the service to spam, harass, or manipulate group members.
- Respect each group's rules. Telegram suspends accounts that automate
  aggressively; keep the guardrails (hourly/daily caps, cooldowns) low.
- Recommendations should only be made when they are genuinely useful to the
  person reading them, never as a pitch.

## 4. Liability

The service is provided **as-is** and **as-available**, without warranties of
any kind, express or implied. The operator does not guarantee that any
recommendation will be accurate, useful, or appropriate.

To the fullest extent permitted by law, the operator is not liable for any
indirect, incidental, special, consequential, or punitive damages arising out
of or in connection with your use of the service, including:

- Any Telegram account action, suspension, or ban resulting from automation.
- Any product recommendation that proves inaccurate, unsuitable, or harmful.
- Any loss of data, including the SQLite database (`data/2e3grams.sqlite`)
  and the Telegram auth session (`tg-session/`).

You are solely responsible for backing up your data (see "Backup and restore"
in this repository).

## 5. Intellectual property

- The software (code, configuration, documentation) is licensed under the MIT
  License — see `LICENSE`.
- You retain ownership of the product names, blurbs, links, and tags you add
  to the catalog, and of the watched-group configuration.
- The Telegram service and its trademarks belong to Telegram FZ-LLC. This
  project is not affiliated with or endorsed by Telegram.
- AI-generated replies are produced by the model endpoint you configure
  (e.g. OpenAI, DeepSeek, OpenRouter). You are responsible for complying with
  that provider's terms of service.

## 6. Your data

The service stores locally on your machine:

- `TG_PHONE` — your phone number (optional)
- `TG_PASSWRD` — your 2FA password (optional)
- Telegram API id and hash
- AI endpoint URL and API key
- Chat IDs, group titles, and message content from watched groups
- Product catalog entries (name, blurb, link, tags)
- Verified research notes (questions, answers, source URLs)

All of this is stored in plaintext SQLite files under `data/` and the session
under `tg-session/`. There is no cloud sync and no third-party processing of
your data except the AI endpoint you choose and DuckDuckGo (used by the
optional web-research loop).

## 7. Changes to these terms

The operator may update these terms at any time. Continued use of the service
after changes are made constitutes acceptance of the new terms.

## 8. Governing law

These terms are governed by the laws of Ghana, where the operator is based,
without regard to conflict-of-law principles.

## 9. Contact

Operator: Joe Legen — see the repository for contact details.

---

**Note:** This document was drafted as part of a project audit and has **not
been reviewed by a lawyer**. A qualified legal professional should review it
before you rely on it.
