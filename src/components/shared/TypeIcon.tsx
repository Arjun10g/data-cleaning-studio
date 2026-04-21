import { Binary, Calendar, CaseUpper, Clock, Hash, Layers, ListChecks, Sigma } from 'lucide-react';
import type { ColumnType } from '@/engine/types';

export function TypeIcon({ type, className }: { type: ColumnType; className?: string }) {
  const cls = className ?? 'h-3.5 w-3.5';
  switch (type) {
    case 'integer':
      return <Hash className={cls} />;
    case 'double':
      return <Sigma className={cls} />;
    case 'boolean':
      return <Binary className={cls} />;
    case 'string':
      return <CaseUpper className={cls} />;
    case 'categorical':
      return <ListChecks className={cls} />;
    case 'date':
      return <Calendar className={cls} />;
    case 'datetime':
      return <Layers className={cls} />;
    case 'time':
      return <Clock className={cls} />;
  }
}
