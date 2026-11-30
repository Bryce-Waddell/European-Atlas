# Security

## Reporting
Found a vulnerability or evidence of tampering? Email the address on the site's "Suggest an edit" section. Please do not open a public issue for security problems.

## What protects this site
- The atlas is a single static HTML file with no user input, no backend API, and no cookies.
- A Content Security Policy restricts scripts and connections, and disables framing (`frame-ancestors 'none'`), which prevents clickjacking.
- Security headers are served from `_headers` (Netlify, Cloudflare Pages) — see README for other hosts.

## The real risks
For a static site, the page itself is rarely the weak point. The plausible attacks are account takeover of the host or the domain registrar, and DNS hijacking. Mitigations live in the README checklist, not in the HTML.
