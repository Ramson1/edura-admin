// Shared CSV / PDF export helpers for the admin inventory screens.
// Live in a plain module so the export work only happens when a button is used.

function safeName(value, fallback = "export") {
  return String(value || fallback)
    .replace(/[^\w\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase() || fallback;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  const text = String(value == null ? "" : value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function exportCsv({ filename, columns, rows }) {
  if (!rows || rows.length === 0) throw new Error("There is nothing to export for this filter.");
  const csv = [columns, ...rows].map((line) => line.map(csvCell).join(",")).join("\r\n");
  downloadBlob(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }), `${safeName(filename)}.csv`);
}

export async function exportPdf({ filename, title, subtitle, columns, rows }) {
  if (!rows || rows.length === 0) throw new Error("There is nothing to export for this filter.");
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", orientation: "landscape", format: "a4" });

  const margin = 12;
  const pageWidth = 297;
  const pageHeight = 210;
  const tableWidth = pageWidth - margin * 2;
  const bottom = pageHeight - 14;

  const rawWeights = columns.map((column, index) => {
    const widest = Math.max(
      String(column || "").length,
      ...rows.slice(0, 80).map((row) => String(row[index] == null ? "" : row[index]).length)
    );
    return Math.max(7, Math.min(34, widest));
  });
  const weightTotal = rawWeights.reduce((sum, value) => sum + value, 0);
  const widths = rawWeights.map((weight) => (weight / weightTotal) * tableWidth);

  const clipLines = (value, width) => doc.splitTextToSize(String(value == null ? "" : value), Math.max(width - 3, 6));

  const drawHeader = (startY) => {
    let x = margin;
    doc.setFillColor(1, 36, 101);
    doc.rect(margin, startY - 4.2, tableWidth, 7.4, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    columns.forEach((column, index) => {
      doc.text(String(column).toUpperCase(), x + 1.5, startY);
      x += widths[index];
    });
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "normal");
    return startY + 6.5;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(1, 36, 101);
  doc.text(title, margin, 15);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  const subtitleLines = doc.splitTextToSize(subtitle || "", tableWidth);
  doc.text(subtitleLines, margin, 20.5);
  doc.setTextColor(15, 23, 42);

  let y = 23 + Math.max(0, subtitleLines.length - 1) * 3.8;
  y = drawHeader(y);

  rows.forEach((row, rowIndex) => {
    const cells = row.map((cell, index) => clipLines(cell, widths[index]));
    const lines = Math.max(1, ...cells.map((cell) => cell.length));
    const rowHeight = lines * 3.35 + 2.6;
    if (y + rowHeight > bottom) {
      doc.addPage("landscape");
      y = 15;
      y = drawHeader(y);
    }
    if (rowIndex % 2 === 0) {
      doc.setFillColor(244, 248, 253);
      doc.rect(margin, y - 3.6, tableWidth, rowHeight, "F");
    }
    let x = margin;
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    cells.forEach((cellLines, index) => {
      cellLines.forEach((line, lineIndex) => {
        doc.text(String(line), x + 1.5, y + lineIndex * 3.35);
      });
      x += widths[index];
    });
    y += rowHeight;
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`EDURA Inventory · Page ${page} of ${pages}`, margin, pageHeight - 7);
  }

  doc.save(`${safeName(filename)}.pdf`);
}

export function buildExportRows(tab, data) {
  const {
    items, movements, purchases, settings, filters, itemMap,
  } = data;
  const period = [
    `Session: ${filters.session || "All"}`,
    `Term: ${filters.term || "All"}`,
    `Staff: ${filters.staff === "all" ? "All" : filters.staff}`,
    `Admin setting: ${settings.session || "not set"} · ${settings.term || "not set"}`,
    `Generated: ${new Date().toLocaleString()}`,
  ].join(" · ");

  if (tab === "items") {
    return {
      filename: "edura-stock-catalogue",
      title: "Stock catalogue",
      subtitle: period,
      columns: ["Item", "Category", "Payment title", "In stock", "Unit", "Reorder", "Unit price", "Status"],
      rows: items.map((item) => [
        item.name,
        item.category || "",
        item.payment_title || "",
        Number(item.quantity || 0),
        item.unit || "",
        Number(item.reorder_level || 0),
        Number(item.unit_price || 0),
        Number(item.quantity) <= Number(item.reorder_level) ? "Low stock" : "In stock",
      ]),
    };
  }

  if (tab === "restock") {
    return {
      filename: "edura-restock-history",
      title: "Restock history",
      subtitle: period,
      columns: ["When", "Item", "Quantity", "Unit cost", "Staff", "Session", "Term", "Note"],
      rows: movements.filter((row) => row.type === "restock").map((row) => [
        row.created_at ? new Date(row.created_at).toLocaleString() : "",
        row.item_name,
        Number(row.quantity || 0),
        Number(row.unit_cost || 0),
        row.staff_name || row.staff_email || "",
        row.session || "",
        row.term || "",
        row.note || "",
      ]),
    };
  }

  if (tab === "issue") {
    return {
      filename: "edura-resource-distribution",
      title: "Resource distribution",
      subtitle: period,
      columns: ["Student", "Class", "Resource", "Qty", "Amount paid", "Status", "Issued by", "Session", "Term", "Recorded"],
      rows: purchases.map((purchase) => [
        purchase.student_name || "",
        purchase.class || "",
        itemMap.get(purchase.item_id)?.name || "Item removed",
        Number(purchase.quantity || 0),
        Number(purchase.amount_paid || 0),
        purchase.status || "",
        purchase.issued_by || "",
        purchase.session || "",
        purchase.term || "",
        purchase.created_at ? new Date(purchase.created_at).toLocaleString() : "",
      ]),
    };
  }

  if (tab === "pending") {
    return {
      filename: "edura-awaiting-collection",
      title: "Paid but not collected",
      subtitle: period,
      columns: ["Student", "Class", "Resource", "Qty", "Amount paid", "Issued by", "Session", "Term", "Recorded"],
      rows: purchases.map((purchase) => [
        purchase.student_name || "",
        purchase.class || "",
        itemMap.get(purchase.item_id)?.name || "Item removed",
        Number(purchase.quantity || 0),
        Number(purchase.amount_paid || 0),
        purchase.issued_by || "",
        purchase.session || "",
        purchase.term || "",
        purchase.created_at ? new Date(purchase.created_at).toLocaleString() : "",
      ]),
    };
  }

  if (tab === "history") {
    return {
      filename: "edura-audit-history",
      title: "Staff audit and stock history",
      subtitle: period,
      columns: ["When", "Action", "Item", "Qty", "Student", "Class", "Staff", "Session", "Term", "Note"],
      rows: movements.map((row) => [
        row.created_at ? new Date(row.created_at).toLocaleString() : "",
        row.type || "",
        row.item_name || "",
        row.type === "issue" ? -Number(row.quantity || 0) : Number(row.quantity || 0),
        row.student_name || "",
        row.class || "",
        row.staff_name || row.staff_email || "",
        row.session || "",
        row.term || "",
        row.note || "",
      ]),
    };
  }

  return {
    filename: "edura-inventory-overview",
    title: "Inventory overview",
    subtitle: period,
    columns: ["Item", "Category", "In stock", "Unit", "Reorder", "Unit price", "Status"],
    rows: items.map((item) => [
      item.name,
      item.category || "",
      Number(item.quantity || 0),
      item.unit || "",
      Number(item.reorder_level || 0),
      Number(item.unit_price || 0),
      Number(item.quantity) <= Number(item.reorder_level) ? "Low stock" : "In stock",
    ]),
  };
}
