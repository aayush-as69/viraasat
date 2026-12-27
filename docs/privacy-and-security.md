# Privacy and security notes (prototype, not reviewed)

These notes describe what the code does today, for an independent reviewer to check.

## Data the app never takes
Passwords, PINs, OTPs, full Aadhaar numbers, card details and full account numbers. Claim references are reduced to their last four characters. The assistant refuses questions that look like secrets and does not send them to any provider. Letter text is redacted before analysis.

## Where data lives
* Guest: in browser memory only, gone when the tab closes.
* Device vault: AES-GCM records in IndexedDB; key wrapped with PBKDF2-SHA-256 from a passphrase; forgotten passphrase means data is unrecoverable by design.
* Workspace: PostgreSQL on the server; uploaded files encrypted with Fernet in `VIRAASAT_STORAGE_DIR`; key from `VIRAASAT_FILE_ENCRYPTION_KEY`, kept apart from the files.
* Pages and API responses are sent with `Cache-Control: private, no-store`. The service worker caches page shells and static files only, never `/v1` responses.

## Controls
Roles per workspace with grants per case; invitations expire; revocation is immediate; an activity log records access. Policy editors and reviewers are separate roles and a reviewer cannot approve their own work. Production start refuses unsafe settings (`check-config`): default secret key, missing file key, insecure cookies, non-https origins, demo accounts, fixed dates.

## Outside services
Gemini and Gnani are called only when keys are set and the person consents for that action. Calls have timeouts, retries, per-person and global quotas and a daily cost ceiling. No analytics or tracking scripts are loaded.

## Not yet done
Independent security review and penetration test, privacy impact assessment, data retention schedule for workspaces, key rotation procedure, abuse monitoring, and a legal basis review under India's DPDP Act.
