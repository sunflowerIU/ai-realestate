export function propertySlug(title: string, code: string): string {
  const normalize = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${normalize(title) || "property"}-${normalize(code) || Buffer.from(code).toString("hex")}`;
}
