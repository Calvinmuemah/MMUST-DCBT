# Security, Research Data Protection, Withdrawal & Backup Guide

## 1. Security & Privacy Controls Implemented
- **Cryptographic Tokens**: Participant links use 256-bit random tokens (`crypto.randomBytes(32).toString('base64url')`). Only SHA-256 hashes (`access_token_hash`) are persisted in PostgreSQL.
- **No PII in URLs or Logs**: Student numbers, names, emails, and questionnaire answers never appear in URLs or application logs.
- **Contact / Submission Separation**: Personal contact fields live in `participant_contacts`, isolated from `questionnaire_submissions`, and restricted to `super_admin` and `research_admin` roles (`analyst` role sees only pseudonymous reference codes and aggregate progress).
- **No Stored Questionnaire Answers**: Anxiety, depression, and baseline questionnaire answers remain inside Google Forms and are never transmitted to or stored in this portal's database.
- **Admin Session Hardening**: Argon2id password hashing, HTTP-only `SameSite=Lax` JWT cookies, CSRF double-submit token + Origin checks, Helmet security headers, rate limiting, and audit logging.

---

## 2. Withdrawal & Data Retention Protocol
- **Consent & Protocol Alignment**: Completing the questionnaires does not grant consent to any subsequent intervention unless separately approved under the study protocol.
- **Participant Withdrawal Workflow**:
  1. When a participant contacts the research team requesting withdrawal (quoting their `MOST-XXXXXX` reference code), an authorized admin opens **Admin -> Participants -> View -> Record Withdrawal**.
  2. Recording withdrawal immediately sets `consent_status = 'withdrawn'`, `is_active = FALSE`, and blocks future invitations and portal access.
  3. **Important Ethics Rule**: Do not promise deletion of already-submitted research responses unless permitted by the approved IRB/ethics protocol. Where contact removal is approved/requested, a `super_admin` can execute **Redact Contact PII**, which removes `participant_contacts` and revokes token history while keeping de-identified audit/tracking integrity.
- **Retention Setting**: Configure `data_retention_days` in **Admin -> Settings** to document and enforce the study's approved retention schedule.

---

## 3. PostgreSQL Backup & Restore Commands

### Create Encrypted / Compressed Backup
```bash
mkdir -p /opt/most-dcbt-backups
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "/opt/most-dcbt-backups/most_dcbt_$(date +%Y%m%d_%H%M%S).dump"
```

### Restore from Backup
```bash
cat /opt/most-dcbt-backups/most_dcbt_YYYYMMDD_HHMMSS.dump | docker compose exec -T postgres pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists
```

### Security Checklist Before Launch
- [ ] `.env` permissions restricted (`chmod 600 .env`) and never committed to Git.
- [ ] `COOKIE_SECURE=true` and HTTPS enforced via Nginx + Let's Encrypt.
- [ ] PostgreSQL port `5432` not exposed on public network interfaces.
- [ ] Approved IRB consent text pasted into **Admin -> Settings**.
- [ ] Automated daily encrypted off-server PostgreSQL backups scheduled.
