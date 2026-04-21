import { useState } from 'react';
import { Upload } from 'lucide-react';
import { useDatasets } from '@/store/datasets';
import { useImportQueue } from './useImport';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';

export function ImportDropzone({ large = false }: { large?: boolean }) {
  const { importUrl, busy } = useDatasets();
  const open = useImportQueue((s) => s.open);
  const [over, setOver] = useState(false);
  const [url, setUrl] = useState('');

  async function onFiles(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files)) await open(f);
  }

  return (
    <div
      className={cn(
        'flex w-full max-w-xl flex-col items-center gap-4 rounded-lg border-2 border-dashed p-8 text-center',
        over ? 'border-primary bg-primary/5' : 'border-border',
        large && 'p-16',
      )}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        void onFiles(e.dataTransfer.files);
      }}
    >
      <Upload className="h-10 w-10 text-muted-foreground" />
      <div>
        <h2 className="text-lg font-semibold">Drop files to import</h2>
        <p className="text-xs text-muted-foreground">
          CSV, TSV, Parquet, Arrow, JSON, NDJSON, XLSX. Everything stays on your machine.
        </p>
      </div>
      <label className="inline-flex">
        <input
          type="file"
          className="hidden"
          multiple
          onChange={(e) => {
            void onFiles(e.target.files);
            e.target.value = '';
          }}
          accept=".csv,.tsv,.txt,.json,.ndjson,.parquet,.xlsx,.xlsm,.xlsb,.xls,.xlxs,.arrow,.feather"
        />
        <span className="inline-flex h-9 cursor-pointer items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          Choose files
        </span>
      </label>
      <div className="flex w-full items-center gap-2">
        <Input
          placeholder="…or paste a URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={busy}
        />
        <Button
          disabled={!url || busy}
          onClick={async () => {
            if (!url) return;
            await importUrl(url);
            setUrl('');
          }}
        >
          Fetch
        </Button>
      </div>
    </div>
  );
}
