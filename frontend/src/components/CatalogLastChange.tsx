import { formatDate } from '@/lib/formatDate';
import { formatArs } from '@/lib/formatMoney';
import type { PriceChange } from '@/services/types';

type Props = {
  change: PriceChange | undefined;
  onOpen: () => void;
};

/** Último cambio de precio de un ítem; al hacer clic abre su historial. */
export function CatalogLastChange({ change, onOpen }: Props) {
  if (!change) return <span className="text-ink-muted">—</span>;
  return (
    <button type="button" className="text-left text-xs text-accent hover:underline" onClick={onOpen}>
      {formatDate(change.createdAt)}
      <span className="block">
        de {formatArs(Number(change.oldPrice))} a {formatArs(Number(change.newPrice))}
      </span>
    </button>
  );
}
