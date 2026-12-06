# Q01 QE: proklik AK-01 až AK-30

**Zadání:** T5 kap. 8 celá
**Závisí na:** D01

## Rozsah

Agent `qe` rozjede `docker compose --profile app` s `DEMO_FAULTS=true` a projde všechna AK
v Chrome i Firefoxu (Playwright, přihlášení přes Keycloak, ne dev-login). E-maily ověří v Mailpitu,
Slack v logu nebo stubu, úložiště přes S3 API. AK-25 ověří jen nad manifesty. Výstup
`docs/qe-report.md`: AK, výsledek `PROSLO` / `NEPROSLO` / `NELZE`, důkaz (snímek v `docs/qe/`),
kroky k reprodukci u chyb. Zvlášť sekce „Nesoulady procesu a aplikace“ pro protokol.
Chyby se vrací hlavnímu agentovi jako opravné tickety.
