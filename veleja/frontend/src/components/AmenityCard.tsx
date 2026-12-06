import {
  Armchair,
  Bath,
  CheckCircle2,
  Coffee,
  CreditCard,
  LifeBuoy,
  Utensils,
  Wifi,
} from 'lucide-react';

interface AmenityCardProps {
  titulo: string;
  detalhe: string;
  icone?: string;
  chave?: string;
}

function renderIcon(icone?: string, chave?: string) {
  const key = (icone || chave || '').toLowerCase();
  const className = 'w-5 h-5 text-[var(--color-forest)] shrink-0';

  if (key.includes('armchair') || key.includes('camarote')) {
    return <Armchair className={className} />;
  }
  if (key.includes('bath') || key.includes('banheiro')) {
    return <Bath className={className} />;
  }
  if (key.includes('coffee') || key.includes('lanchonete')) {
    return <Coffee className={className} />;
  }
  if (key.includes('wifi')) {
    return <Wifi className={className} />;
  }
  if (key.includes('lifebuoy') || key.includes('coletes')) {
    return <LifeBuoy className={className} />;
  }
  if (key.includes('utensils') || key.includes('janta')) {
    return <Utensils className={className} />;
  }
  if (key.includes('credit') || key.includes('cartao')) {
    return <CreditCard className={className} />;
  }
  return <CheckCircle2 className={className} />;
}

export function AmenityCard({ titulo, detalhe, icone, chave }: AmenityCardProps) {
  return (
    <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)]">
      <div className="w-10 h-10 rounded-lg bg-[var(--color-sand)] flex items-center justify-center shrink-0">
        {renderIcon(icone, chave)}
      </div>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--color-text-primary)]">{titulo}</p>
        <p className="text-sm text-[var(--color-text-secondary)] mt-0.5">{detalhe}</p>
      </div>
    </div>
  );
}
