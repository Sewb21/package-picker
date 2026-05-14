# Package Picker

Package Picker is a Chrome extension that automatically selects your preferred package manager on documentation pages.

## Install locally

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked**.
4. Select this folder.

Use the extension popup to choose `npm`, `pnpm`, `yarn`, or `bun`. The selection is saved with `chrome.storage.sync` and applied automatically when package-manager tabs are detected.
