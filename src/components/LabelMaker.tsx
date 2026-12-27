"use client";
import { useEffect, useState } from "react";
import jsPDF from "jspdf";
import QRCode from "qrcode";
import { supabaseBrowser } from "@/lib/supabase/client";

export default function LabelMaker({ householdId }: { householdId: string }) {
  const [boxes, setBoxes] = useState<any[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [size, setSize] = useState(30);

  useEffect(() => {
    supabaseBrowser()
      .from("boxes")
      .select("id, label, qr_code")
      .eq("household_id", householdId)
      .order("label")
      .then(({ data }) => setBoxes(data ?? []));
  }, [householdId]);

  const margin = 10,
    gap = 4,
    textH = 7;
  const cols = Math.max(1, Math.floor((210 - 2 * margin + gap) / (size + gap)));
  const rows = Math.max(1, Math.floor((297 - 2 * margin + gap) / (size + textH + gap)));
  const perPage = cols * rows;

  function toggle(id: string) {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function make() {
    const chosen = boxes.filter((b) => sel.has(b.id));
    if (!chosen.length) return alert("Pick at least one box");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    for (let i = 0; i < chosen.length; i++) {
      if (i > 0 && i % perPage === 0) doc.addPage();
      const n = i % perPage;
      const x = margin + (n % cols) * (size + gap);
      const y = margin + Math.floor(n / cols) * (size + textH + gap);
      const url = `${location.origin}/s/${chosen[i].qr_code}`;
      const img = await QRCode.toDataURL(url, { margin: 0, width: 600 });
      doc.addImage(img, "PNG", x, y, size, size);
      doc.setFontSize(Math.max(6, Math.min(12, size / 3)));
      doc.text(chosen[i].label, x + size / 2, y + size + 4.5, { align: "center", maxWidth: size });
      doc.setDrawColor(190);
      doc.rect(x - 1, y - 1, size + 2, size + textH + 1);
    }
    doc.save("box-labels.pdf");
  }

  return (
    <div className="space-y-5">
      <div className="card space-y-2">
        <label className="font-medium">QR size: {size} mm</label>
        <p className="muted">Fits {perPage} labels on each A4 page.</p>
        <input
          type="range"
          min={15}
          max={90}
          value={size}
          className="w-full"
          onChange={(e) => setSize(Number(e.target.value))}
        />
        <p className="muted">Around 25 to 40 mm scans easily from a normal distance.</p>
      </div>
      <button className="text-sm font-medium underline" onClick={() => setSel(new Set(boxes.map((b) => b.id)))}>
        Select all
      </button>
      <ul className="divide-y divide-line">
        {boxes.map((b) => (
          <li key={b.id}>
            <label className="flex min-h-14 items-center gap-3 py-2">
              <input type="checkbox" checked={sel.has(b.id)} onChange={() => toggle(b.id)} />
              {b.label}
            </label>
          </li>
        ))}
        {!boxes.length && <li className="py-3 muted">No boxes in this house yet.</li>}
      </ul>
      <button onClick={make} className="btn-primary">
        Download PDF
      </button>
    </div>
  );
}
