# Security Policy

## Reporting a vulnerability
Please **do not open a public issue** for security problems. Use GitHub's private reporting
(**Security → Report a vulnerability** on this repository). Include the affected component,
steps to reproduce and the impact. This is a student project, so fixes are best-effort.

## Supported versions
Only the latest `main` branch.

## Authorised use
The desktop agent monitors endpoints. Install it only on computers you own or are explicitly
authorised to monitor, and tell the people who use them. It collects metadata only: no keystrokes,
passwords, file contents, browser data, screenshots or command lines.

## Deploying safely
- Set `ENVIRONMENT=production` and a random `SECRET_KEY` of 32+ characters.
- Serve only over HTTPS (terminate TLS at a reverse proxy).
- Use a strong, unique database password and do not expose the database port.
- Remove `FIRST_SUPERADMIN_*` after the first start.
- Configure SMTP so reset links are never printed to logs.
- Never commit `.env` files, databases or logs. If a secret is ever pushed, rotate it;
  deleting the commit is not enough.

## Known limitations
- The rate limiter and real-time hub are in-process: run a single backend worker.
- Two-factor authentication is not implemented.
- The agent can be stopped by a local administrator; it is not tamper-proof.

Full design: [documentation/SECURITY_STANDARDS.md](documentation/SECURITY_STANDARDS.md).
