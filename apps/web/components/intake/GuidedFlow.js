'use client';
// Guided questions, one at a time. The step lives in the URL so the phone's Back button works.
// No names are asked: people are chosen by relationship. Every question has "I'm not sure".
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useI18n } from '@/lib/i18n';
import { useCase } from '@/lib/store';
import { api } from '@/lib/api';
import { canSpeak, speak, stopSpeaking } from '@/lib/speech';
import { useMounted } from '@/lib/use-mounted';
import Icon from '@/components/ui/Icon';
import { ErrorNotice } from '@/components/ui/Shell';
import * as G from '@/lib/guided-flow';
import { amountFact, buildGuidedFacts } from '@/lib/facts-builder';

const YNU = ['yes', 'no', 'unsure'];

function Choice({ pressed, onClick, children, sub, icon }) {
  return (
    <button type="button" className="choice iq-answer" aria-pressed={pressed} onClick={onClick}>
      {icon ? <Icon name={icon} size={26} /> : null}
      <span>
        {children}
        {sub ? <span className="iq-sub">{sub}</span> : null}
      </span>
      <span className="iq-tick" aria-hidden="true">
        {pressed ? '✓' : ''}
      </span>
    </button>
  );
}

export default function GuidedFlow() {
  const { t, pick, info } = useI18n();
  const mounted = useMounted();
  const { state, dispatch } = useCase();
  const router = useRouter();
  const params = useSearchParams();
  const answers = state.intake.guided?.answers?.people ? state.intake.guided.answers : G.emptyAnswers();
  const returnTo = params.get('return') || undefined;
  const rawStep = params.get('step');
  const step = rawStep && (G.isKnownStep(answers, rawStep) || rawStep === 'finish') ? rawStep : G.firstUnanswered(answers) === 'finish' && rawStep !== 'finish' ? 'accounts' : G.firstUnanswered(answers);
  const { assetId, question } = G.parseStep(step);
  const asset = assetId ? G.getAsset(answers, assetId) : null;
  const kind = asset ? G.kindOf(asset.kind) : null;
  const heading = useRef(null);
  const [multi, setMulti] = useState([]);
  const [text, setText] = useState('');
  const [addRel, setAddRel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [speaking, setSpeaking] = useState(false);
  const [showMore, setShowMore] = useState(false);

  useEffect(() => {
    heading.current?.focus();
    setMulti(Array.isArray(G.answerOf(answers, step)) ? G.answerOf(answers, step) : []);
    setText('');
    setAddRel('');
    stopSpeaking();
    setSpeaking(false);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = (next) => dispatch({ type: 'INTAKE', patch: { method: 'guided', guided: { ...(state.intake.guided || {}), answers: next } } });
  const go = (s) => router.push(`/intake/guided?step=${encodeURIComponent(s)}${returnTo && s !== returnTo ? `&return=${encodeURIComponent(returnTo)}` : ''}`);
  const answer = (value) => {
    const next = G.setAnswer(answers, step, value);
    save(next);
    go(G.nextStep(next, step, { returnTo }));
  };
  const back = () => {
    const p = G.prevStep(answers, step);
    if (p) go(p);
    else router.push('/start');
  };
  const people = G.livingPeople(answers);
  const rel = (r) => t(`intake.g.rel.${r}`);
  const personLabel = (p) => (p.id === 'p_user' ? t('intake.g.rel.self') : rel(p.relation));
  const assetLabel = (a) => {
    const k = G.kindOf(a.kind);
    const inst = a.institution?.name ? ` · ${a.institution.name}` : '';
    return `${k ? t(`intake.g.kind.${k.id}`) : t('intake.g.kind.other')}${inst}`;
  };
  const addPersonHere = () => {
    if (!addRel) return;
    const { answers: next, id } = G.addPerson(answers, addRel);
    save(next);
    setMulti((m) => [...m, id]);
    setAddRel('');
  };
  const instList = useMemo(() => {
    if (!kind) return [];
    if (['bank_savings', 'deposit'].includes(kind.category)) return G.INSTITUTIONS[state.mode === 'sample' ? 'sample' : 'named'];
    return G.INSTITUTIONS[kind.category] || [];
  }, [kind, state.mode]);

  const finish = async () => {
    setBusy(true);
    setError(null);
    try {
      const raw = buildGuidedFacts(answers);
      const revision = (state.factsHistory.at(-1)?.revision || 0) + 1;
      const r = await api('/v1/facts/validate', { method: 'POST', body: { facts: { ...raw, schema: 'viraasat.facts/1', revision, deceased_id: answers.deceasedId } } });
      dispatch({ type: 'CONFIRM_FACTS', facts: r.facts, note: 'confirmed from guided questions' });
      router.push('/home');
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  const qKey = question === 'add' ? 'kind' : question;
  const qText = t(`intake.g.q.${qKey}`, { what: asset ? assetLabel(asset) : '', who: rel(G.deceasedRelation(answers) || 'other') });
  const help = t(`intake.g.help.${qKey}`);
  const hasHelp = help !== `intake.g.help.${qKey}`;
  const prog = G.progress(answers, step);

  let body = null;
  if (step === 'finish') {
    body = (
      <div className="stack">
        <p>{G.readyToReview(answers) ? t('intake.g.finish_ready') : t('intake.g.finish_not_ready')}</p>
        <ErrorNotice error={error} />
        <button type="button" className="btn primary" onClick={finish} disabled={!G.readyToReview(answers) || busy}>
          {busy ? t('intake.review.making_plan') : t('intake.g.finish')}
        </button>
      </div>
    );
  } else if (question === 'deceased') {
    body = (
      <ul className="iq-answers two">
        {G.RELATIONS.map((r) => (
          <li key={r}>
            <Choice pressed={G.deceasedRelation(answers) === r} onClick={() => answer(r)}>
              {rel(r)}
            </Choice>
          </li>
        ))}
      </ul>
    );
  } else if (question === 'add' || question === 'kind') {
    const list = G.KINDS.filter((k) => k.primary || showMore);
    body = (
      <>
        <ul className="iq-answers two">
          {list.map((k) => (
            <li key={k.id}>
              <Choice
                icon={k.icon}
                pressed={asset?.kind === k.id}
                sub={t(`intake.g.kind_hint.${k.id}`)}
                onClick={() => {
                  if (question === 'add') {
                    const { answers: next, id } = G.addAsset(answers, k.id);
                    save(next);
                    go(G.nextStep(next, `${id}.kind`, { returnTo }));
                  } else answer(k.id);
                }}
              >
                {t(`intake.g.kind.${k.id}`)}
              </Choice>
            </li>
          ))}
        </ul>
        {!showMore ? (
          <button type="button" className="btn ghost iq-continue" onClick={() => setShowMore(true)}>
            {t('intake.g.more_kinds')}
          </button>
        ) : null}
      </>
    );
  } else if (question === 'institution') {
    body = (
      <>
        <ul className="iq-answers">
          {instList.map((i) => (
            <li key={i.id}>
              <Choice pressed={asset?.institution?.id === i.id} onClick={() => answer({ id: i.id, name: i.name })}>
                {i.name}
              </Choice>
            </li>
          ))}
        </ul>
        <form
          className="iq-inline-form stack"
          onSubmit={(e) => {
            e.preventDefault();
            const v = text.trim().slice(0, 80);
            if (v) answer({ id: 'other', name: v });
          }}
        >
          <label htmlFor="inst-other">{t('intake.g.inst_other')}</label>
          <div className="row">
            <input id="inst-other" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('intake.g.inst_other_hint')} />
            <button className="btn" type="submit" disabled={!text.trim()}>
              {t('common.continue')}
            </button>
          </div>
        </form>
        <button type="button" className="choice iq-notsure" onClick={() => answer({ id: 'unknown', name: '' })}>
          {t('common.not_sure')}
        </button>
      </>
    );
  } else if (['exists', 'minor', 'early_closure', 'will', 'dispute', 'court', 'nomination'].includes(question)) {
    body = (
      <ul className="iq-answers">
        {YNU.map((v) => (
          <li key={v}>
            <Choice pressed={G.answerOf(answers, step) === v} sub={t(`intake.g.opt.${question}.${v}_hint`) === `intake.g.opt.${question}.${v}_hint` ? '' : t(`intake.g.opt.${question}.${v}_hint`)} onClick={() => answer(v)}>
              {v === 'unsure' ? t('common.not_sure') : t(`intake.g.opt.${question}.${v}`)}
            </Choice>
          </li>
        ))}
      </ul>
    );
  } else if (question === 'holding') {
    body = (
      <ul className="iq-answers">
        {['sole', 'joint', 'unsure'].map((v) => (
          <li key={v}>
            <Choice pressed={asset?.holding === v} onClick={() => answer(v)}>
              {v === 'unsure' ? t('common.not_sure') : t(`intake.g.opt.holding.${v}`)}
            </Choice>
          </li>
        ))}
      </ul>
    );
  } else if (['joint_holders', 'nominees', 'survivors', 'dispute_which', 'court_which'].includes(question)) {
    const assetsMode = question.endsWith('_which');
    const options = assetsMode
      ? answers.assets.map((a) => ({ id: a.id, label: assetLabel(a) }))
      : question === 'survivors'
        ? people.filter((p) => (asset?.jointHolders || []).includes(p.id)).map((p) => ({ id: p.id, label: personLabel(p) }))
        : people.map((p) => ({ id: p.id, label: personLabel(p) }));
    const toggle = (id) => setMulti((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));
    body = (
      <div className="stack">
        <ul className="iq-answers" role="group" aria-label={qText}>
          {options.map((o) => (
            <li key={o.id}>
              <button type="button" className="choice iq-answer" role="checkbox" aria-checked={multi.includes(o.id)} onClick={() => toggle(o.id)}>
                <span>{o.label}</span>
                <span className="iq-tick" aria-hidden="true">
                  {multi.includes(o.id) ? '✓' : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!assetsMode && question !== 'survivors' ? (
          <div className="iq-inline-form stack">
            <label htmlFor="add-rel">{t('intake.g.add_person')}</label>
            <div className="row">
              <select id="add-rel" value={addRel} onChange={(e) => setAddRel(e.target.value)}>
                <option value="">{t('claims.tracker.choose')}</option>
                {G.RELATIONS.map((r) => (
                  <option key={r} value={r}>
                    {rel(r)}
                  </option>
                ))}
              </select>
              <button type="button" className="btn" onClick={addPersonHere} disabled={!addRel}>
                {t('common.add')}
              </button>
            </div>
          </div>
        ) : null}
        <button type="button" className="btn primary iq-continue" disabled={!multi.length} onClick={() => answer(multi)}>
          {t('common.continue')}
        </button>
        {question === 'survivors' ? (
          <button type="button" className="choice iq-notsure" onClick={() => answer('none')}>
            {t('intake.g.no_survivor')}
          </button>
        ) : null}
        <button type="button" className="choice iq-notsure" onClick={() => answer('unsure')}>
          {t('common.not_sure')}
        </button>
      </div>
    );
  } else if (question === 'claimant') {
    body = (
      <ul className="iq-answers">
        {people.map((p) => (
          <li key={p.id}>
            <Choice pressed={asset?.claimant === p.id} onClick={() => answer(p.id)}>
              {personLabel(p)}
            </Choice>
          </li>
        ))}
        <li>
          <button type="button" className="choice iq-notsure" onClick={() => answer('unsure')}>
            {t('intake.g.claimant_unsure')}
          </button>
        </li>
      </ul>
    );
  } else if (['mandate', 'claimant_role', 'representation'].includes(question)) {
    const opts = question === 'mandate' ? G.MANDATES : question === 'claimant_role' ? G.CLAIMANT_ROLES : [...G.REPRESENTATION, 'none'];
    const ns = question === 'mandate' ? 'claims.opt.mandate' : question === 'claimant_role' ? 'claims.opt.role' : 'claims.opt.repr';
    body = (
      <ul className="iq-answers">
        {opts.map((v) => (
          <li key={v}>
            <Choice pressed={G.answerOf(answers, step) === v} sub={t(`intake.g.opt.${question}.${v}_hint`) === `intake.g.opt.${question}.${v}_hint` ? '' : t(`intake.g.opt.${question}.${v}_hint`)} onClick={() => answer(v)}>
              {v === 'none' ? t('intake.g.repr_none') : t(`${ns}.${v}`)}
            </Choice>
          </li>
        ))}
        <li>
          <button type="button" className="choice iq-notsure" onClick={() => answer('unsure')}>
            {t('common.not_sure')}
          </button>
        </li>
      </ul>
    );
  } else if (question === 'maturity') {
    body = (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text) answer({ state: 'known', date: text });
        }}
      >
        <label htmlFor="mat">{t('intake.g.maturity_label')}</label>
        <input id="mat" type="date" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn primary" disabled={!text}>
          {t('common.continue')}
        </button>
        <button type="button" className="choice iq-notsure" onClick={() => answer('unsure')}>
          {t('common.not_sure')}
        </button>
      </form>
    );
  } else if (question === 'amount') {
    const err = text ? amountFact({ mode: 'exact', exact: text }).error : null;
    body = (
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (text && !err) answer({ mode: 'exact', exact: text, estimate: true });
        }}
      >
        <label htmlFor="amt">{t('intake.g.amount_label')}</label>
        <p id="amt-help" className="small muted">
          {t('intake.g.amount_help')}
        </p>
        <input id="amt" inputMode="decimal" aria-describedby="amt-help" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('intake.g.amount_hint')} />
        {err ? (
          <p className="error-text" role="alert">
            {t(`intake.g.amount_error.${err}`)}
          </p>
        ) : null}
        <button type="submit" className="btn primary" disabled={!text || Boolean(err)}>
          {t('common.continue')}
        </button>
        <button type="button" className="choice iq-notsure" onClick={() => answer({ mode: 'unsure' })}>
          {t('intake.g.amount_skip')}
        </button>
      </form>
    );
  } else if (question === 'accounts') {
    body = (
      <div className="stack">
        {answers.assets.map((a) => (
          <div key={a.id} className="acct">
            <div className="acct-head">
              <span className="iq-pict" aria-hidden="true">
                <Icon name={G.kindOf(a.kind)?.icon || 'other'} size={28} />
              </span>
              <h2 className="acct-title">{assetLabel(a)}</h2>
            </div>
            <div className="row acct-actions">
              <Link className="btn" href={`/intake/guided?step=${encodeURIComponent(`${a.id}.kind`)}&return=accounts`}>
                {t('common.edit')}
              </Link>
              <button type="button" className="btn ghost" onClick={() => save(G.removeAsset(answers, a.id))}>
                {t('common.remove')}
              </button>
            </div>
          </div>
        ))}
        <Link className="btn" href="/intake/guided?step=add&return=accounts">
          <Icon name="plus" size={20} /> {t('intake.g.add_another')}
        </Link>
        <button type="button" className="btn primary" disabled={!answers.assets.length} onClick={() => answer(true)}>
          {t('intake.g.accounts_done')}
        </button>
      </div>
    );
  }

  return (
    <div className="iq-frame stack">
      <div className="iq-head">
        <div style={{ flex: 1 }}>
          {asset ? <p className="iq-context">{assetLabel(asset)}</p> : null}
          {step !== 'finish' ? (
            <p className="iq-progress" aria-live="polite">
              {t('intake.g.progress', { n: prog.index, total: prog.total })}
            </p>
          ) : null}
          <h1 ref={heading} tabIndex={-1}>
            {step === 'finish' ? t('intake.g.finish_title') : qText}
          </h1>
        </div>
      </div>
      {hasHelp && step !== 'finish' ? <p className="iq-explain">{help}</p> : null}
      {mounted && canSpeak() && step !== 'finish' ? (
        <div className="row iq-tools">
          <button
            type="button"
            className="btn ghost"
            aria-pressed={speaking}
            onClick={() => {
              if (speaking) {
                stopSpeaking();
                setSpeaking(false);
              } else {
                setSpeaking(true);
                speak(`${qText} ${hasHelp ? help : ''}`, info?.speech, { onEnd: () => setSpeaking(false) });
              }
            }}
          >
            <Icon name="speaker" size={20} /> {speaking ? t('common.stop') : t('common.listen')}
          </button>
        </div>
      ) : null}
      {body}
      <div className="row iq-nav">
        <button type="button" className="btn ghost" onClick={back}>
          {t('common.back')}
        </button>
        {step !== 'finish' && G.readyToReview(answers) ? (
          <button type="button" className="btn ghost" onClick={() => go('finish')}>
            {t('intake.g.skip_to_finish')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
