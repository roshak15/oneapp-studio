export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: unknown;
    isContentEditable?: unknown;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
    parentElement?: unknown;
  };

  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') {
    return true;
  }

  if (el.isContentEditable === true) return true;

  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
  }

  if (typeof el.closest === 'function') {
    try {
      if (el.closest('[contenteditable="true"], [contenteditable=""], [contenteditable="plaintext-only"]')) {
        return true;
      }
    } catch {
      // ignore selector errors on minimal DOM shims
    }
  }

  return false;
}

export function isInteractiveClickTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: unknown;
    getAttribute?: (name: string) => string | null;
    closest?: (selector: string) => unknown;
  };
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  if (typeof el.getAttribute === 'function') {
    const role = el.getAttribute('role');
    if (role === 'button' || role === 'link' || role === 'menuitem' || role === 'tab') return true;
  }
  if (typeof el.closest === 'function') {
    try {
      if (el.closest('button, a, summary, [role="button"], [role="link"]')) return true;
    } catch {
      // ignore selector errors on minimal DOM shims
    }
  }
  return false;
}

export function isModalDialogOpen(): boolean {
  if (typeof document === 'undefined' || typeof document.querySelector !== 'function') {
    return false;
  }
  try {
    return Boolean(document.querySelector('[role="dialog"], [role="alertdialog"], dialog[open]'));
  } catch {
    return false;
  }
}
