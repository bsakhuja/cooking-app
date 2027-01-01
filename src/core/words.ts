/** A comma-separated box as a list. */
export const words = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
