'use client';
// Add or correct one account, policy, fund or lead. Saving makes a new confirmed revision and a new plan;
// the questions per category come from GET /v1/categories, so the form and the engine agree.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { parseRupeesToPaise, formatAmount } from '@/lib/format';
import { ErrorNotice, Loading } from '@/components/ui/Shell';
import { api } from '@/lib/api';
import { addPerson, assetToForm, blankAsset, changeCategory, formToAsset, livingPeople, removeAsset, upsertAsset } from './asset-model';
import { CATEGORY_ORDER, CLAIMANT_ROLES, MANDATES, REPRESENTATIONS, RELATIONS } from './categories';
import { useApiCategories } from './hooks';
import { personLabel } from './FactValue';

const TRI = ['unknown', 'absent', 'present'];

function TriFact({ name, value, onChange, labels }) {
  const { t } = useI18n();
  return (
    <fieldset className="fieldset">
      <legend>{t(`fact.${name}`)}</legend>
      <div className="seg">
        {TRI.map((s) => (
          <button key={s} type="button" aria-pressed={value.state === s} onClick={() => onChange(s === 'present' ? { state: 'present', value: true } : { state: s })}>
            {labels?.[s] || t(`assets.tri.${s}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function PeoplePick({ facts, chosen, onChange, onAdd }) {
  const { t } = useI18n();
  const [rel, setRel] = useState('');
  const people = livingPeople(facts);
  return (
    <div className="stack" style={{ '--space': '6px' }}>
      {people.map((p) => (
        <label key={p.id} className="choice-inline">
          <input type="checkbox" checked={chosen.includes(p.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, p.id] : chosen.filter((x) => x !== p.id))} />
          {personLabel(facts, p.id, t)}
        </label>
      ))}
      <div className="row">
        <select aria-label={t('assets.add_person')} value={rel} onChange={(e) => setRel(e.target.value)}>
          <option value="">{t('assets.add_person')}</option>
          {RELATIONS.map((r) => (
            <option key={r} value={r}>
              {t(`claims.rel.${r}`)}
            </option>
          ))}
        </select>
        <button type="button" className="btn" disabled={!rel} onClick={() => (onAdd(rel), setRel(''))}>
          {t('common.add')}
        </button>
      </div>
    </div>
  );
}

export default function AssetForm({ assetId, initialCategory }) {
  const { t, pick, locale } = useI18n();
  const { state, dispatch, capabilities } = useCase();
  const router = useRouter();
  const cats = useApiCategories();
  const [facts, setFacts] = useState(state.facts);
  const existing = assetId ? state.facts?.assets?.find((a) => a.id === assetId) : null;
  const [form, setForm] = useState(() => (existing ? assetToForm(existing) : state.facts ? blankAsset(state.facts, CATEGORY_ORDER.includes(initialCategory) ? initialCategory : 'bank_savings') : null));
  const [amountText, setAmountText] = useState(() => (existing?.amount?.state === 'present' && existing.amount.value?.kind === 'exact' ? String(existing.amount.value.paise / 100) : ''));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const cat = useMemo(() => cats?.categories?.find((c) => c.id === form?.category), [cats, form?.category]);
  const institutions = useMemo(() => (capabilities?.releases || []).find((r) => r.release_id === state.releaseId)?.institutions || [], [capabilities, state.releaseId]);
  const forCategory = useMemo(() => institutions.filter((i) => !i.categories || i.categories.includes(form?.category)), [institutions, form?.category]);
  const listedIds = useMemo(() => new Set(forCategory.map((i) => i.id)), [forCategory]);

  if (!state.facts) return <p>{t('claims.detail.no_facts')}</p>;
  if (!cats) return <Loading />;
  if (assetId && !existing) return <p>{t('claims.detail.not_found_body')}</p>;

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setFact = (name, v) => setForm((f) => ({ ...f, [name]: v }));
  const joint = form.holding?.state === 'present' && form.holding.value === 'joint';
  const fields = [...(cat?.facts || []), 'minor_involved'].filter((f) => joint || !(cat?.joint_only_facts || []).includes(f) || f === 'holding');
  const addPersonTo = (field, rel) => {
    const r = addPerson(facts, { relation: rel });
    setFacts(r.facts);
    if (field === 'nomination') setFact('nomination', { state: 'present', value: { nominees: [...(form.nomination.value?.nominees || []), { person_id: r.id }] } });
    else if (field === 'primary_claimant') setFact('primary_claimant', { state: 'present', value: { ...(form.primary_claimant.value || {}), person_id: r.id } });
    else setFact(field, { state: 'present', value: [...(form[field].value || []), r.id] });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let draft = { ...form };
      if (fields.includes('amount')) {
        if (amountText.trim()) {
          const paise = parseRupeesToPaise(amountText);
          if (paise == null) throw Object.assign(new Error(t('assets.amount_invalid')), { message: t('assets.amount_invalid') });
          draft.amount = { state: 'present', value: { kind: 'exact', paise }, estimate: true };
        } else draft.amount = { state: 'unknown' };
      }
      const details = {};
      for (const [k, v] of Object.entries(draft.details || {})) if (v !== '' && v !== undefined && v !== null) details[k] = v;
      draft.details = details;
      const asset = formToAsset(draft);
      asset.details = Object.fromEntries(Object.entries(asset.details).map(([k, v]) => [k, typeof v === 'object' && v?.state ? v : { state: 'present', value: v }]));
      const next = upsertAsset(facts, asset);
      const r = await api('/v1/facts/validate', { method: 'POST', body: { facts: next } });
      dispatch({ type: 'CONFIRM_FACTS', facts: r.facts, note: existing ? `edited ${asset.id}` : `added ${asset.id}` });
      router.push(`/claims/${encodeURIComponent(asset.id)}`);
    } catch (er) {
      setError(er);
      setBusy(false);
    }
  };
  const del = async () => {
    const next = removeAsset(facts, assetId);
    dispatch({ type: 'CONFIRM_FACTS', facts: next, note: `removed ${assetId}` });
    router.push('/home');
  };

  const detailValue = (k) => {
    const v = form.details?.[k];
    return v && typeof v === 'object' && 'state' in v ? (v.state === 'present' ? v.value : '') : (v ?? '');
  };
  const setDetail = (k, v) => setForm((f) => ({ ...f, details: { ...(f.details || {}), [k]: v } }));

  return (
    <form className="stack asset-form" onSubmit={save} noValidate>
      <label>
        {t('assets.category')}
        <select value={form.category} onChange={(e) => setForm((f) => changeCategory(f, e.target.value))} disabled={Boolean(existing)}>
          {cats.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {pick(c.name)}
            </option>
          ))}
        </select>
      </label>
      {cat ? <p className="small muted">{pick(cat.description)}</p> : null}
      {cat && !cat.automated ? <p className="notice small">{pick(cat.tracking_note) || t('assets.tracking_only')}</p> : null}
      <label>
        {t('assets.product')}
        <select value={form.product} onChange={(e) => set({ product: e.target.value })}>
          {(cat?.products || []).map((p) => (
            <option key={p.id} value={p.id}>
              {pick(p.name)}
            </option>
          ))}
        </select>
      </label>
      {cat?.product_required?.includes(form.product) && cat.product_question ? <p className="small notice warn">{pick(cat.product_question)}</p> : null}
      <fieldset className="fieldset">
        <legend>{t('assets.institution')}</legend>
        {forCategory.length ? (
          <div className="choice-list">
            {forCategory.map((i) => (
              <label key={i.id} className="choice">
                <input type="radio" name="inst" checked={form.institution?.id === i.id} onChange={() => set({ institution: { id: i.id, name: pick(i.name) } })} />
                <span>{pick(i.name)}</span>
              </label>
            ))}
            <label className="choice">
              <input type="radio" name="inst" checked={!listedIds.has(form.institution?.id)} onChange={() => set({ institution: { id: 'unknown', name: '' } })} />
              <span>{t('assets.institution_other')}</span>
            </label>
          </div>
        ) : null}
        {!listedIds.has(form.institution?.id) ? (
          <input aria-label={t('assets.institution')} value={form.institution?.name || ''} maxLength={120} onChange={(e) => {
            const name = e.target.value;
            const hit = institutions.find((i) => pick(i.name) === name || i.name.en === name);
            set({ institution: { id: hit ? hit.id : name.trim() ? 'other' : 'unknown', name } });
          }} placeholder={t('assets.institution_hint')} />
        ) : null}
        {!forCategory.length ? <p className="small muted">{t('assets.institution_none_listed')}</p> : null}
      </fieldset>
      <label>
        {t('assets.label')}
        <input value={form.label || ''} maxLength={80} onChange={(e) => set({ label: e.target.value })} placeholder={t('assets.label_hint')} />
      </label>
      <fieldset className="fieldset">
        <legend>{t('assets.lead_status')}</legend>
        <div className="seg">
          {['known', 'confirmed', 'unresolved', 'ruled_out'].map((s) => (
            <button key={s} type="button" aria-pressed={form.lead_status === s} onClick={() => set({ lead_status: s })}>
              {t(`claims.lead.${s}`)}
            </button>
          ))}
        </div>
      </fieldset>

      {fields.map((f) => {
        const v = form[f] || { state: 'unknown' };
        if (f === 'holding')
          return (
            <fieldset key={f} className="fieldset">
              <legend>{t('fact.holding')}</legend>
              <div className="seg">
                {['unknown', 'sole', 'joint'].map((h) => (
                  <button key={h} type="button" aria-pressed={h === 'unknown' ? v.state !== 'present' : v.value === h} onClick={() => setFact('holding', h === 'unknown' ? { state: 'unknown' } : { state: 'present', value: h })}>
                    {h === 'unknown' ? t('assets.tri.unknown') : t(`claims.fv.holding.${h}`)}
                  </button>
                ))}
              </div>
            </fieldset>
          );
        if (f === 'joint_holders' || f === 'surviving_holders')
          return (
            <fieldset key={f} className="fieldset">
              <legend>{t(`fact.${f}`)}</legend>
              <PeoplePick facts={facts} chosen={v.state === 'present' ? v.value : []} onChange={(ids) => setFact(f, ids.length ? { state: 'present', value: ids } : { state: 'unknown' })} onAdd={(rel) => addPersonTo(f, rel)} />
            </fieldset>
          );
        if (f === 'nomination')
          return (
            <fieldset key={f} className="fieldset">
              <legend>{t('fact.nomination')}</legend>
              <div className="seg">
                {TRI.map((s) => (
                  <button key={s} type="button" aria-pressed={v.state === s} onClick={() => setFact('nomination', s === 'present' ? { state: 'present', value: { nominees: v.value?.nominees || [] } } : { state: s })}>
                    {s === 'absent' ? t('claims.fv.no_nominee') : t(`assets.tri.${s}`)}
                  </button>
                ))}
              </div>
              {v.state === 'present' ? (
                <PeoplePick facts={facts} chosen={(v.value?.nominees || []).map((n) => n.person_id)} onChange={(ids) => setFact('nomination', { state: 'present', value: { nominees: ids.map((person_id) => ({ person_id })) } })} onAdd={(rel) => addPersonTo('nomination', rel)} />
              ) : null}
            </fieldset>
          );
        if (f === 'primary_claimant')
          return (
            <fieldset key={f} className="fieldset">
              <legend>{t('fact.primary_claimant')}</legend>
              <p className="small muted">{t('assets.claimant_help')}</p>
              <select value={v.value?.person_id || ''} onChange={(e) => setFact(f, e.target.value ? { state: 'present', value: { ...(v.value || {}), person_id: e.target.value } } : { state: 'unknown' })} aria-label={t('fact.primary_claimant')}>
                <option value="">{t('assets.tri.unknown')}</option>
                {livingPeople(facts).map((p) => (
                  <option key={p.id} value={p.id}>
                    {personLabel(facts, p.id, t)}
                  </option>
                ))}
              </select>
              {v.state === 'present' ? (
                <select value={v.value?.role || ''} onChange={(e) => setFact(f, { state: 'present', value: { ...v.value, role: e.target.value || undefined } })} aria-label={t('assets.role')}>
                  <option value="">{t('assets.role_unknown')}</option>
                  {CLAIMANT_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {t(`claims.opt.role.${r}`)}
                    </option>
                  ))}
                </select>
              ) : null}
            </fieldset>
          );
        if (f === 'operating_mandate' || f === 'representation') {
          const opts = f === 'operating_mandate' ? MANDATES : REPRESENTATIONS;
          const ns = f === 'operating_mandate' ? 'claims.opt.mandate' : 'claims.opt.repr';
          return (
            <label key={f}>
              {t(`fact.${f}`)}
              <select value={v.state === 'present' ? v.value : v.state === 'absent' ? '__none' : ''} onChange={(e) => setFact(f, !e.target.value ? { state: 'unknown' } : e.target.value === '__none' ? { state: 'absent' } : { state: 'present', value: e.target.value })}>
                <option value="">{t('assets.tri.unknown')}</option>
                {f === 'representation' ? <option value="__none">{t('intake.g.repr_none')}</option> : null}
                {opts.map((o) => (
                  <option key={o} value={o}>
                    {t(`${ns}.${o}`)}
                  </option>
                ))}
              </select>
            </label>
          );
        }
        if (f === 'amount')
          return (
            <label key={f}>
              {t('fact.amount')}
              <input inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder={t('intake.g.amount_hint')} />
              <span className="small muted" style={{ fontWeight: 400 }}>
                {amountText && parseRupeesToPaise(amountText) != null ? formatAmount({ kind: 'exact', paise: parseRupeesToPaise(amountText) }, locale) : t('assets.amount_help')}
              </span>
            </label>
          );
        if (f === 'maturity_date')
          return (
            <label key={f}>
              {t('fact.maturity_date')}
              <input type="date" value={v.state === 'present' ? v.value : ''} onChange={(e) => setFact(f, e.target.value ? { state: 'present', value: e.target.value } : { state: 'unknown' })} />
            </label>
          );
        return <TriFact key={f} name={f} value={v} onChange={(nv) => setFact(f, nv)} />;
      })}

      {cat && Object.keys(cat.details).length ? (
        <fieldset className="fieldset stack">
          <legend>{t('assets.details')}</legend>
          {Object.entries(cat.details).map(([k, spec]) => (
            <label key={k}>
              {pick(spec.label)}
              <span className="small muted" style={{ display: 'block', fontWeight: 400 }}>
                {pick(spec.question?.user)}
              </span>
              {spec.type === 'enum' ? (
                <select value={detailValue(k)} onChange={(e) => setDetail(k, e.target.value)}>
                  <option value="">{t('assets.tri.unknown')}</option>
                  {Object.entries(spec.values).map(([vk, vl]) => (
                    <option key={vk} value={vk}>
                      {pick(vl)}
                    </option>
                  ))}
                </select>
              ) : spec.type === 'bool' ? (
                <select value={detailValue(k) === '' ? '' : String(detailValue(k))} onChange={(e) => setDetail(k, e.target.value === '' ? '' : e.target.value === 'true')}>
                  <option value="">{t('assets.tri.unknown')}</option>
                  <option value="true">{t('common.yes')}</option>
                  <option value="false">{t('common.no')}</option>
                </select>
              ) : spec.type === 'date' ? (
                <input type="date" value={detailValue(k)} onChange={(e) => setDetail(k, e.target.value)} />
              ) : spec.type === 'text_list' ? (
                <textarea rows={3} value={(detailValue(k) || []).join('\n')} onChange={(e) => setDetail(k, e.target.value.split('\n').filter(Boolean).slice(0, 10))} />
              ) : spec.type === 'ref' ? null : (
                <input value={detailValue(k)} maxLength={300} onChange={(e) => setDetail(k, e.target.value)} />
              )}
            </label>
          ))}
        </fieldset>
      ) : null}

      {cat?.link_targets?.length ? (
        <label>
          {t('assets.link_to')}
          <select value={form.linked_asset_id || ''} onChange={(e) => set({ linked_asset_id: e.target.value || undefined })}>
            <option value="">{t('assets.link_none')}</option>
            {facts.assets
              .filter((a) => cat.link_targets.includes(a.category) && a.id !== form.id)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.institution?.name || a.id} · {t(`product.${a.product}`)}
                </option>
              ))}
          </select>
          <span className="small muted" style={{ fontWeight: 400 }}>
            {t('assets.link_help')}
          </span>
        </label>
      ) : null}
      {cat?.official_service ? (
        <p className="notice small">
          {pick(cat.official_service.name)}: <a href={cat.official_service.information_url} target="_blank" rel="noopener noreferrer">{t('assets.official_info')}</a>. {t('assets.official_note')}
        </p>
      ) : null}

      <p className="small muted">{t('assets.privacy')}</p>
      <ErrorNotice error={error} />
      <div className="row">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? t('intake.review.making_plan') : t('assets.save')}
        </button>
        <button type="button" className="btn ghost" onClick={() => router.back()}>
          {t('common.cancel')}
        </button>
      </div>
      {existing ? (
        <div className="stack">
          {!confirmDelete ? (
            <button type="button" className="btn ghost" onClick={() => setConfirmDelete(true)}>
              {t('assets.remove')}
            </button>
          ) : (
            <div className="notice warn stack">
              <p style={{ margin: 0 }}>{t('assets.remove_body')}</p>
              <div className="row">
                <button type="button" className="btn danger" onClick={del}>
                  {t('assets.remove_confirm')}
                </button>
                <button type="button" className="btn ghost" onClick={() => setConfirmDelete(false)}>
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </form>
  );
}
