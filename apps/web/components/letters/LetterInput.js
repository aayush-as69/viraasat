'use client';
// Step 1: get the letter's text. Paste or type it, read a PDF's text on this device, or — only with a
// separate permission — read a photo or scan on Viraasat's server. Nothing is stored until the person confirms.
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import Icon from '@/components/ui/Icon';
import { ErrorNotice } from '@/components/ui/Shell';
import { normaliseText } from './letter-logic';
import { extractPdfText } from './pdf-text';

const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export default function LetterInput({ initialText = '', onNext }) {
  const { t } = useI18n();
  const { capabilities, refreshCapabilities, online } = useCase();
  const [mode, setMode] = useState('paste');
  const [text, setText] = useState(initialText);
  const [origin, setOrigin] = useState('typed');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState(null);
  const [image, setImage] = useState(null); // File kept in memory only, until read or cleared
  const fileRef = useRef(null);
  const camRef = useRef(null);
  const maxBytes = capabilities?.limits?.max_upload_bytes || 10 * 1024 * 1024;
  const maxPages = capabilities?.limits?.max_pdf_pages || 20;
  const docConsent = Boolean(capabilities?.consents?.includes('document_processing'));
  const ocr = capabilities?.providers?.ocr_server;
  const ocrReady = ocr?.state === 'ready';

  async function onFile(file) {
    setError(null);
    setStatus('');
    setImage(null);
    if (!file) return;
    if (file.size > maxBytes) {
      setError({ code: 'local', message: t('letters.in.too_big') });
      return;
    }
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
      setBusy(true);
      setStatus(t('letters.in.reading_pdf'));
      try {
        const out = await extractPdfText(await file.arrayBuffer(), { maxPages });
        const clean = normaliseText(out.text);
        if (!clean) {
          setStatus(t('letters.in.pdf_no_text'));
        } else {
          setText(clean);
          setOrigin('pdf_local');
          setMode('paste');
          setStatus(out.truncated ? t('letters.in.pdf_truncated', { read: out.read, pages: out.pages }) : t('letters.in.pdf_done', { pages: out.read }));
        }
      } catch {
        setError({ code: 'local', message: t('letters.in.pdf_failed') });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (IMAGE_TYPES.includes(file.type)) {
      setImage(file);
      setStatus(t('letters.in.image_ready'));
      return;
    }
    setError({ code: 'local', message: t('letters.in.bad_type') });
  }

  async function allowProcessing() {
    setBusy(true);
    setError(null);
    try {
      await api('/v1/consents', { method: 'POST', body: { kind: 'document_processing', granted: true } });
      await refreshCapabilities();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  async function readImageOnServer() {
    if (!image) return;
    setBusy(true);
    setError(null);
    setStatus(t('letters.in.reading_image'));
    try {
      const form = new FormData();
      form.append('file', image, 'letter');
      const out = await api('/v1/documents/extract-text', { method: 'POST', form, timeoutMs: 60000 });
      const clean = normaliseText(out.text);
      setImage(null);
      if (fileRef.current) fileRef.current.value = '';
      if (camRef.current) camRef.current.value = '';
      if (!clean) setStatus(t('letters.in.image_no_text'));
      else {
        setText(clean);
        setOrigin('ocr_server');
        setMode('paste');
        setStatus(t('letters.in.image_done'));
      }
    } catch (e) {
      setStatus('');
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  const tooShort = normaliseText(text).length < 10;

  return (
    <section className="card stack" aria-labelledby="li-title">
      <h2 id="li-title">{t('letters.in.title')}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{t('letters.in.lead')}</p>

      <div className="letters-tabs" role="tablist" aria-label={t('letters.in.how')}>
        {['paste', 'file'].map((m) => (
          <button key={m} type="button" role="tab" id={`tab-${m}`} aria-controls={`panel-${m}`} aria-selected={mode === m} className="letters-tab" onClick={() => setMode(m)}>
            <Icon name={m === 'paste' ? 'write' : 'document'} /> {t(`letters.in.mode_${m}`)}
          </button>
        ))}
      </div>

      {mode === 'paste' ? (
        <div id="panel-paste" role="tabpanel" aria-labelledby="tab-paste" className="field">
          <label htmlFor="letter-text">{t('letters.in.text_label')}</label>
          <textarea
            id="letter-text"
            rows={10}
            maxLength={12000}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (origin !== 'typed' && !e.target.value) setOrigin('typed');
            }}
            aria-describedby="letter-text-hint"
            spellCheck={false}
          />
          <p id="letter-text-hint" className="hint">{t('letters.in.text_hint')}</p>
        </div>
      ) : (
        <div id="panel-file" role="tabpanel" aria-labelledby="tab-file" className="stack">
          <div className="field">
            <label htmlFor="letter-file">{t('letters.in.file_label')}</label>
            <input
              ref={fileRef}
              id="letter-file"
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => onFile(e.target.files?.[0])}
              className="letters-file"
              disabled={busy}
            />
            <p className="hint">{t('letters.in.file_hint')}</p>
          </div>
          <div className="field">
            <label htmlFor="letter-camera">{t('letters.in.camera_label')}</label>
            <input ref={camRef} id="letter-camera" type="file" accept="image/*" capture="environment" onChange={(e) => onFile(e.target.files?.[0])} className="letters-file" disabled={busy} />
          </div>

          {image ? (
            <div className="card quiet stack" aria-live="polite">
              <p style={{ margin: 0 }}><strong>{t('letters.in.image_title')}</strong></p>
              <p className="small" style={{ margin: 0 }}>{t('letters.in.image_explain')}</p>
              {!ocrReady ? (
                <p className="notice warn small" style={{ margin: 0 }}>{t('letters.in.ocr_missing')}</p>
              ) : !docConsent ? (
                <>
                  <p className="small" style={{ margin: 0 }}>{t('letters.in.consent_body')}</p>
                  <div className="row">
                    <button type="button" className="btn" onClick={allowProcessing} disabled={busy || !online}>
                      {t('letters.in.consent_allow')}
                    </button>
                    <button type="button" className="btn ghost" onClick={() => { setImage(null); setMode('paste'); }}>
                      {t('letters.in.type_instead')}
                    </button>
                  </div>
                </>
              ) : (
                <div className="row">
                  <button type="button" className="btn primary" onClick={readImageOnServer} disabled={busy || !online}>
                    {t('letters.in.read_image')}
                  </button>
                  <button type="button" className="btn ghost" onClick={() => { setImage(null); setMode('paste'); }}>
                    {t('letters.in.type_instead')}
                  </button>
                </div>
              )}
              <p className="small muted" style={{ margin: 0 }}>{t('letters.in.ocr_note')}</p>
            </div>
          ) : null}
          <p className="small muted">{t('letters.in.manual_path')}</p>
        </div>
      )}

      <p role="status" aria-live="polite" className="small">{status}</p>
      <ErrorNotice error={error && error.code !== 'local' ? error : null} />
      {error?.code === 'local' ? <p className="error-text small" role="alert">{error.message}</p> : null}

      <div className="row">
        <button type="button" className="btn primary" disabled={tooShort || busy} onClick={() => onNext({ text: normaliseText(text), origin })}>
          {t('letters.in.next')} <Icon name="arrow" />
        </button>
        {tooShort ? <span className="small muted">{t('letters.in.need_text')}</span> : null}
      </div>
    </section>
  );
}
