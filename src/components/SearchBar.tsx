import { useEffect, useRef } from "react";
import { Icon } from "./Icon";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  compact?: boolean;
  ariaLabel?: string;
  id?: string;
}

export function SearchBar({
  value,
  onChange,
  onSubmit,
  placeholder = "Search models, IDs, tags, formats…",
  autoFocus = false,
  compact = false,
  ariaLabel = "Search models",
  id,
}: SearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  return (
    <form
      className={`search-bar${compact ? " search-bar--compact" : ""}`}
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit?.();
      }}
    >
      <Icon name="search" size={19} className="search-bar__icon" />
      <input
        ref={inputRef}
        id={id}
        type="search"
        className="search-bar__input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <button
          type="button"
          className="search-bar__clear"
          onClick={() => onChange("")}
          aria-label="Clear search"
        >
          <Icon name="close" size={16} />
        </button>
      )}
      {onSubmit && (
        <button type="submit" className="btn btn--primary search-bar__submit">
          Search
        </button>
      )}
    </form>
  );
}
