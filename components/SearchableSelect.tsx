import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ChevronDown, XCircle } from 'lucide-react';
import styles from './SearchableSelect.module.css';

interface SearchableSelectProps {
  options: { value: string; label: string; searchTerms?: string }[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  label?: string;
  autoFocus?: boolean;
  disableSort?: boolean;
  id?: string;
}

const SearchableSelect: React.FC<SearchableSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Seleccionar...',
  disabled = false,
  label,
  autoFocus = false,
  disableSort = false,
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const [isMobileMode, setIsMobileMode] = useState(false);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const processedOptions = useMemo(() => {
    if (disableSort) return options;
    return [...options].sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  }, [options, disableSort]);

  const selectedOption = useMemo(
    () => processedOptions.find(option => option.value === value),
    [processedOptions, value]
  );

  const displayValue = isTyping ? searchTerm : (selectedOption ? selectedOption.label : '');

  useEffect(() => {
    const checkMobile = () => setIsMobileMode(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (autoFocus && inputRef.current && !disabled) {
      const timer = setTimeout(() => inputRef.current?.focus(), 100);
      return () => clearTimeout(timer);
    }
  }, [autoFocus, disabled]);

  const filteredOptions = useMemo(() => {
    const query = isTyping ? searchTerm.toLowerCase() : '';
    return processedOptions.filter(option =>
      option.label.toLowerCase().includes(query) ||
      (option.searchTerms && option.searchTerms.toLowerCase().includes(query))
    );
  }, [processedOptions, searchTerm, isTyping]);

  const updateDropdownPosition = useCallback(() => {
    if (!isOpen || isMobileMode || !wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const dropdownHeight = 280;
    const openUpwards = spaceBelow < 200 && spaceAbove > spaceBelow;

    setDropdownStyle({
      position: 'fixed',
      left: `${rect.left}px`,
      width: `${rect.width}px`,
      top: openUpwards ? 'auto' : `${rect.bottom + 4}px`,
      bottom: openUpwards ? `${window.innerHeight - rect.top + 4}px` : 'auto',
      maxHeight: `${dropdownHeight}px`,
      zIndex: 9999,
    });
  }, [isOpen, isMobileMode]);

  useEffect(() => {
    if (isOpen) {
      updateDropdownPosition();
      window.addEventListener('scroll', updateDropdownPosition, true);
      window.addEventListener('resize', updateDropdownPosition);
    }
    return () => {
      window.removeEventListener('scroll', updateDropdownPosition, true);
      window.removeEventListener('resize', updateDropdownPosition);
    };
  }, [isOpen, updateDropdownPosition]);

  const handleSelect = (optionValue: string) => {
    onChange(optionValue);
    setIsOpen(false);
    setIsTyping(false);
    setSearchTerm('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') setIsOpen(true);
      return;
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex(prev => (prev < filteredOptions.length - 1 ? prev + 1 : prev));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex(prev => (prev > 0 ? prev - 1 : 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
          handleSelect(filteredOptions[highlightedIndex].value);
        } else if (!isTyping && !value) {
          setIsOpen(false);
        }
        break;
      case 'Escape':
      case 'Tab':
        setIsOpen(false);
        setIsTyping(false);
        break;
    }
  };

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      {label && <label htmlFor={id} className={styles.label}>{label}</label>}
      <div className={styles.inputWrap}>
        <input
          id={id}
          ref={inputRef}
          type="text"
          className={styles.input}
          value={displayValue}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setIsTyping(true);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (!disabled) {
              setIsOpen(true);
              if (!isMobileMode && inputRef.current) inputRef.current.select();
            }
          }}
          onBlur={(e) => {
            if (!isMobileMode && !wrapperRef.current?.contains(e.relatedTarget as Node)) {
              setIsOpen(false);
              setIsTyping(false);
              setSearchTerm('');
            }
          }}
          onClick={() => { if (!disabled && !isOpen) setIsOpen(true); }}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={isMobileMode}
        />

        {value && !disabled && (
          <button
            type="button"
            className={styles.clearBtn}
            aria-label="Limpiar selección"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
              setSearchTerm('');
              setIsTyping(false);
              inputRef.current?.focus();
            }}
          >
            <XCircle size={15} />
          </button>
        )}

        <span className={`${styles.chevron} ${isOpen ? styles.chevronOpen : ''}`}>
          <ChevronDown size={16} />
        </span>
      </div>

      {isOpen && !disabled && createPortal(
        isMobileMode ? (
          <div className={styles.mobileSheet}>
            <div className={styles.mobileHeader}>
              <button type="button" className={styles.mobileBack} onClick={() => setIsOpen(false)} aria-label="Cerrar">
                <ArrowLeft size={20} />
              </button>
              <input
                type="text"
                autoFocus
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setIsTyping(true); }}
                placeholder="Buscar..."
                className={styles.mobileSearch}
              />
            </div>
            <div className={styles.mobileList}>
              {filteredOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => handleSelect(opt.value)}
                  className={`${styles.mobileOption} ${opt.value === value ? styles.mobileOptionSelected : ''}`}
                >
                  {opt.label}
                </button>
              ))}
              {filteredOptions.length === 0 && <div className={styles.empty}>Sin resultados</div>}
            </div>
          </div>
        ) : (
          <div className={styles.dropdown} style={dropdownStyle}>
            <ul className={styles.list}>
              {filteredOptions.length > 0 ? filteredOptions.map((opt, idx) => (
                <li
                  key={opt.value}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleSelect(opt.value)}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`${styles.option} ${idx === highlightedIndex ? styles.optionHighlighted : ''} ${opt.value === value ? styles.optionSelected : ''}`}
                >
                  {opt.label}
                </li>
              )) : <li className={styles.empty}>Sin resultados</li>}
            </ul>
          </div>
        ),
        document.body
      )}

      {isOpen && !isMobileMode && (
        <div className={styles.backdrop} onClick={() => { setIsOpen(false); setIsTyping(false); }} />
      )}
    </div>
  );
};

export default SearchableSelect;
