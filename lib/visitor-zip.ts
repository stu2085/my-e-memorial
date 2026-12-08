export async function getVisitorZip(): Promise<string | null> {
  try {
    const response = await fetch("/api/ip-lookup");

    if (!response.ok) return null;

    const data: unknown = await response.json();

    if (
      typeof data !== "object" ||
      data === null ||
      !("zip" in data) ||
      typeof data.zip !== "string"
    ) {
      return null;
    }

    const match = data.zip.trim().match(/^(\d{5})(?:-\d{4})?$/);

    return match ? match[1] : null;
  } catch {
    // ZIP detection is optional. Continue without a ZIP code.
    return null;
  }
}
