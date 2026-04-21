import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useImportQueue } from './useImport';

export function ImportButton({ compact = false }: { compact?: boolean }) {
  const ref = useRef<HTMLInputElement | null>(null);
  const open = useImportQueue((s) => s.open);
  return (
    <>
      <input
        ref={ref}
        type="file"
        multiple
        className="hidden"
        accept=".csv,.tsv,.txt,.json,.ndjson,.parquet,.xlsx,.xlsm,.xlsb,.xls,.xlxs,.arrow,.feather"
        onChange={async (e) => {
          const files = e.target.files;
          if (!files) return;
          for (const f of Array.from(files)) await open(f);
          e.target.value = '';
        }}
      />
      <Button variant={compact ? 'ghost' : 'outline'} size={compact ? 'icon' : 'sm'} onClick={() => ref.current?.click()}>
        <Upload className="h-4 w-4" />
        {!compact && 'Import'}
      </Button>
    </>
  );
}
