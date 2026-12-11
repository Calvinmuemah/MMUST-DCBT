# Email Configuration Checklist

`mustdisability.com` does not require built-in domain email hosting. Choose **either** an approved SMTP relay provider **or** Gmail API OAuth2.

## Option A: Approved SMTP Provider (`EMAIL_PROVIDER=smtp`)
- [ ] Obtain SMTP host, port (`587` STARTTLS or `465` SMTPS), username, and API key / password from an approved institutional or transactional email service (e.g., institutional SMTP, Postmark, SendGrid, Mailgun, Amazon SES).
- [ ] Configure DNS SPF (`TXT`) and DKIM records for your sending domain so student emails do not land in spam.
- [ ] Set `EMAIL_PROVIDER=smtp`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`, and `EMAIL_FROM_NAME` in `.env`.

## Option B: Gmail API OAuth2 (`EMAIL_PROVIDER=gmail_api`)
- [ ] Create OAuth2 Desktop/Web credentials in Google Cloud Console with scope `https://www.googleapis.com/auth/gmail.send`.
- [ ] Never store or use an ordinary Google account password.
- [ ] Obtain an OAuth2 refresh token for the authorized research sending account and set `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REDIRECT_URI`, and `GMAIL_REFRESH_TOKEN` in `.env`.

## Pre-Launch Verification
- [ ] Set safe rate limits: `EMAIL_BATCH_SIZE=25`, `EMAIL_BATCH_DELAY_MS=2000`, `EMAIL_DAILY_LIMIT` (within your provider's approved daily quota).
- [ ] Check provider status banner in **Admin -> Email Campaigns**.
- [ ] Create a draft campaign and use **Preview** and **Test Email** to deliver to a researcher inbox first.
- [ ] Confirm the email contains only the single recipient's unique link and never exposes other participants.
