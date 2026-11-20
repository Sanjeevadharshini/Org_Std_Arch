import React, {
  useState,
  useRef,
  useEffect,
  useMemo,
  useCallback,
  useId
} from 'react';
import { ChevronDown, Search, X, Check } from 'lucide-react';
import { cn } from '../../../utils/helpers/classnames';
import type { DropdownProps, DropdownOption } from './Dropdown.types';

export function Dropdown<T = string>({
  label,
  options,
  value = null,
  onChange,
  placeholder = 'Select an option...',
  searchPlaceholder = 'Type to search...',
  searchable = true,
  clearable = true,
  disabled = false,
  loading = false,
  error,
  helperText,
  className,
  id,
  name,
  required = false,
  noOptionsMessage = 'No options found',
  loadingMessage = 'Loading options...',
  renderOption
}: DropdownProps<T>): React.ReactElement {
  const generatedId = useId();
  const dropdownId = id || `dropdown-${generatedId}`;
  const listboxId = `${dropdownId}-listbox`;
  const labelId = `${dropdownId}-label`;
  const errorId = `${dropdownId}-error`;
  const helperId = `${dropdownId}-helper`;

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  // Selected option lookup
  const selectedOption = useMemo(() => {
    return options.find((opt) => Object.is(opt.value, value)) ?? null;
  }, [options, value]);

  // Filtered options based on search query
  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const query = search.toLowerCase().trim();
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(query) ||
        (opt.subLabel && opt.subLabel.toLowerCase().includes(query))
    );
  }, [options, search]);

  // Helper to find the next non-disabled index
  const findNextIndex = useCallback(
    (current: number, direction: 'down' | 'up'): number => {
      const len = filteredOptions.length;
      if (len === 0) return -1;

      let next = current;
      for (let i = 0; i < len; i++) {
        if (direction === 'down') {
          next = next < len - 1 ? next + 1 : 0;
        } else {
          next = next > 0 ? next - 1 : len - 1;
        }
        if (!filteredOptions[next]?.disabled) {
          return next;
        }
      }
      return -1;
    },
    [filteredOptions]
  );

  // Auto-scroll highlighted option into view
  useEffect(() => {
    if (isOpen && highlightedIndex >= 0 && listboxRef.current) {
      const optionEl = listboxRef.current.querySelector(
        `[data-index="${highlightedIndex}"]`
      ) as HTMLElement | null;
      if (optionEl) {
        optionEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [isOpen, highlightedIndex]);

  // Focus management on open/close
  useEffect(() => {
    if (isOpen) {
      if (searchable && searchInputRef.current) {
        searchInputRef.current.focus();
      }
      // Highlight initial selected or first active item
      const selectedIdx = filteredOptions.findIndex((opt) => Object.is(opt.value, value));
      if (selectedIdx >= 0 && !filteredOptions[selectedIdx]?.disabled) {
        setHighlightedIndex(selectedIdx);
      } else {
        const firstEnabled = filteredOptions.findIndex((opt) => !opt.disabled);
        setHighlightedIndex(firstEnabled);
      }
    } else {
      setSearch('');
      setHighlightedIndex(-1);
    }
  }, [isOpen, searchable, value, filteredOptions]);

  // Handle outside click
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (isOpen) {
          setIsOpen(false);
          triggerRef.current?.focus();
        }
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const handleSelect = useCallback(
    (option: DropdownOption<T>) => {
      if (option.disabled || disabled || loading) return;
      onChange(option.value);
      setIsOpen(false);
      triggerRef.current?.focus();
    },
    [onChange, disabled, loading]
  );

  const handleClear = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (disabled || !clearable) return;
      onChange(null);
      setSearch('');
      triggerRef.current?.focus();
    },
    [onChange, disabled, clearable]
  );

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled || loading) return;

    if (!isOpen) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex((prev) => findNextIndex(prev, 'down'));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex((prev) => findNextIndex(prev, 'up'));
        break;
      case 'Home':
        e.preventDefault();
        {
          const first = filteredOptions.findIndex((opt) => !opt.disabled);
          if (first !== -1) setHighlightedIndex(first);
        }
        break;
      case 'End':
        e.preventDefault();
        {
          for (let i = filteredOptions.length - 1; i >= 0; i--) {
            if (!filteredOptions[i]?.disabled) {
              setHighlightedIndex(i);
              break;
            }
          }
        }
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
          handleSelect(filteredOptions[highlightedIndex]);
        }
        break;
      case 'Escape':
      case 'Tab':
        setIsOpen(false);
        triggerRef.current?.focus();
        break;
      default:
        break;
    }
  };

  const activeDescendantId =
    highlightedIndex >= 0 ? `${dropdownId}-opt-${highlightedIndex}` : undefined;

  return (
    <div
      className={cn('input-group searchable-select', isOpen && 'searchable-select-open', className)}
      ref={containerRef}
      style={isOpen ? { position: 'relative', zIndex: 1000 } : undefined}
    >
      {/* Label */}
      {label && (
        <label id={labelId} htmlFor={dropdownId} className="input-label">
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}

      {/* Dropdown Container */}
      <div className="relative w-full" style={isOpen ? { position: 'relative', zIndex: 1001 } : undefined}>
        <button
          ref={triggerRef}
          type="button"
          id={dropdownId}
          disabled={disabled || loading}
          onClick={() => setIsOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
          className={cn(
            'select-trigger',
            isOpen && 'select-trigger-open',
            disabled && 'select-trigger-disabled',
            error && 'input-error'
          )}
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-labelledby={label ? labelId : undefined}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          aria-invalid={Boolean(error)}
          aria-required={required}
          aria-activedescendant={activeDescendantId}
        >
          <span className={cn('select-value-text', !selectedOption && 'select-placeholder')}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>

          <div className="select-actions">
            {clearable && selectedOption && !disabled && (
              <button
                type="button"
                className="select-clear-btn"
                aria-label="Clear selection"
                onClick={handleClear}
                tabIndex={0}
              >
                <X size={14} />
              </button>
            )}
            <ChevronDown
              size={16}
              className={cn('select-chevron', isOpen && 'select-chevron-rotate')}
            />
          </div>
        </button>

        {/* Popover / Dropdown Menu */}
        {isOpen && (
          <div
            id={listboxId}
            ref={listboxRef}
            className="select-dropdown"
            role="listbox"
            aria-labelledby={label ? labelId : undefined}
          >
            {/* Search Input */}
            {searchable && (
              <div className="select-search-wrapper">
                <Search size={14} className="select-search-icon" />
                <input
                  ref={searchInputRef}
                  type="text"
                  className="select-search-input"
                  placeholder={searchPlaceholder}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleKeyDown}
                  aria-label={`Search ${label || 'options'}`}
                />
                {search && (
                  <button
                    type="button"
                    className="select-search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}

            {/* Options List */}
            <div className="select-options-list">
              {loading ? (
                <div className="select-empty" role="status">
                  <span className="inline-block w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin mr-1.5" />{' '}
                  {loadingMessage}
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="select-empty">{noOptionsMessage}</div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const isSelected = Object.is(opt.value, value);
                  const isHighlighted = highlightedIndex === idx;
                  const optionId = `${dropdownId}-opt-${idx}`;

                  return (
                    <div
                      key={`${String(opt.value)}-${idx}`}
                      id={optionId}
                      data-index={idx}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled}
                      className={cn(
                        'select-option',
                        isSelected && 'select-option-selected',
                        isHighlighted && !isSelected && 'select-option-highlighted',
                        opt.disabled && 'select-option-disabled'
                      )}
                      onClick={() => handleSelect(opt)}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIndex(idx);
                      }}
                    >
                      <div className="select-option-content">
                        {renderOption ? (
                          renderOption(opt)
                        ) : (
                          <>
                            <span className="select-option-label">{opt.label}</span>
                            {opt.subLabel && (
                              <span className="select-option-sublabel">{opt.subLabel}</span>
                            )}
                          </>
                        )}
                      </div>
                      {isSelected && <Check size={14} className="select-option-check" />}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Hidden input for form serialization if name provided */}
      {name && (
        <input
          type="hidden"
          name={name}
          value={selectedOption ? String(selectedOption.value) : ''}
        />
      )}

      {/* Error & Helper messages */}
      {error && (
        <span id={errorId} className="input-error-text" role="alert">
          {error}
        </span>
      )}
      {!error && helperText && (
        <span id={helperId} className="input-helper-text">
          {helperText}
        </span>
      )}
    </div>
  );
}
