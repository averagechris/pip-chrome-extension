# Agent guide

- Use `jj`, not `git`; inspect with `jj status`, validate with `jj lint`.
- Dev tools come from direnv/Nix: if your environment is stale, run the command with `nix develop` or ask the user to run `direnv reload` then restart this session.
- Main check path: `npm run check` validates manifest/security, Biome format/lint, package contents, and Chromium smoke test.
- If Playwright tests need debugging and MCP is unavailable, ask the user to enable Playwright MCP.
- Source files are a tiny Manifest V3 Chrome extension: `manifest.json`, `service_worker.js`, `content.js`, `popup.html`, `popup.js`.
- Keep permissions minimal (`activeTab`, `scripting`) and avoid remote code, `eval`, broad host access, or data collection.
- Use `npm run format` for JS/JSON/HTML/Markdown and `nix fmt` for Nix.
