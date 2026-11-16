import type { ReactNode } from 'react';

export interface MultiSelectOption<T = string> {
  value: T;
  label: string;
  subLabel?: string;
  disabled?: boolean;
}

export interface MultiSelectProps<T = string> {
  label?: string;
  options: MultiSelectOption<T>[];
  value?: T[];
  onChange: (value: T[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  loading?: boolean;
  error?: string;
  helperText?: string;
  className?: string;
  id?: string;
  name?: string;
  required?: boolean;
  /**
   * Maximum tag chips to display before collapsing into "+X more".
   * Default is 3. Set to 0 or Infinity to display all tags without truncation.
   */
  maxDisplayedTags?: number;
  noOptionsMessage?: string;
  loadingMessage?: string;
  renderOption?: (option: MultiSelectOption<T>, isSelected: boolean) => ReactNode;
}
