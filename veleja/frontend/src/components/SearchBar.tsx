import { Search, X } from 'lucide-react';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = 'Para onde você vai?',
}: SearchBarProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
      className="relative flex items-center bg-white rounded-full shadow-md border border-[var(--color-border)] px-3 min-h-[48px]"
      role="search"
    >
      <Search className="w-5 h-5 text-[var(--color-text-secondary)] shrink-0 ml-1" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="w-full bg-transparent px-3 py-2.5 text-base text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)] focus:outline-none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Limpar busca"
          className="touch-target inline-flex items-center justify-center rounded-full text-[var(--color-text-secondary)] hover:bg-[var(--color-sand)]"
        >
          <X className="w-4 h-4" />
        </button>
      ) : null}
    </form>
  );
}
