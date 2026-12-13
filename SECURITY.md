# Security Policy

## Reporting

Please report security issues privately to the repository maintainers. Do not open public issues for credential leaks or RCE reports.

## Hardening expectations

- Change all default passwords before any network exposure
- Terminate TLS at a reverse proxy in production
- Keep the API off the public internet unless authenticated and rate-limited
- Do not publish `.env`, private keys, or phone disk images
- Nested lab hosts still need host firewall rules around ADB/WebRTC ports
