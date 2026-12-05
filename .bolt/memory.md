# Project memory

## Product intent & audience

- Private chat app with a dedicated Code Paste feature: users exchange code blocks in one-on-one conversations.
- Audience assumes two-account workflows (sender/receiver); correctness across accounts and sessions matters.

## Brand personality & voice

- Not yet established; chat-product context implies a developer-friendly, technical tone.

## Visual design & UX direction

- Code messages render as dark code blocks with line numbers; editor supports manual typing and clipboard paste, language selection, and a fullscreen editing mode.
- Copy-complete (copy whole block) action on code messages; code messages support replies, deletion, and timestamps.
- Seen status is tracked on code messages like regular chat messages.

## Decisions, constraints & rationale

- Very large code is stored in Firestore as chunks (not one oversized message) so content survives refresh and account/login changes.
- Production build passes; live two-account browser testing has not been performed in this environment.

## Open questions & assumptions

- Unverified: end-to-end behavior with two real accounts in a browser (send, view, copy, seen across sessions).
- Assumed chunking approach handles edge cases (size limits, partial failures) — not yet confirmed.