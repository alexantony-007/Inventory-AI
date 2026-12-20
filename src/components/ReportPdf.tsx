"use client";
import jsPDF from "jspdf";

type Row = { name: string; box: string; date: string; price: string };

export default function ReportPdf({
  title,
  rows,
  totals,
}: {
  title: string;
  rows: Row[];
  totals: string[];
}) {
  function make() {
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    let y = 15;
    doc.setFontSize(16);
    doc.text(title, 10, y);
    y += 8;
    doc.setFontSize(10);
    totals.forEach((t) => {
      doc.text(t, 10, y);
      y += 5;
    });
    y += 4;
    doc.setFont("helvetica", "bold");
    doc.text("Item", 10, y);
    doc.text("Box", 100, y);
    doc.text("Date", 135, y);
    doc.text("Price", 165, y);
    doc.setFont("helvetica", "normal");
    y += 6;
    for (const r of rows) {
      if (y > 280) {
        doc.addPage();
        y = 15;
      }
      doc.text(r.name.slice(0, 48), 10, y);
      doc.text(r.box.slice(0, 18), 100, y);
      doc.text(r.date, 135, y);
      doc.text(r.price, 165, y);
      y += 5.5;
    }
    doc.save("inventory-report.pdf");
  }
  return (
    <button onClick={make} className="btn-primary">
      Download PDF
    </button>
  );
}
