import type { Cell, Result } from "./contracts";

function quote(value: Cell): string {
  let text = value === null ? "" : String(value);
  // Protect spreadsheet users from formula injection in text cells.
  if (typeof value === "string" &&
    /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function resultCsv(result: Result): string {
  const keys = [...new Set(result.rows.flatMap(row => Object.keys(row)))];
  if (!keys.length) return "";
  return [keys.map(quote).join(","),
    ...result.rows.map(row => keys.map(key => quote(row[key] ?? null)).join(",")),
  ].join("\r\n");
}