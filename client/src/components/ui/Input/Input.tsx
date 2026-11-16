import React from 'react';
import { cn } from '../../../utils/helpers/classnames';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, rightElement, className, id, style, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const hasIcons = Boolean(leftIcon || rightElement);

    const inputClasses = cn(
      'input-field',
      Boolean(leftIcon) && 'input-with-left-icon',
      Boolean(rightElement) && 'input-with-right-element',
      Boolean(error) && 'input-error',
      className
    );

    const inputElement = (
      <input
        ref={ref}
        id={inputId}
        className={inputClasses}
        style={style}
        {...props}
      />
    );

    return (
      <div className="input-group">
        {label && (
          <label htmlFor={inputId} className="input-label">
            {label}
          </label>
        )}

        {hasIcons ? (
          <div className="input-wrapper">
            {leftIcon && <span className="input-left-icon">{leftIcon}</span>}
            {inputElement}
            {rightElement && <div className="input-right-element">{rightElement}</div>}
          </div>
        ) : (
          inputElement
        )}

        {error && (
          <span className="input-error-text" role="alert">
            {error}
          </span>
        )}
        {!error && helperText && <span className="input-helper-text">{helperText}</span>}
      </div>
    );
  }
);

Input.displayName = 'Input';
