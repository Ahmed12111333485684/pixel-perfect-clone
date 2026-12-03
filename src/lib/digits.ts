/**
 * Normalizes non-Latin numerals to ASCII digits so user input and stored data
 * compare consistently, regardless of the machine's or the app's locale.
 *
 * Handles Arabic-Indic (٠-٩, U+0660-U+0669), Extended Arabic-Indic / Persian
 * (۰-۹, U+06F0-U+06F9), the Arabic decimal separator (٫, U+066B) and the Arabic
 * thousands separator (٬, U+066C). All other characters are left untouched.
 */
export function toAsciiDigits(value: string): string {
  return value.replace(/[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/g, (char) => {
    const code = char.charCodeAt(0);
    if (code >= 0x0660 && code <= 0x0669) return String(code - 0x0660);
    if (code >= 0x06f0 && code <= 0x06f9) return String(code - 0x06f0);
    if (code === 0x066b) return ".";
    return ",";
  });
}
