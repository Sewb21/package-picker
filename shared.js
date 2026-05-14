(function definePackagePickerShared(global) {
  const PACKAGE_PICKER = {
    storageKey: "preferredPackageManager",
    defaultManager: "npm",
    managers: ["npm", "pnpm", "yarn", "bun"]
  };

  global.PackagePicker = PACKAGE_PICKER;
})(globalThis);
