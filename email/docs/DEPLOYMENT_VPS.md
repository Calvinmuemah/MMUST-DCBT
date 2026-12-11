# Production Ubuntu VPS Deployment Guide

Target domain: `mustdisability.com` (also supports `participants.mustdisability.com`, `research.mustdisability.com`, or any configured `APP_DOMAIN`).

---

## 1. Prerequisites on Ubuntu VPS

1. Ubuntu 22.04 LTS or 24.04 LTS server.
2. DNS `A` record pointing your chosen domain (`mustdisability.com`) to the VPS public IPv4 address.
3. Firewall (`ufw`) allowing only SSH (22), HTTP (80), and HTTPS (443):
   ```bash
   sudo ufw allow OpenSSH
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw enable
   ```
   *(Never expose PostgreSQL port `5432` publicly. In `docker-compose.yml`, PostgreSQL is only attached to the internal Docker network `most_dcbt_internal`.)*
4. Install Docker Engine & Docker Compose plugin:
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   ```

---

## 2. Clone Repository & Configure Secrets

```bash
git clone <YOUR_REPOSITORY_URL> /opt/most-dcbt-portal
cd /opt/most-dcbt-portal
cp .env.example .env
```

Generate cryptographically strong secrets:
```bash
openssl rand -base64 48   # For JWT_ACCESS_SECRET
openssl rand -hex 32      # For GOOGLE_WEBHOOK_SECRET
openssl rand -base64 24   # For POSTGRES_PASSWORD & SEED_ADMIN_PASSWORD
```

Edit `.env` with production values:
- `NODE_ENV=production`
- `APP_DOMAIN=mustdisability.com`
- `PUBLIC_PORTAL_URL=https://mustdisability.com`
- `CORS_ORIGIN=https://mustdisability.com`
- `COOKIE_SECURE=true`
- `TRUST_PROXY=true`
- `POSTGRES_PASSWORD=<strong-password>`
- `DATABASE_URL=postgresql://most_dcbt_user:<strong-password>@postgres:5432/most_dcbt_portal`
- `JWT_ACCESS_SECRET=<generated-48-byte-secret>`
- `GOOGLE_WEBHOOK_SECRET=<generated-32-byte-hex>`
- Configure `EMAIL_PROVIDER` (`smtp`, `gmail_api`, or `sendy`) and credentials. Optionally set `EMAIL_FALLBACK_PROVIDER` to another provider to retry a failed send through it.
- Configure `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

---

## 3. Obtain Let's Encrypt HTTPS Certificate

Ensure DNS resolves to this VPS before running:

```bash
./nginx/init-letsencrypt.sh mustdisability.com admin@mustdisability.com
```

To renew certificates automatically via cron (`crontab -e`):
```cron
0 3 * * * cd /opt/most-dcbt-portal && docker run --rm -v "$(pwd)/certbot/conf:/etc/letsencrypt" -v "$(pwd)/certbot/www:/var/www/certbot" certbot/certbot renew --quiet && docker compose exec -T nginx nginx -s reload
```

---

## 4. Build, Migrate, Seed, and Start Production Services

```bash
docker compose build
docker compose up -d postgres
docker compose run --rm backend node dist/db/migrate.js
docker compose run --rm backend node dist/db/seed.js
docker compose up -d
```

Verify running containers and health:
```bash
docker compose ps
curl -fsS https://mustdisability.com/api/health
```

---

## 5. Post-Deployment Operational Steps

1. Sign in at `https://mustdisability.com/admin/login` using your `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.
2. Immediately go to **Settings & Security** and:
   - Replace the placeholder **Informed Consent Text** with IRB/Ethics-approved wording.
   - Update **Research Contact Name, Email, Phone**, and **Completion Next Steps**.
3. Go to **Questionnaires** and configure all 4 Google Form URLs, Form IDs, and prefill Entry IDs.
4. Configure Google Apps Script using `google-apps-script/SETUP_AND_TESTING_GUIDE.md`.
5. Run a synthetic test submission across all 4 Google Forms before importing real participants.
