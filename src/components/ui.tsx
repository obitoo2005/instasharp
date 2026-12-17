import type { CSSProperties, ReactNode } from 'react';
import { Check, ChevronRight, Info } from 'lucide-react';
import { routeHref } from '../lib/router';

export type BadgeTone = 'default' | 'measured' | 'estimate' | 'local';
export type ChipTone = 'default' | 'gold' | 'success' | 'warn' | 'danger' | 'muted';
export type NoteTone = 'default' | 'gold' | 'warn' | 'danger' | 'success';

export function Badge({ tone = 'default', children, title }: { tone?: BadgeTone; children: ReactNode; title?: string }) {
  return (
    <span className={`badge${tone === 'default' ? '' : ` badge--${tone}`}`} title={title}>
      {children}
    </span>
  );
}

export function Chip({
  tone = 'default',
  icon,
  children,
  title,
}: {
  tone?: ChipTone;
  icon?: ReactNode;
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={`chip${tone === 'default' ? '' : ` chip--${tone}`}`} title={title}>
      {icon}
      {children}
    </span>
  );
}

export function Note({
  tone = 'default',
  icon,
  children,
  style,
}: {
  tone?: NoteTone;
  icon?: ReactNode;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div className={`note${tone === 'default' ? '' : ` note--${tone}`}`} style={style}>
      {icon}
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  );
}

export function InfoStrip({ icon = <Info size={15} />, children }: { icon?: ReactNode; children: ReactNode }) {
  return (
    <div className="info-strip">
      {icon}
      <div>{children}</div>
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  block = false,
}: {
  value: T;
  options: Array<{ value: T; label: ReactNode; title?: string; disabled?: boolean }>;
  onChange: (value: T) => void;
  label: string;
  block?: boolean;
}) {
  return (
    <div className={`segmented${block ? ' segmented--block' : ''}`} role="group" aria-label={label}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            className={`segmented__btn${active ? ' is-active' : ''}`}
            aria-pressed={active}
            disabled={option.disabled}
            title={option.title}
            onClick={() => {
              if (!active && !option.disabled) onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  describedBy,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      className="switch"
      onClick={() => onChange(!checked)}
    />
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  action,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field${className ? ` ${className}` : ''}`}>
      <div className="field__label">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : <span>{label}</span>}
        {action}
      </div>
      {children}
      {hint ? <div className="field__hint">{hint}</div> : null}
    </div>
  );
}

export function Range({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  describedBy,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label: string;
  describedBy?: string;
}) {
  const percent = max > min ? ((value - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      className="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      aria-describedby={describedBy}
      onChange={(event) => onChange(Number(event.target.value))}
      style={{ '--range-progress': `${percent}%` } as CSSProperties}
    />
  );
}

export function Metric({
  label,
  value,
  sub,
  icon,
  wide,
  title,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  icon?: ReactNode;
  wide?: boolean;
  title?: string;
}) {
  return (
    <div className={`metric${wide ? ' metric--wide' : ''}`} title={title}>
      <div className="metric__label">
        {icon}
        {label}
      </div>
      <div className="metric__value">{value}</div>
      {sub ? <div className="metric__sub">{sub}</div> : null}
    </div>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const clamped = Math.max(0, Math.min(1, value));
  return (
    <div
      className="meter"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
    >
      <div className="meter__fill" style={{ width: `${Math.max(clamped > 0 ? 4 : 0, clamped * 100)}%` }} />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  href,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  href?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty__icon" aria-hidden="true">
        {icon}
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {actionLabel && onAction ? (
        <button type="button" className="btn btn--primary" onClick={onAction}>
          {actionLabel}
        </button>
      ) : actionLabel && href ? (
        <a className="btn btn--primary" href={href} style={{ textDecoration: 'none' }}>
          {actionLabel}
        </a>
      ) : null}
      {children}
    </div>
  );
}

const FLOW: Array<{ route: 'upload' | 'analyze' | 'optimize' | 'compare' | 'export'; label: string }> = [
  { route: 'upload', label: 'Source' },
  { route: 'analyze', label: 'Analyze' },
  { route: 'optimize', label: 'Optimize' },
  { route: 'compare', label: 'Compare' },
  { route: 'export', label: 'Export' },
];

export function FlowSteps({
  current,
  hasSource,
  hasOutput,
}: {
  current: number;
  hasSource: boolean;
  hasOutput: boolean;
}) {
  return (
    <nav className="steps" aria-label="Studio workflow">
      {FLOW.map((step, index) => {
        const enabled = index === 0 || (index <= 2 ? hasSource : hasOutput);
        const isActive = index === current;
        const isDone = index < current;
        return (
          <span key={step.route} className="step-group" style={{ display: 'inline-flex', alignItems: 'center' }}>
            <a
              href={routeHref(step.route)}
              className={`step${isActive ? ' is-active' : ''}${isDone ? ' is-done' : ''}`}
              aria-current={isActive ? 'step' : undefined}
              aria-disabled={!enabled}
              tabIndex={enabled ? 0 : -1}
              style={enabled ? { textDecoration: 'none' } : { pointerEvents: 'none' }}
              onClick={(event) => {
                if (!enabled) event.preventDefault();
              }}
            >
              <span className="step__num" aria-hidden="true">
                {isDone ? <Check size={12} /> : index + 1}
              </span>
              {step.label}
            </a>
            {index < FLOW.length - 1 ? <span className="step__line" aria-hidden="true" /> : null}
          </span>
        );
      })}
    </nav>
  );
}

export function ChevronLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text-link" href={href}>
      {children}
      <ChevronRight size={13} aria-hidden="true" />
    </a>
  );
}
