/** True when running as an iframe inside DentVault (not Electron, not top-level web). */
export function isEmbedded(): boolean {
  return window.parent !== window && !(window as any).electronAPI?.isElectron
}

/** True when served from the public website — the only context where auth/analytics apply. */
export function isPublicWeb(): boolean {
  return !isEmbedded()
    && !(window as any).electronAPI?.isElectron
    && !(window as any).__TAURI_INTERNALS__
}
