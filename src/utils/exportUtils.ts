/**
 * Escapes text before it is placed inside HTML. Report cells hold customer-controlled data
 * (names, addresses, notes), and the print window shares the admin app's origin, so an
 * unescaped value would run as script with the admin's session.
 */
function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Stops spreadsheet apps from running a cell as a formula (CSV injection): text that starts with
 * = + - @ or a tab / carriage return gets a leading apostrophe. Real numbers are left alone.
 */
function csvCell(cell: string | number | boolean | null | undefined): string {
  const text = String(cell ?? "");
  const safe = typeof cell === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * تصدير البيانات إلى ملف CSV
 */
export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): void {
  const BOM = "\uFEFF";

  const csvRows = [headers.map(csvCell).join(","), ...rows.map((row) => row.map(csvCell).join(","))];

  const csvContent = BOM + csvRows.join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", filename.endsWith(".csv") ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();

  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * تصدير تقرير إلى نافذة الطباعة / PDF
 */
export function exportToPDF(
  title: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
): void {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return;

  const tableHeadersHtml = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");

  const tableRowsHtml = rows
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("");

  const htmlContent = `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${escapeHtml(title)}</title>
      <link rel="stylesheet" href="${window.location.origin}/print.css">
    </head>
    <body>
      <div class="header">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <p>تم استخراج هذا التقرير بتاريخ: ${new Date().toLocaleString("ar-EG")}</p>
        </div>
        <div><strong>Rive Admin</strong></div>
      </div>
      <table>
        <thead>
          <tr>${tableHeadersHtml}</tr>
        </thead>
        <tbody>
          ${tableRowsHtml}
        </tbody>
      </table>
    </body>
    </html>
  `;

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  // Phase 4D: the window inherits the admin CSP (no inline script / style), so the styles come
  // from /print.css and printing is started from here once the stylesheet has loaded.
  printWindow.addEventListener?.("load", () => printWindow.print(), { once: true });
  printWindow.document.close();
}

/**
 * تحليل ملف CSV واستخراج البيانات كصفوف
 */
export function parseCSV(csvText: string): string[][] {
  const cleanText = csvText.replace(/^\uFEFF/, "");
  const lines = cleanText.split(/\r?\n/);
  const result: string[][] = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    const row: string[] = [];
    let insideQuotes = false;
    let currentCell = "";

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (insideQuotes && line[i + 1] === '"') {
          currentCell += '"';
          i++;
        } else {
          insideQuotes = !insideQuotes;
        }
      } else if (char === "," && !insideQuotes) {
        row.push(currentCell.trim());
        currentCell = "";
      } else {
        currentCell += char;
      }
    }
    row.push(currentCell.trim());
    result.push(row);
  }

  return result;
}
