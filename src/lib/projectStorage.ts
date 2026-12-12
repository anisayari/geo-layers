type InitialProject<T> = {
  project: T
  autosave: boolean
  original: string | null
}

export function loadLocalProject<T>(
  read: () => string | null,
  sanitize: (value: unknown) => T,
  createDefault: () => T,
): InitialProject<T> {
  let original: string | null = null
  try {
    original = read()
    const project = original === null ? createDefault() : sanitize(JSON.parse(original))
    return { project, autosave: true, original: null }
  } catch {
    // A previous version may have saved data the current importer rejects.
    // Keep the original untouched, including when storage cannot be read.
    return { project: createDefault(), autosave: false, original }
  }
}

export function isTimelineValue(value: number): boolean {
  return Number.isSafeInteger(Math.round(value * 10))
}
