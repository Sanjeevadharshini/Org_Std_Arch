import type { ReactNode } from 'react';

export interface DropdownOption<T = string> {
  value: T;
  label: string;
  subLabel?: string;
  disabled?: boolean;
}

export interface DropdownProps<T = string> {
  label?: string;
  options: DropdownOption<T>[];
  value?: T | null;
  onChange: (value: T | null) => void;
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
  noOptionsMessage?: string;
  loadingMessage?: string;
  renderOption?: (option: DropdownOption<T>) => ReactNode;
}
