import React from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import RichGameText from './RichGameText';

export { default as RichGameText } from './RichGameText';

export function Screen({ children, className = '', immersive = false }) {
  return (
    <main className={`ui-screen${immersive ? ' ui-screen--immersive' : ''} ${className}`.trim()}>
      <div className="ui-screen__inner">{children}</div>
    </main>
  );
}

export function PageHeader({ eyebrow, title, actions, children }) {
  return (
    <header className="ui-page-header">
      <div className="ui-page-header__copy">
        {eyebrow && <span className="ui-page-header__eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {children}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}

export function Section({ title, description, children, className = '' }) {
  return (
    <section className={`ui-section ${className}`.trim()}>
      {(title || description) && (
        <header className="ui-section__header">
          {title && <h2>{title}</h2>}
          {description && <p><RichGameText>{description}</RichGameText></p>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Button({ variant = 'secondary', icon, children, className = '', ...props }) {
  return (
    <button className={`ui-button ui-button--${variant} ${className}`.trim()} {...props}>
      {children}{icon}
    </button>
  );
}

export function IconButton({ label, children, className = '', ...props }) {
  return (
    <button className={`ui-button ui-button--ghost ui-icon-button ${className}`.trim()} aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}

export function TextField({ label, hint, error, className = '', ...props }) {
  const generatedId = React.useId();
  const id = props.id || generatedId;
  const descriptionId = hint || error ? `${id}-description` : undefined;
  return (
    <label className={`ui-field ${className}`.trim()} htmlFor={id}>
      {label && <span className="ui-field__label">{label}</span>}
      <input {...props} id={id} className="ui-field__control" aria-invalid={error ? true : undefined} aria-describedby={props['aria-describedby'] || descriptionId} />
      {error ? <span id={descriptionId} className="ui-field__error">{error}</span> : hint && <span id={descriptionId} className="ui-field__hint">{hint}</span>}
    </label>
  );
}

export function MenuSelect({ label, options = [], className = '', ...props }) {
  const generatedId = React.useId();
  const id = props.id || generatedId;
  return (
    <label className={`ui-field ${className}`.trim()} htmlFor={id}>
      {label && <span className="ui-field__label">{label}</span>}
      <select id={id} className="ui-field__control ui-menu-select" {...props}>
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function ChoiceGroup({ value, onChange, options, columns = 2, ariaLabel, className = '' }) {
  return (
    <div className={`ui-choice-group ${className}`.trim()} role="group" aria-label={ariaLabel} style={{ '--choice-columns': columns }}>
      {options.map(option => (
        <ChoiceTile
          key={option.value}
          selected={option.value === value}
          label={option.label}
          meta={option.meta}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
        />
      ))}
    </div>
  );
}

export function ChoiceTile({ selected, label, meta, children, ...props }) {
  const detail = meta || children;
  return (
    <button type="button" className={`ui-choice${selected ? ' is-selected' : ''}`} aria-pressed={selected} {...props}>
      <span className="ui-choice__label">{label}</span>
      {detail && <span className="ui-choice__meta">{detail}</span>}
      {selected && <Check className="ui-choice__mark" size={17} aria-hidden="true" />}
    </button>
  );
}

export function StepIndicator({ step, total, label }) {
  return (
    <div className="ui-step-indicator" aria-label={`Schritt ${step} von ${total}`}>
      <span>{step} / {total}{label ? ` · ${label}` : ''}</span>
      <span className="ui-step-indicator__dots" aria-hidden="true">
        {Array.from({ length: total }, (_, index) => (
          <i key={index} className={`ui-step-indicator__dot${index + 1 === step ? ' is-active' : index + 1 < step ? ' is-complete' : ''}`} />
        ))}
      </span>
    </div>
  );
}

export function SegmentedControl({ value, onChange, options, label }) {
  return (
    <div className="ui-segmented" role="group" aria-label={label}>
      {options.map(option => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Dialog({ title, children, actions, onClose, ariaLabel = title }) {
  const dialogRef = React.useRef(null);
  const closeRef = React.useRef(onClose);

  React.useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    const previousFocus = document.activeElement;
    const dialog = dialogRef.current;
    const focusable = () => [...(dialog?.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])];
    focusable()[0]?.focus();
    const handleKeyDown = event => {
      if (event.key === 'Escape' && closeRef.current) {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="ui-dialog-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose?.()}>
      <section ref={dialogRef} className="ui-dialog" role="dialog" aria-modal="true" aria-label={ariaLabel}>
        {onClose && <IconButton label="Schließen" onClick={onClose}><X size={18} /></IconButton>}
        <h2>{title}</h2>
        {children}
        {actions && <footer className="ui-dialog__actions">{actions}</footer>}
      </section>
    </div>
  );
}

export function Popover({ open, anchorRef, children, id, className = '' }) {
  const [position, setPosition] = React.useState({ x: 0, y: 0 });
  React.useLayoutEffect(() => {
    if (!open || !anchorRef?.current) return undefined;
    const update = () => {
      const rect = anchorRef.current.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 32);
      setPosition({
        x: Math.max(16, Math.min(window.innerWidth - width - 16, rect.left)),
        y: Math.max(16, Math.min(window.innerHeight - 180, rect.bottom + 8)),
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, anchorRef]);
  if (!open) return null;
  return createPortal(
    <div id={id} className={`ui-popover ${className}`.trim()} role="tooltip" style={{ '--popover-x': `${position.x}px`, '--popover-y': `${position.y}px` }}>
      {children}
    </div>,
    document.body,
  );
}

export function Tooltip({ text, children }) {
  const anchorRef = React.useRef(null);
  const timerRef = React.useRef(null);
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const reveal = () => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setOpen(true), 180);
  };
  const hide = () => { window.clearTimeout(timerRef.current); setOpen(false); };
  React.useEffect(() => () => window.clearTimeout(timerRef.current), []);
  return (
    <>
      <span ref={anchorRef} className="ui-tooltip-anchor" tabIndex={0} aria-describedby={open ? id : undefined} onMouseEnter={reveal} onMouseLeave={hide} onFocus={reveal} onBlur={hide} onKeyDown={event => event.key === 'Escape' && hide()}>
        {children}
      </span>
      <Popover open={open} anchorRef={anchorRef} id={id}>{typeof text === 'string' ? <RichGameText>{text}</RichGameText> : text}</Popover>
    </>
  );
}

export function Stat({ label, value }) {
  return <div className="ui-stat"><span>{label}</span><strong>{value}</strong></div>;
}

export function Resource({ label, value }) {
  return <span className="ui-resource"><span>{label}</span><strong>{value}</strong></span>;
}

export function StatusBadge({ label, value, tone }) {
  return <span className="ui-status" style={{ '--status-color': tone }}><span>{label}</span>{value && <strong>{value}</strong>}</span>;
}

