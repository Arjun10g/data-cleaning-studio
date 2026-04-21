import { useState } from 'react';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useDatasets } from '@/store/datasets';
import { useSelection } from '@/store/selection';
import { getEngine } from '@/engine/client';
import { toSQL, toR, toPython } from '@/engine/recipe/codegen';
import type { ExportFormat } from '@/engine/types';
import { fromIPC } from '@/lib/arrow/helpers';

export function ExportButton() {
  const { datasets, recipe } = useDatasets();
  const { activeDataset } = useSelection();
  const [open, setOpen] = useState(false);
  const ds = datasets.find((d) => d.id === activeDataset);

  const datasetNames = new Map(datasets.map((d) => [d.id, d.name]));
  const rawSchemas = new Map(datasets.map((d) => [d.id, d.rawSchema]));

  const sqlSrc = toSQL({ recipe, datasetNames, rawSchemas });
  const rSrc = toR({ recipe, datasetNames, rawSchemas });
  const pySrc = toPython({ recipe, datasetNames, rawSchemas });

  async function exportData(format: ExportFormat) {
    if (!ds) return;
    if (format === 'xlsx') {
      const ipc = await getEngine().query(ds.id, `SELECT * FROM CURRENT`);
      const table = fromIPC(ipc);
      const rows: Record<string, unknown>[] = [];
      for (let i = 0; i < table.numRows; i++) {
        const r: Record<string, unknown> = {};
        for (const f of table.schema.fields) r[f.name] = table.getChild(f.name)?.get(i);
        rows.push(r);
      }
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, ds.name.slice(0, 30) || 'sheet');
      const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
      downloadBlob(new Blob([buf]), `${ds.name}.xlsx`);
      return;
    }
    const blob = await getEngine().exportData(ds.id, format);
    const ext = format === 'parquet' ? 'parquet' : format === 'arrow' ? 'arrow' : format === 'ndjson' ? 'ndjson' : format;
    downloadBlob(blob, `${ds.name}.${ext}`);
  }

  function downloadText(text: string, filename: string) {
    downloadBlob(new Blob([text], { type: 'text/plain' }), filename);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Download className="h-4 w-4" />
          Export
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Export {ds?.name ?? 'dataset'}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="data">
          <TabsList>
            <TabsTrigger value="data">Data</TabsTrigger>
            <TabsTrigger value="recipe">Recipe (JSON)</TabsTrigger>
            <TabsTrigger value="r">R (dplyr)</TabsTrigger>
            <TabsTrigger value="py">Python (pandas)</TabsTrigger>
            <TabsTrigger value="sql">SQL</TabsTrigger>
          </TabsList>
          <TabsContent value="data" className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {(['csv', 'tsv', 'parquet', 'xlsx', 'json', 'ndjson', 'arrow'] as ExportFormat[]).map((f) => (
                <Button key={f} variant="outline" size="sm" onClick={() => exportData(f)}>
                  {f.toUpperCase()}
                </Button>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="recipe">
            <CodeBlock
              code={JSON.stringify(recipe, null, 2)}
              filename={`${ds?.name ?? 'recipe'}.recipe.json`}
              onDownload={downloadText}
            />
          </TabsContent>
          <TabsContent value="r">
            <CodeBlock code={rSrc} filename={`${ds?.name ?? 'recipe'}.R`} onDownload={downloadText} />
          </TabsContent>
          <TabsContent value="py">
            <CodeBlock code={pySrc} filename={`${ds?.name ?? 'recipe'}.py`} onDownload={downloadText} />
          </TabsContent>
          <TabsContent value="sql">
            <CodeBlock code={sqlSrc} filename={`${ds?.name ?? 'recipe'}.sql`} onDownload={downloadText} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function CodeBlock({
  code,
  filename,
  onDownload,
}: {
  code: string;
  filename: string;
  onDownload: (code: string, filename: string) => void;
}) {
  return (
    <div className="space-y-2">
      <Textarea value={code} readOnly className="h-64" />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(code)}>
          Copy
        </Button>
        <Button size="sm" onClick={() => onDownload(code, filename)}>
          Download
        </Button>
      </div>
    </div>
  );
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
