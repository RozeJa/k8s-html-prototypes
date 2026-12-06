# B06 Notifikace: e-mail a Slack

**Zadání:** SVC-07, SVC-09, FR-15, FR-18, AK-17
**Závisí na:** B01

## Rozsah

- `EmailNotifier.sendFailure({to, subdomain, action, versionNumber, error})` přes `nodemailer` a SMTP
  z konfigurace (Gmail: `smtp.gmail.com:465`, heslo aplikace). Prázdný `SMTP_HOST` = jen řádek v logu
  `[EMAIL] ...` se všemi údaji.
- `SlackNotifier.send(message)` přes příchozí webhook, obsah podle tabulky v SVC-09, česky, pro
  každou akci. Prázdný `SLACK_WEBHOOK_URL` = jen řádek v logu `[SLACK] ...`. Timeout 5 s.
- Obě služby chybu jen zalogují a nikdy nevyhodí (výsledek změny neovlivní).

## Akceptační kritéria ticketu

1. E-mail dorazí do Mailpitu se subdoménou, akcí, verzí a popisem chyby.
2. Slack zpráva pro každou akci obsahuje přesně údaje z tabulky SVC-09.
3. Webhook vrátí 500 nebo neodpoví: volání skončí bez výjimky, chyba je v logu.
4. Bez konfigurace jde vše jen do logu.

## Testy (píšou se první)

Integrační: SMTP do Mailpitu z docker compose (ověření přes jeho API), Slack proti lokálnímu HTTP stubu.

## Review

- Kolo 1: SCHVALENO s doporučeními. Hlavní agent z nich udělal doladění B06a: celkový deadline SMTP,
  `requireTLS` (AUTH PLAIN by šel otevřeně při odstraněném STARTTLS), testy redakce tajemství,
  AggregateError v logu, odmítnutí timeoutu 0, validace adresy příjemce, odebrání mrtvé závislosti.
- Doladění B06a hotovo bez dalšího kola review (opravy pokryté testy).
