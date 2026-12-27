'use client';
/** A pair (or more) of pressed-state buttons for switching a view. Words with icons. */
import Icon from '@/components/ui/Icon';

export default function ViewToggle({ label, value, options, onChange }) {
  return (
    <div className="view-toggle" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="btn" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.icon ? <Icon name={o.icon} size={20} /> : null}
          {o.label}
        </button>
      ))}
    </div>
  );
}
