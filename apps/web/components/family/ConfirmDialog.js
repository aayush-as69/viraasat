'use client';
// Accessible confirmation built on the native <dialog>: focus is trapped, Escape cancels, focus returns afterwards.
import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import './family.css';

export default function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, danger = false, busy = false, onConfirm, onCancel, requireAck, ackLabel }) {
  const { t } = useI18n();
  const ref = useRef(null);
  const titleId = useId();
  const [ack, setAck] = useState(false);
  const lastFocus = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      lastFocus.current = document.activeElement;
      setAck(false);
      if (typeof d.showModal === 'function') d.showModal();
      else d.setAttribute('open', '');
    } else if (!open && d.open) {
      d.close();
      if (lastFocus.current?.focus) lastFocus.current.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="v-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel?.();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <div className="stack">{children}</div>
      {requireAck ? (
        <label className="v-check">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
          <span>{ackLabel}</span>
        </label>
      ) : null}
      <div className="row v-dialog-actions">
        <button type="button" className="btn" onClick={() => onCancel?.()} disabled={busy}>
          {cancelLabel || t('common.cancel')}
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'danger' : 'primary'}`}
          onClick={() => onConfirm?.()}
          disabled={busy || (requireAck && !ack)}
          aria-busy={busy || undefined}
        >
          {busy ? t('common.loading') : confirmLabel || t('common.confirm')}
        </button>
      </div>
    </dialog>
  );
}
