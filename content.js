(function packagePickerContent() {
  const scriptVersion = "0.2.0";

  if (globalThis.__packagePickerContentLoaded === scriptVersion) {
    return;
  }

  globalThis.__packagePickerContentLoaded = scriptVersion;

  const { storageKey, defaultManager, managers } = globalThis.PackagePicker;
  const managerSet = new Set(managers);
  let preferredManager = defaultManager;
  let manualOverrideManager = "";
  let observer;
  let applyTimer;

  const MUTATION_DEBOUNCE_MS = 150;
  const INITIAL_APPLY_DELAY_MS = 500;
  const FOLLOWUP_APPLY_DELAY_MS = 1500;

  const controlSelector = [
    "button",
    "a[href]",
    "input[type='radio']",
    "[role='tab']",
    "[role='button']",
    "[role='radio']",
    "[data-value]",
    "[data-package-manager]",
    "[data-slot='tabs-trigger']",
    "[aria-selected]",
    "[aria-pressed]",
  ].join(",");

  const groupSelector = [
    "[role='tablist']",
    "[data-orientation]",
    "[data-slot='tabs-list']",
    "[data-radix-tabs-list]",
    "[data-tabs-list]",
    ".tabs-list",
    ".tab-list",
  ].join(",");

  const CONTROL_ATTRIBUTES = [
    "data-package-manager",
    "data-value",
    "value",
    "aria-controls",
    "aria-label",
    "id",
    "title",
    "name",
  ];

  function normalize(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function managerFromText(text) {
    const normalized = normalize(text);
    if (managerSet.has(normalized)) {
      return normalized;
    }

    const firstToken = normalized.split(/\s+/)[0];
    if (managerSet.has(firstToken)) {
      return firstToken;
    }

    return "";
  }

  function managerFromIdentifier(value) {
    const normalized = normalize(value);
    const match = normalized.match(
      /(?:^|[-_:/])(npm|pnpm|yarn|bun)(?:$|[-_:/])/,
    );
    return match ? match[1] : "";
  }

  function managerFromElement(element) {
    for (const attribute of CONTROL_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      const manager = managerFromText(value) || managerFromIdentifier(value);
      if (manager) {
        return manager;
      }
    }

    return managerFromText(element.textContent);
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) {
      return false;
    }

    const style = window.getComputedStyle(element);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.opacity === "0"
    ) {
      return false;
    }

    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function isSelected(element) {
    if (element.matches("input[type='radio']") && element.checked) {
      return true;
    }

    if (element.getAttribute("aria-selected") === "true") {
      return true;
    }

    if (element.getAttribute("aria-pressed") === "true") {
      return true;
    }

    if (element.getAttribute("data-state") === "active") {
      return true;
    }

    if (element.getAttribute("data-active") === "true") {
      return true;
    }

    return /(?:^|\s)(active|selected|current)(?:\s|$)/i.test(
      String(element.className || ""),
    );
  }

  function queryControls(root, selector) {
    return Array.from(root.querySelectorAll(selector))
      .filter(isVisible)
      .map((element) => ({
        element,
        manager: managerFromElement(element),
      }))
      .filter((control) => managerSet.has(control.manager));
  }

  function getControlsInside(container) {
    return queryControls(container, controlSelector);
  }

  function getTabControls() {
    return queryControls(
      document,
      "button[role='tab'], [data-slot='tabs-trigger']",
    );
  }

  function controlFromElement(element) {
    if (!element || !element.matches(controlSelector) || !isVisible(element)) {
      return null;
    }

    const manager = managerFromElement(element);
    if (!managerSet.has(manager)) {
      return null;
    }

    return { element, manager };
  }

  function nearestPackageGroup(control) {
    const explicitGroup = control.element.closest(groupSelector);
    if (explicitGroup) {
      const controls = getControlsInside(explicitGroup);
      const labels = new Set(controls.map((item) => item.manager));
      if (labels.size >= 2 && labels.has(control.manager)) {
        return { element: explicitGroup, controls };
      }
    }

    let container = control.element.parentElement;
    for (let depth = 0; container && depth < 8; depth += 1) {
      const controls = getControlsInside(container);
      const labels = new Set(controls.map((item) => item.manager));
      if (labels.size >= 2 && labels.has(control.manager)) {
        return { element: container, controls };
      }

      container = container.parentElement;
    }

    return null;
  }

  function getPackageGroups() {
    const groups = [];
    const seen = new WeakSet();
    const controls = getTabControls();

    for (const control of controls) {
      const group = nearestPackageGroup(control);
      if (!group || seen.has(group.element)) {
        continue;
      }

      seen.add(group.element);
      groups.push(group);
    }

    return groups;
  }

  function clickControl(element) {
    element.focus({ preventScroll: true });
    element.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
    element.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, cancelable: true }),
    );
    element.dispatchEvent(
      new PointerEvent("pointerup", { bubbles: true, cancelable: true }),
    );
    element.dispatchEvent(
      new MouseEvent("mouseup", { bubbles: true, cancelable: true }),
    );
    element.click();
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        code: "Enter",
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  function getActiveManager() {
    return manualOverrideManager || preferredManager;
  }

  function applyPreferredManager() {
    let selectedCount = 0;
    const clicked = new WeakSet();
    const activeManager = getActiveManager();

    for (const control of getTabControls()) {
      if (control.manager !== activeManager || isSelected(control.element)) {
        continue;
      }

      clickControl(control.element);
      clicked.add(control.element);
      selectedCount += 1;
    }

    for (const group of getPackageGroups()) {
      const preferredControls = group.controls.filter(
        (control) => control.manager === activeManager,
      );
      const target =
        preferredControls.find((control) => !isSelected(control.element)) ||
        preferredControls[0];

      if (
        !target ||
        clicked.has(target.element) ||
        isSelected(target.element)
      ) {
        continue;
      }

      clickControl(target.element);
      clicked.add(target.element);
      selectedCount += 1;
    }

    return selectedCount;
  }

  globalThis.PackagePickerDebug = {
    apply: applyPreferredManager,
    getGroups: getPackageGroups,
    getTabs: getTabControls,
    getActiveManager,
    getManualOverrideManager: () => manualOverrideManager,
    getPreferredManager: () => preferredManager,
  };

  function scheduleApply(delay = 100) {
    window.clearTimeout(applyTimer);
    applyTimer = window.setTimeout(applyPreferredManager, delay);
  }

  function startObserver() {
    if (observer) {
      return;
    }

    observer = new MutationObserver(() => scheduleApply(MUTATION_DEBOUNCE_MS));
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        "aria-selected",
        "aria-pressed",
        "class",
        "data-state",
        "data-active",
        "checked",
      ],
    });
  }

  function handleManualSelection(event) {
    if (!event.isTrusted) {
      return;
    }

    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const element = target.closest(controlSelector);
    const control = controlFromElement(element);
    if (!control || !nearestPackageGroup(control)) {
      return;
    }

    if (
      event.type === "keydown" &&
      ![
        "Enter",
        " ",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
      ].includes(event.key)
    ) {
      return;
    }

    manualOverrideManager = control.manager;
    window.clearTimeout(applyTimer);
    scheduleApply();
  }

  function startManualOverrideListener() {
    for (const eventName of ["click", "change", "input", "keydown"]) {
      document.addEventListener(eventName, handleManualSelection, true);
    }
  }

  function setPreferredManager(manager) {
    const nextManager = managerSet.has(manager) ? manager : defaultManager;
    if (nextManager !== preferredManager) {
      manualOverrideManager = "";
    }
    preferredManager = nextManager;
    scheduleApply();
  }

  chrome.storage.sync.get({ [storageKey]: defaultManager }, (items) => {
    setPreferredManager(items[storageKey]);
    startManualOverrideListener();
    startObserver();
    window.setTimeout(applyPreferredManager, INITIAL_APPLY_DELAY_MS);
    window.setTimeout(applyPreferredManager, FOLLOWUP_APPLY_DELAY_MS);
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === "PACKAGE_PICKER_APPLY") {
      setPreferredManager(message.manager);
      sendResponse({
        ok: true,
        manager: preferredManager,
        selectedCount: applyPreferredManager(),
      });
      return;
    }
  });
})();
