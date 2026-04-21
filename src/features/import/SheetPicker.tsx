import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export interface SheetPickResult {
  file: File;
  sheets: { name: string; selected: boolean }[];
}

interface Props {
  file: File | null;
  sheets: string[] | null;
  onCancel: () => void;
  onConfirm: (selectedSheets: string[]) => void;
}

export function SheetPicker({ file, sheets, onCancel, onConfirm }: Props) {
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const open = !!file && !!sheets;
  useEffect(() => {
    if (open && sheets) {
      setSelected(Object.fromEntries(sheets.map((s) => [s, true])));
    } else if (!open) {
      setSelected({});
    }
  }, [open, sheets]);

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) { setSelected({}); onCancel(); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Select sheets to import</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          <span className="font-mono">{file?.name}</span> contains {sheets?.length ?? 0} sheet
          {sheets && sheets.length === 1 ? '' : 's'}. Each selected sheet becomes a separate dataset.
        </p>
        <div className="max-h-64 space-y-1 overflow-auto rounded-md border p-2 scrollbar-thin">
          {sheets?.map((s) => (
            <label key={s} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected[s] ?? false}
                onChange={(e) => setSelected((prev) => ({ ...prev, [s]: e.target.checked }))}
              />
              <span className="font-mono">{s}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-between gap-2">
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(Object.fromEntries((sheets ?? []).map((s) => [s, true])))}
            >
              All
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(Object.fromEntries((sheets ?? []).map((s) => [s, false])))}
            >
              None
            </Button>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSelected({});
                onCancel();
              }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!Object.values(selected).some(Boolean)}
              onClick={() => {
                const chosen = (sheets ?? []).filter((s) => selected[s]);
                setSelected({});
                onConfirm(chosen);
              }}
            >
              Import
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Returns sheet names if `file` is an Excel workbook with more than one sheet. */
export async function probeWorkbook(file: File): Promise<string[] | null> {
  const name = file.name.toLowerCase();
  const isExcelExt =
    name.endsWith('.xlsx') ||
    name.endsWith('.xlsm') ||
    name.endsWith('.xlsb') ||
    name.endsWith('.xls') ||
    name.endsWith('.xlxs');
  if (!isExcelExt) {
    // Magic-byte sniff for misnamed files.
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04;
    const isOle =
      head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0 &&
      head[4] === 0xa1 && head[5] === 0xb1 && head[6] === 0x1a && head[7] === 0xe1;
    if (!isZip && !isOle) return null;
  }
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', bookSheets: true });
  return wb.SheetNames;
}
