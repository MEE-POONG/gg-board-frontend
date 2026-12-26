import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
};

type Props = {
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  options: SelectOption[];
  name?: string;
  label?: string;
  ariaLabel?: string;
  placeholder?: string;
  icon?: ReactNode;
  variant?: 'rich' | 'field' | 'compact';
  filterActiveValue?: string;
  searchable?: boolean;
  disabled?: boolean;
  className?: string;
  align?: 'left' | 'right';
  matchTriggerWidth?: boolean;
};

export function CustomSelect({
  value,
  defaultValue,
  onChange,
  options,
  name,
  label,
  ariaLabel,
  placeholder = 'เลือกตัวเลือก…',
  icon,
  variant = 'field',
  filterActiveValue,
  searchable,
  disabled = false,
  className = '',
  align = 'left',
  matchTriggerWidth = false,
}: Props) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = useState<string>(() => defaultValue ?? options[0]?.value ?? '');
  const currentValue = isControlled ? value : internalValue;

  useEffect(() => {
    if (!isControlled && defaultValue !== undefined) {
      setInternalValue(defaultValue);
    }
  }, [isControlled, defaultValue]);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showSearch = searchable ?? options.length > 10;
  const current = useMemo(
    () => options.find(o => o.value === currentValue),
    [options, currentValue],
  );
  const isFiltered = filterActiveValue !== undefined && currentValue !== filterActiveValue;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      o => o.label.toLowerCase().includes(q) || (o.description?.toLowerCase().includes(q) ?? false),
    );
  }, [options, query]);

  const portalTarget = useMemo(() => {
    if (typeof document === 'undefined') return null;
    if (!open) return null;
    return (wrapRef.current?.closest('dialog') as HTMLElement | null) ?? document.body;
  }, [open]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vv = window.visualViewport;
    const vw = vv ? vv.width : window.innerWidth;
    const vh = vv ? vv.height : window.innerHeight;
    const vvTop = vv ? vv.offsetTop : 0;
    const vvLeft = vv ? vv.offsetLeft : 0;
    const estHeight = Math.min(320, options.length * 40 + (showSearch ? 52 : 16));
    const spaceBelow = vvTop + vh - rect.bottom - 10;
    const spaceAbove = rect.top - vvTop - 10;
    const flipTop = spaceBelow < estHeight && spaceAbove > spaceBelow;
    const minW = Math.max(rect.width, variant === 'compact' ? 156 : 196);
    const maxW = Math.min(340, vw - 20);
    const width = matchTriggerWidth ? Math.min(rect.width, maxW) : undefined;
    const minWidth = width ?? Math.min(minW, maxW);
    const placementWidth = width ?? minW;
    const left =
      align === 'right'
        ? Math.max(vvLeft + 10, Math.min(vvLeft + vw - 10 - placementWidth, rect.right - placementWidth))
        : Math.max(vvLeft + 10, Math.min(vvLeft + vw - 10 - placementWidth, rect.left));
    const availH = Math.max(120, Math.floor((flipTop ? spaceAbove : spaceBelow) - 8));

    setPlacement(flipTop ? 'top' : 'bottom');
    setMenuStyle(
      flipTop
        ? {
            position: 'fixed',
            left,
            bottom: Math.max(10, window.innerHeight - rect.top + 6),
            width,
            minWidth,
            maxWidth: maxW,
            maxHeight: Math.min(340, availH),
          }
        : {
            position: 'fixed',
            left,
            top: Math.max(vvTop + 10, Math.min(vvTop + vh - 60, rect.bottom + 6)),
            width,
            minWidth,
            maxWidth: maxW,
            maxHeight: Math.min(340, availH),
          },
    );
  }, [align, matchTriggerWidth, options.length, showSearch, variant]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    if (showSearch) {
      requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
    }
  }, [open, updatePosition, showSearch]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus({ preventScroll: true });
      }
    };
    const onScrollOrResize = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) return;
      updatePosition();
    };
    const vv = window.visualViewport;
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    vv?.addEventListener('resize', onScrollOrResize);
    vv?.addEventListener('scroll', onScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      vv?.removeEventListener('resize', onScrollOrResize);
      vv?.removeEventListener('scroll', onScrollOrResize);
    };
  }, [open, updatePosition]);

  const selectValue = (next: string) => {
    if (!isControlled) setInternalValue(next);
    onChange?.(next);
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      ref={wrapRef}
      className={`gg-dropdown gg-select-${variant} ${open ? 'is-open' : ''} ${isFiltered ? 'is-filtered' : ''} ${disabled ? 'is-disabled' : ''} ${className}`}
    >
      {name && <input type="hidden" name={name} value={currentValue} />}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        className="gg-dropdown-trigger"
        aria-label={ariaLabel || label || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setQuery('');
          setOpen(prev => !prev);
        }}
      >
        {icon && (
          <span className="gg-dropdown-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="gg-dropdown-text">
          {variant === 'rich' && label && <small>{label}</small>}
          <strong className={!current ? 'is-placeholder' : ''}>{current?.label ?? placeholder}</strong>
        </span>
        {isFiltered && <i className="gg-dropdown-dot" aria-hidden="true" />}
        <ChevronDown size={variant === 'compact' ? 14 : 16} className="gg-dropdown-chevron" aria-hidden="true" />
      </button>

      {open &&
        portalTarget &&
        createPortal(
          <div
            ref={menuRef}
            className={`gg-dropdown-menu gg-dropdown-portal is-${placement}`}
            style={menuStyle}
            role="listbox"
            aria-label={ariaLabel || label || placeholder}
          >
            {showSearch && (
              <div className="gg-dropdown-search">
                <Search size={14} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  placeholder="ค้นหาตัวเลือก…"
                  onChange={e => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="gg-dropdown-search-clear"
                    aria-label="ล้างคำค้นหา"
                    onClick={() => setQuery('')}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}
            <div className="gg-dropdown-options">
              {filteredOptions.length ? (
                filteredOptions.map(opt => {
                  const active = opt.value === currentValue;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      disabled={opt.disabled}
                      aria-selected={active}
                      className={`gg-dropdown-option ${active ? 'is-active' : ''}`}
                      onClick={() => selectValue(opt.value)}
                    >
                      {opt.icon && (
                        <span className="gg-dropdown-opt-icon" aria-hidden="true">
                          {opt.icon}
                        </span>
                      )}
                      <span className="gg-dropdown-opt-copy">
                        <span className="gg-dropdown-opt-label">{opt.label}</span>
                        {opt.description && <small className="gg-dropdown-opt-desc">{opt.description}</small>}
                      </span>
                      {typeof opt.count === 'number' && <em className="gg-dropdown-opt-count">{opt.count}</em>}
                      {active && <Check size={15} className="gg-dropdown-check" aria-hidden="true" />}
                    </button>
                  );
                })
              ) : (
                <div className="gg-dropdown-empty">ไม่พบตัวเลือกที่ค้นหา</div>
              )}
            </div>
          </div>,
          portalTarget,
        )}
    </div>
  );
}

export default CustomSelect;
