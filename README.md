# Jira Desktop

A native desktop client for Jira Cloud — connect one or more accounts, navigate
boards, and create/edit/move issues. Built with **Tauri 2 + React + TypeScript**.

## Run it

```bash
pnpm install
pnpm tauri dev      # launches the desktop app with hot reload
pnpm tauri build    # produces a distributable .app / .dmg
```

`pnpm build` alone just type-checks and bundles the frontend.

## Connecting an account

1. Launch the app and go to **Accounts → Add account**.
2. Enter your site (`your-domain.atlassian.net`), email, and an Atlassian API
   token (create one at id.atlassian.com → Security → API tokens).
3. The app verifies the token against `/rest/api/3/myself` and stores it in the
   **macOS Keychain**. Only non-secret metadata is written to disk.

## Architecture

- **Frontend** (`src/`): React 19, React Router (hash router), TanStack Query
  for server-state caching, Zustand for local UI/account state, Tailwind CSS v4.
- **Backend** (`src-tauri/src/`): Rust. All Jira HTTP goes through the
  `jira_request` command (`reqwest`), which injects Basic-auth credentials read
  from the OS keychain (`keyring`). The API token never enters the JS layer,
  which also sidesteps browser CORS restrictions.
- **Credential storage**: `keyring` crate → macOS Keychain, keyed by a local
  account id. Account metadata persisted via `tauri-plugin-store`.

### Key files

| Path | Responsibility |
| --- | --- |
| `src-tauri/src/jira.rs` | `jira_request` + token save/delete/has commands |
| `src-tauri/src/error.rs` | Serializable `AppError` crossing the command boundary |
| `src/lib/jira/client.ts` | Typed `invoke` wrapper + error formatting |
| `src/lib/jira/api.ts` | High-level typed Jira API calls |
| `src/store/accounts.ts` | Zustand account store + persistence |
| `src/components/AppShell.tsx` | Sidebar layout + routing outlet |

## Roadmap

- [x] **Phase 0** — Scaffold, build pipeline, app shell
- [x] **Phase 1** — Accounts & auth (multi-account, Keychain, verification)
- [x] **Phase 2** — Navigate: boards, columns, backlog, sprints, issue detail
      drawer, JQL search
- [x] **Token expiry** — record expiry date, warn before/after lapse, detect
      401s, in-place token update
- [x] **Phase 3** — Writes: create issues (modal), inline edit summary /
      description / priority / assignee, workflow transitions (drawer dropdown +
      drag-and-drop between board columns), comments
- [x] **Phase 4** — Breadth: backlog↔sprint drag-and-drop, sub-task hierarchy,
      parent links, labels editing, components, attachments (view/open/upload),
      favourite filters, refetch-on-focus
- [x] **Transition screens** — transitions with required fields (resolution,
      selects, users, dates, multi-selects) prompt a dialog before applying,
      from both the issue drawer and board drag-and-drop
- [x] **Rich editing** — descriptions & comments render formatted (ADF→React);
      a Markdown editor with Write/Preview tabs handles writing (Markdown↔ADF)
- [ ] **Remaining** — attachment delete; full WYSIWYG/media in ADF; OAuth 2.0

## Token expiry

Atlassian API tokens are opaque (not JWTs) and expire within a year, and there's
no per-user endpoint to query an own-token's expiry. So the app lets you record
the expiry date when adding/updating an account, warns via a banner when a token
is within 30 days of expiring or has lapsed, flags any account whose request
returns `401`, and offers an in-place **Update token** flow (verified under a
temporary keychain entry so a bad token never clobbers a working one).
