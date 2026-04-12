# Auth — Email via Resend

Email-based authentication using Resend. Supports verification codes and magic links.

## Setup

1. Sign up at https://resend.com
2. Add and verify your domain (or use the sandbox for testing)
3. Create an API key at https://resend.com/api-keys
4. Add to your `.env`:
   ```
   RESEND_API_KEY=re_your_api_key
   ```

## Install dependency

```bash
bun add resend
```

## Usage

### Verification code flow

```ts
import { sendVerificationEmail, generateCode } from "./integrations/auth";
import { execute, query } from "./integrations/database";

// 1. User submits email
const code = generateCode();
const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

// 2. Store code in database
await execute(
  "INSERT INTO verification_codes (email, code, expires_at) VALUES (?, ?, ?)",
  [email, code, expiresAt]
);

// 3. Send email
await sendVerificationEmail(email, code, "noreply@yourdomain.com");

// 4. User submits code — verify it
const rows = await query(
  "SELECT * FROM verification_codes WHERE email = ? AND code = ? AND expires_at > datetime('now')",
  [email, code]
);
```

### Magic link flow

```ts
import { sendMagicLink } from "./integrations/auth";

const token = crypto.randomUUID();
// Store token in DB with expiry, then:
await sendMagicLink(email, `https://yourapp.com/auth/verify?token=${token}`);
```

## Notes

- Free tier: 3,000 emails/month, 100 emails/day
- You must verify a domain to send from a custom address
- For testing, Resend provides a sandbox domain
- This integration handles email sending only — you'll pair it with the database integration to store/verify codes and sessions
