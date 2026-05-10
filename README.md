# Simple PiP Helper

A Chrome extension to easily request Picture-in-Picture for HTML5 videos on any page.

## Features

- Click the extension icon or use `Ctrl+Shift+P` to enable PiP on the first video
- Overlay button appears on videos for quick access
- Minimal permissions: only `activeTab` and `scripting`
- Clean, simple implementation with no data collection

## Installation

1. Open `chrome://extensions`
2. Enable "Developer mode"
3. Click "Load unpacked" and select this folder

## Usage

1. Open a page with an HTML5 `<video>` element
2. Click the extension icon or press `Ctrl+Shift+P`
3. The first video will enter Picture-in-Picture mode

## Permissions

- `activeTab`: Access the active tab only when you click the extension button
- `scripting`: Inject content script on demand to enable PiP functionality

## Privacy

This extension does not collect any user data. See `PRIVACY.md` for details.

## License

MIT. See `LICENSE` for details.

## Development checks

This repository includes a Nix flake dev shell. If you use `direnv`, allow it once after cloning:

```sh
direnv allow
```

Run the validation suite before publishing changes:

```sh
npm run check
```

This validates the Chrome manifest, required packaged files, minimal permission set, icon references, JavaScript syntax, formatting, linting, package contents, and Chromium smoke test. The same command is configured in `.jj-lint.toml` so `jj lint`/pre-push linting runs it from the dev shell.

## Files

- `manifest.json` - Manifest V3 configuration
- `service_worker.js` - Background service worker
- `content.js` - Content script injected on demand
- `popup.html` / `popup.js` - Extension popup UI
