import React from 'react';
import clsx from 'clsx';
import styles from './Input.module.css';

export const Input = React.forwardRef(({
  label,
  error,
  helperText,
  required = false,
  startIcon,
  endIcon,
  className = '',
  wrapperClassName = '',
  id,
  type = 'text',
  ...props
}, ref) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  return (
    <div className={clsx(styles.group, wrapperClassName)}>
      {label && (
        <label htmlFor={inputId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}

      <div className={styles.inputWrapper}>
        {startIcon && <div className={styles.startIcon}>{startIcon}</div>}
        <input
          ref={ref}
          id={inputId}
          type={type}
          className={clsx(
            styles.input,
            startIcon && styles.withStartIcon,
            endIcon && styles.withEndIcon,
            error && styles.hasError,
            className
          )}
          {...props}
        />
        {endIcon && <div className={styles.endIcon}>{endIcon}</div>}
      </div>

      {error && <span className={styles.errorText}>{error}</span>}
      {!error && helperText && <span className={styles.helperText}>{helperText}</span>}
    </div>
  );
});

Input.displayName = 'Input';
export default Input;
