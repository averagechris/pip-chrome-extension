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

## Nix flake outputs

The flake exposes the extension as both an unpacked directory and a zip archive:

```sh
nix build .#extension
```

After building, the output contains:

- `share/simple-pip-helper/` - unpacked extension directory suitable for Chrome's "Load unpacked" flow
- `share/chrome-extensions/simple-pip-helper-1.0.0.zip` - packaged extension zip

The default package points at the same extension package, so `nix build` is equivalent to `nix build .#extension`.

The flake also provides a Home Manager module:

```nix
{
  inputs.pip-chrome-extension.url = "github:averagechris/pip-chrome-extension";

  outputs = { pip-chrome-extension, ... }: {
    homeConfigurations.example = home-manager.lib.homeManagerConfiguration {
      modules = [
        pip-chrome-extension.homeManagerModules.default
        {
          programs.chromium.extension-simple-pip-helper.enable = true;
        }
      ];
    };
  };
}
```

When enabled, the module links the unpacked extension under `$XDG_CONFIG_HOME` for browser-specific "Load unpacked" use. Each browser has its own option namespace:

```nix
programs.chromium.extension-simple-pip-helper = {
  enable = true;
  installPath = "chromium/simple-pip-helper";
};

programs.ungoogled-chromium.extension-simple-pip-helper = {
  enable = false;
  installPath = "chromium/simple-pip-helper";
};

programs.helium.extension-simple-pip-helper = {
  enable = false;
  installPath = "net.imput.helium/simple-pip-helper";
};
```

The Chromium-style path is the default for Chromium and Ungoogled Chromium. On this host, the Helium path resolves to `~/.config/net.imput.helium/simple-pip-helper`. To install for Helium:

```nix
programs.helium.extension-simple-pip-helper.enable = true;
```

### First-time browser setup

The Home Manager module makes the unpacked extension files available at a stable path, but it does not force-install the extension into the browser. After enabling the module and rebuilding Home Manager, load the extension once from the browser UI:

1. Rebuild Home Manager.
2. Open the browser's extensions page, for example `chrome://extensions` or the browser-specific equivalent.
3. Enable "Developer mode".
4. Click "Load unpacked".
5. Select the configured `installPath` under `$XDG_CONFIG_HOME`.

Common paths are:

- Chromium: `~/.config/chromium/simple-pip-helper`
- Ungoogled Chromium: `~/.config/chromium/simple-pip-helper`
- Helium: `~/.config/net.imput.helium/simple-pip-helper`

The browser should remember this unpacked extension after the first load. Future Home Manager rebuilds and flake updates keep the same visible path while updating the symlink target in the Nix store, so users generally do not need to load it again unless they delete or reset the browser profile.

This module is intentionally an unpacked-extension helper, not a managed Chrome Web Store/CRX installer. Agents adding this module to a user's Home Manager configuration should also tell the user to complete the one-time "Load unpacked" step above.

## Files

- `manifest.json` - Manifest V3 configuration
- `service_worker.js` - Background service worker
- `content.js` - Content script injected on demand
- `popup.html` / `popup.js` - Extension popup UI
