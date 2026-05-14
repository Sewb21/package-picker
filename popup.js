(function packagePickerPopup() {
  const { storageKey, defaultManager, managers } = globalThis.PackagePicker;
  const managerInputs = Array.from(
    document.querySelectorAll("input[name='manager']"),
  );

  function setCheckedManager(manager) {
    const selectedManager = managers.includes(manager)
      ? manager
      : defaultManager;
    for (const input of managerInputs) {
      input.checked = input.value === selectedManager;
      input
        .closest(".manager-option")
        .classList.toggle("is-selected", input.checked);
    }
  }

  function notifyActiveTab(manager) {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      if (!tab || !tab.id) {
        return;
      }

      chrome.tabs.sendMessage(
        tab.id,
        {
          type: "PACKAGE_PICKER_APPLY",
          manager,
        },
        () => {
          if (!chrome.runtime.lastError) {
            return;
          }

          chrome.scripting.executeScript(
            {
              target: { tabId: tab.id },
              files: ["shared.js", "content.js"],
            },
            () => {
              // Accessing lastError suppresses the "Unchecked runtime.lastError" console warning.
              void chrome.runtime.lastError;
            },
          );
        },
      );
    });
  }

  chrome.storage.sync.get({ [storageKey]: defaultManager }, (items) => {
    setCheckedManager(items[storageKey]);
    notifyActiveTab(items[storageKey]);
  });

  for (const input of managerInputs) {
    input.addEventListener("change", () => {
      if (!input.checked) {
        return;
      }

      const manager = input.value;
      setCheckedManager(manager);
      chrome.storage.sync.set({ [storageKey]: manager }, () => {
        notifyActiveTab(manager);
      });
    });
  }
})();
