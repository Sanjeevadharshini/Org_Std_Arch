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
import type { MultiSelectProps, MultiSelectOption } from './MultiSelect.types';

export function MultiSelect<T = string>({
  label,
  options,
  value = [],
  onChange,
  placeholder = 'Select options...',
  searchPlaceholder = 'Search options...',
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
  maxDisplayedTags = 3,
  noOptionsMessage = 'No options found',
  loadingMessage = 'Loading options...',
  renderOption
}: MultiSelectProps<T>): React.ReactElement {
  const generatedId = useId();
  const selectId = id || `multi-select-${generatedId}`;
  const listboxId = `${selectId}-listbox`;
  const labelId = `${selectId}-label`;
  const errorId = `${selectId}-error`;
  const helperId = `${selectId}-helper`;

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);

  // Selected options map for quick lookup
  const selectedOptions = useMemo(() => {
    return options.filter((opt) => value.some((v) => Object.is(v, opt.value)));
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

  // Find next non-disabled option index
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

  // Focus search input when open
  useEffect(() => {
    if (isOpen) {
      if (searchable && searchInputRef.current) {
        searchInputRef.current.focus();
      }
      const firstEnabled = filteredOptions.findIndex((opt) => !opt.disabled);
      setHighlightedIndex(firstEnabled);
    } else {
      setSearch('');
      setHighlightedIndex(-1);
    }
  }, [isOpen, searchable, filteredOptions]);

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

  // Toggle single item selection
  const handleToggle = useCallback(
    (option: MultiSelectOption<T>) => {
      if (option.disabled || disabled || loading) return;

      const isSelected = value.some((v) => Object.is(v, option.value));
      if (isSelected) {
        onChange(value.filter((v) => !Object.is(v, option.value)));
      } else {
        onChange([...value, option.value]);
      }
    },
    [value, onChange, disabled, loading]
  );

  // Remove tag chip
  const handleRemoveTag = useCallback(
    (e: React.MouseEvent, val: T) => {
      e.stopPropagation();
      if (disabled) return;
      onChange(value.filter((v) => !Object.is(v, val)));
    },
    [value, onChange, disabled]
  );

  // Clear all selections
  const handleClearAll = useCallback(
    (e?: React.MouseEvent) => {
      if (e) e.stopPropagation();
      if (disabled || !clearable) return;
      onChange([]);
      triggerRef.current?.focus();
    },
    [onChange, disabled, clearable]
  );

  // Select all non-disabled options
  const handleSelectAll = useCallback(() => {
    if (disabled || loading) return;
    const selectableValues = filteredOptions
      .filter((opt) => !opt.disabled)
      .map((opt) => opt.value);
    
    // Union existing with selectable
    const newValues = Array.from(new Set([...value, ...selectableValues]));
    onChange(newValues);
  }, [filteredOptions, value, onChange, disabled, loading]);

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
          handleToggle(filteredOptions[highlightedIndex]);
        }
        break;
      case 'Backspace':
        if (search === '' && value.length > 0) {
          e.preventDefault();
          onChange(value.slice(0, -1));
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
    highlightedIndex >= 0 ? `${selectId}-opt-${highlightedIndex}` : undefined;

  const showAllTags = maxDisplayedTags === 0 || maxDisplayedTags === Infinity || maxDisplayedTags === -1;
  const visibleTags = showAllTags ? selectedOptions : selectedOptions.slice(0, maxDisplayedTags);
  const overflowCount = showAllTags ? 0 : selectedOptions.length - maxDisplayedTags;

  return (
    <div
      className={cn('input-group multi-select-wrapper', isOpen && 'multi-select-open', className)}
      ref={containerRef}
      style={isOpen ? { position: 'relative', zIndex: 1000 } : undefined}
    >
      {/* Label */}
      {label && (
        <label id={labelId} htmlFor={selectId} className="input-label">
          {label} {required && <span className="text-danger">*</span>}
        </label>
      )}

      {/* Combobox Trigger */}
      <div className="relative w-full" style={isOpen ? { position: 'relative', zIndex: 1001 } : undefined}>
        <button
          ref={triggerRef}
          type="button"
          id={selectId}
          disabled={disabled || loading}
          onClick={() => setIsOpen((prev) => !prev)}
          onKeyDown={handleKeyDown}
          className={cn(
            'multi-select-trigger',
            isOpen && 'multi-select-trigger-open',
            disabled && 'multi-select-trigger-disabled',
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
          {/* Selected Tag Chips */}
          <div className="multi-select-tags">
            {selectedOptions.length === 0 ? (
              <span className="select-placeholder">{placeholder}</span>
            ) : (
              <>
                {visibleTags.map((opt) => (
                  <span
                    key={String(opt.value)}
                    className="multi-select-chip"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span>{opt.label}</span>
                    {!disabled && (
                      <button
                        type="button"
                        className="multi-select-chip-remove"
                        aria-label={`Remove ${opt.label}`}
                        onClick={(e) => handleRemoveTag(e, opt.value)}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
                {overflowCount > 0 && (
                  <span className="multi-select-chip-overflow">
                    +{overflowCount} more
                  </span>
                )}
              </>
            )}
          </div>

          {/* Trigger Actions (Clear All + Chevron) */}
          <div className="select-actions">
            {clearable && selectedOptions.length > 0 && !disabled && (
              <button
                type="button"
                className="select-clear-btn"
                aria-label="Clear all selections"
                onClick={handleClearAll}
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

        {/* Dropdown Menu Popover */}
        {isOpen && (
          <div
            id={listboxId}
            ref={listboxRef}
            className="multi-select-dropdown"
            role="listbox"
            aria-multiselectable="true"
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

            {/* Select All / Clear All Action Bar */}
            <div className="multi-select-actions-bar">
              <span>
                Selected ({selectedOptions.length}/{options.length})
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="multi-select-action-btn"
                  onClick={handleSelectAll}
                >
                  Select All
                </button>
                {selectedOptions.length > 0 && (
                  <button
                    type="button"
                    className="multi-select-action-btn multi-select-action-btn-danger"
                    onClick={() => handleClearAll()}
                  >
                    Clear All
                  </button>
                )}
              </div>
            </div>

            {/* Options List with Checkboxes */}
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
                  const isSelected = value.some((v) => Object.is(v, opt.value));
                  const isHighlighted = highlightedIndex === idx;
                  const optionId = `${selectId}-opt-${idx}`;

                  return (
                    <div
                      key={`${String(opt.value)}-${idx}`}
                      id={optionId}
                      data-index={idx}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={opt.disabled}
                      className={cn(
                        'multi-select-option',
                        isSelected && 'multi-select-option-selected',
                        isHighlighted && !isSelected && 'multi-select-option-highlighted',
                        opt.disabled && 'multi-select-option-disabled'
                      )}
                      onClick={() => handleToggle(opt)}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIndex(idx);
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        <span
                          className={cn(
                            'multi-select-checkbox',
                            isSelected && 'multi-select-checkbox-checked'
                          )}
                        >
                          {isSelected && <Check size={11} strokeWidth={3} />}
                        </span>
                        <div className="select-option-content">
                          {renderOption ? (
                            renderOption(opt, isSelected)
                          ) : (
                            <>
                              <span className="select-option-label">{opt.label}</span>
                              {opt.subLabel && (
                                <span className="select-option-sublabel">{opt.subLabel}</span>
                              )}
                            </>
                          )}
                        </div>
                      </div>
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
          value={value.map(String).join(',')}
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
