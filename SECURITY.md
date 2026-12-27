# Security Policy

## Supported version

Security fixes target the latest version on the default branch.

## Reporting a vulnerability

Do not publish sensitive vulnerability details in a public issue. Use the repository owner's private security reporting channel when available.

Include:

- Affected commit or version.
- Reproduction steps.
- Expected and actual behavior.
- Security impact.
- A minimal test file when file parsing is involved.

## Time Brush trust model

Both HTML editions run in the browser without a backend. The app uses native video decoding and Canvas 2D. It has no remote scripts, runtime dependencies, analytics, WebRTC or upload endpoints. The CSP sets `connect-src 'none'`. GitHub links open only on explicit navigation.

- Only the validated Japanese or English language choice is stored when browser storage is available. Video data, masks, history and filename drafts stay in the current document.
- The app obtains a local Blob URL for a chosen video. Replacement aborts pending media work, releases the previous URL and clears its output. Late frame and PNG callbacks cannot commit to a different edit.
- The browser handles codecs and containers. Keep it updated and open trusted files. The app checks file size, duration, intrinsic dimensions and decodability and limits working resolution to a 1,920 px long edge. Files near these limits can still exceed device resources.
- Filenames are inserted as text and normalized before a user-initiated PNG download. Only public build information is used by the optional clipboard action in Help. The input file is never overwritten.
- The output combines photographed moments. Review it for sensitive details before sharing. The app makes no guarantee of anonymization.

HTML files contain executable code. Download from a trusted source. Compare the published SHA256SUMS with the downloaded editions.

## Pull request previews

Preview builds and close notifications run without Cloudflare credentials. The default branch handles deployment and cleanup. Only a closed same-repository PR can trigger deletion of its own named preview. See [PR preview security](docs/PR_PREVIEW_SECURITY.md) for the trust boundaries and retry procedure.
