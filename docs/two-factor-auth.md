# Two-factor authentication

Atlas supports TOTP, the standard six-digit code used by authenticator apps,
plus ten single-use recovery codes. It is intentionally self-hosted: there is
no SMS provider, email recovery service or third-party identity account.

## Enable it

1. Generate and keep a separate deployment secret:

   ```bash
   openssl rand -base64 32
   ```

2. Put it in the host's `.env` as `TOTP_ENCRYPTION_KEY`, then rebuild/restart
   the production Compose app so the value is forwarded into the container:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```

   Then open **Settings → Two-factor authentication**.
3. Add the displayed setup key to an authenticator app, enter its six-digit
   code, and save every recovery code offline.

The setup key is returned once during setup. Atlas stores only AES-256-GCM
encrypted secret material; recovery codes are bcrypt hashes and cannot be read
back from the database.

## Sign-in and recovery

After a correct password, Atlas issues a separate, ten-minute pending token
that grants no application access by itself. A valid TOTP code or one unused
recovery code then creates the normal 30-day session. Recovery codes are
consumed atomically, so a replay cannot authenticate twice.

If the authenticator is lost, use a recovery code at login. If neither is
available, whoever runs the server can turn two-factor off for that account in
the database. Atlas deliberately has no email or SMS reset. Back up first, then,
with your own email in place of the example:

```bash
npm run db:backup
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "with u as (select id from users where email = '"'you@example.com'"'), codes as (delete from two_factor_recovery_codes where user_id in (select id from u)) delete from two_factor_auth where user_id in (select id from u)"'
```

It prints `DELETE 1`. Sign in with your password and set two-factor up again.

## Limits and next steps

- TOTP setup currently uses a selectable text setup key, not an in-app QR
  renderer. It works with authenticator apps without adding a new image/QR
  dependency.
- Passkeys, device/session management and security audit events remain the
  next security slices.
- Never commit `TOTP_ENCRYPTION_KEY`; losing it makes existing TOTP seeds
  unreadable, so back it up with the same care as database backups.
