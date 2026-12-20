export const sanitizeFileName = (name: string): string => {
  let sanitized = name
    .trim() // Move trim to the start
    // Replace invalid characters (\ / : * ? " < > |) with underscores
    .replace(/[\\/:*?"<>|]/g, "_")
    // Remove control characters (including DEL)
    .replace(/[\x00-\x1f\x7f]/g, "")
    // Strip leading dots
    .replace(/^\.+/, "")
    // Strip trailing dots and whitespace
    .replace(/[\s.]+$/, "")
    // Collapse multiple whitespace to single space
    .replace(/\s+/g, " ")
    // Collapse multiple underscores
    .replace(/_+/g, "_")
    .trim()

  // Prefix Windows reserved names (CON, PRN, AUX, NUL, COM0-9, LPT0-9),
  // including when followed by an extension (e.g. CON.txt)
  const reserved = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i
  if (reserved.test(sanitized)) {
    sanitized = `_${sanitized}`
  }

  // Limit to 200 characters and ensure truncation does not leave trailing dots/spaces
  sanitized = sanitized.slice(0, 200).replace(/[\s.]+$/, "")

  // Fall back to "untitled" if empty
  return sanitized || "untitled"
}
