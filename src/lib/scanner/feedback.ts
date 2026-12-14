// A short, optional tactile confirmation. Unsupported browsers simply ignore it.
export function vibrate(pattern: number | number[] = 12) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Haptics must never interrupt saving, capturing or deleting a document.
  }
}
