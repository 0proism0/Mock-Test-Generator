import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import type { Bank, ContestCard, ContestCreateBody } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { AlertTriangle, ArrowRight, Clock, PlusSquare, Swords, Trophy, Users } from '../components/icons'

const fmtLeft = (s: number) => {
  if (!s || s <= 0) return '00:00'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m`
}

export function Contests() {
  const { t, lang } = useI18n()
  const { user, role } = useAuth()
  const nav = useNavigate()
  const isAdmin = role === 'admin'

  const [list, setList] = useState<ContestCard[]>([])
  const [banks, setBanks] = useState<Bank[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState<ContestCreateBody>({
    title: '',
    description: '',
    slug: '',
    round: null,
    version: 2,
    duration_min: 75,
    mode: 'solo',
    visibility: 'public',
    submissions: 'multiple',
    team_size: 3,
    start_at: '',
    end_at: '',
  })

  const load = useCallback(() => {
    setLoading(true)
    api
      .contests()
      .then((d) => {
        setList(d.contests)
        setError('')
      })
      .catch((e: unknown) => setError(String(e)))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!isAdmin) return
    api
      .banks()
      .then(setBanks)
      .catch(() => undefined)
  }, [isAdmin])

  const bySlug = useMemo(() => {
    const map = new Map<string, Bank[]>()
    for (const b of banks) {
      const rows = map.get(b.slug) || []
      rows.push(b)
      map.set(b.slug, rows)
    }
    return map
  }, [banks])

  const slugs = useMemo(() => [...bySlug.keys()].sort(), [bySlug])
  const rounds = useMemo(() => {
    const rows = bySlug.get(form.slug) || []
    return rows.map((r) => r.round).filter((r): r is string => Boolean(r))
  }, [bySlug, form.slug])

  function patch(next: Partial<ContestCreateBody>) {
    setForm((f) => ({ ...f, ...next }))
  }

  async function create() {
    if (!form.title.trim() || !form.slug) {
      setFormError(t('ctNeedTitle'))
      return
    }
    setBusy(true)
    setFormError('')
    try {
      const body: ContestCreateBody = {
        ...form,
        title: form.title.trim(),
        round: form.round || null,
        start_at: form.start_at ? form.start_at.replace('T', ' ') : null,
        end_at: form.end_at ? form.end_at.replace('T', ' ') : null,
      }
      const res = await api.contestCreate(body)
      setShowForm(false)
      setForm((f) => ({ ...f, title: '', description: '' }))
      nav(`/contests/${res.contest.id}`)
    } catch (e: unknown) {
      setFormError(String(e))
    } finally {
      setBusy(false)
    }
  }

  const stateLabel = (c: ContestCard) =>
    c.status === 'draft'
      ? t('ctDraft')
      : c.state === 'pending'
        ? t('ctPending')
        : c.state === 'running'
          ? t('ctRunning')
          : t('ctEnded')

  return (
    <div className="ct-page">
      <header className="ct-head">
        <div>
          <h1>{t('ctTitle')}</h1>
          <p className="ct-sub">{t('ctSubtitle')}</p>
        </div>
        {isAdmin && (
          <button className="btn" type="button" onClick={() => setShowForm((v) => !v)}>
            <PlusSquare size={16} /> {t('ctNew')}
          </button>
        )}
      </header>

      {showForm && isAdmin && (
        <section className="card ct-form">
          <div className="ct-grid">
            <label className="ct-field">
              <span>{t('ctTitleField')}</span>
              <input value={form.title} onChange={(e) => patch({ title: e.target.value })} />
            </label>
            <label className="ct-field">
              <span>{t('ctBank')}</span>
              <select
                value={form.slug}
                onChange={(e) => patch({ slug: e.target.value, round: null })}
              >
                <option value="">—</option>
                {slugs.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            {rounds.length > 0 && (
              <label className="ct-field">
                <span>{t('ctRound')}</span>
                <select
                  value={form.round || ''}
                  onChange={(e) => patch({ round: e.target.value || null })}
                >
                  {rounds.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="ct-field">
              <span>{t('ctVersion')}</span>
              <select
                value={String(form.version)}
                onChange={(e) => patch({ version: e.target.value === '2' ? 2 : 1 })}
              >
                <option value="2">v2</option>
                <option value="1">v1</option>
              </select>
            </label>
            <label className="ct-field">
              <span>{t('ctDuration')}</span>
              <input
                type="number"
                min={1}
                max={600}
                value={form.duration_min ?? 75}
                onChange={(e) => patch({ duration_min: Number(e.target.value) || 75 })}
              />
            </label>
            <label className="ct-field">
              <span>{t('ctMode')}</span>
              <select
                value={form.mode}
                onChange={(e) => patch({ mode: e.target.value as 'solo' | 'team' })}
              >
                <option value="solo">{t('ctSolo')}</option>
                <option value="team">{t('ctTeam')}</option>
              </select>
            </label>
            {form.mode === 'team' && (
              <label className="ct-field">
                <span>{t('ctTeamSize')}</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={form.team_size ?? 3}
                  onChange={(e) => patch({ team_size: Number(e.target.value) || 3 })}
                />
              </label>
            )}
            <label className="ct-field">
              <span>{t('ctVisibility')}</span>
              <select
                value={form.visibility}
                onChange={(e) =>
                  patch({ visibility: e.target.value as 'public' | 'private' })
                }
              >
                <option value="public">{t('ctPublic')}</option>
                <option value="private">{t('ctPrivate')}</option>
              </select>
            </label>
            <label className="ct-field">
              <span>{t('ctSubmissions')}</span>
              <select
                value={form.submissions}
                onChange={(e) =>
                  patch({ submissions: e.target.value as 'single' | 'multiple' })
                }
              >
                <option value="multiple">{t('ctMultiple')}</option>
                <option value="single">{t('ctSingle')}</option>
              </select>
            </label>
            <label className="ct-field">
              <span>{t('ctStart')}</span>
              <input
                type="datetime-local"
                value={form.start_at || ''}
                onChange={(e) => patch({ start_at: e.target.value })}
              />
            </label>
            <label className="ct-field">
              <span>{t('ctEnd')}</span>
              <input
                type="datetime-local"
                value={form.end_at || ''}
                onChange={(e) => patch({ end_at: e.target.value })}
              />
            </label>
            <label className="ct-field ct-wide">
              <span>{t('ctDesc')}</span>
              <input
                value={form.description || ''}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </label>
          </div>
          {formError && (
            <p className="ct-err">
              <AlertTriangle size={14} /> {formError}
            </p>
          )}
          <div className="ct-form-actions">
            <button className="btn" type="button" onClick={create} disabled={busy}>
              {busy ? t('ctCreating') : t('ctCreate')}
            </button>
            <button className="btn btn-ghost" type="button" onClick={() => setShowForm(false)}>
              {t('cancel')}
            </button>
          </div>
          <p className="ct-hint">{t('ctDraftHint')}</p>
        </section>
      )}

      {loading && <p className="ct-hint">{t('loading')}</p>}
      {error && (
        <p className="ct-err">
          <AlertTriangle size={14} /> {error}
        </p>
      )}
      {!loading && !error && list.length === 0 && <p className="ct-empty">{t('ctEmpty')}</p>}

      <div className="ct-list">
        {list.map((c) => (
          <article key={c.id} className="card ct-card">
            <div className="ct-card-top">
              <h2>
                <Link to={`/contests/${c.id}`}>{c.title}</Link>
              </h2>
              <span className={`ct-state ${c.status === 'draft' ? 'draft' : c.state}`}>
                {stateLabel(c)}
              </span>
            </div>
            {c.description && <p className="ct-desc">{c.description}</p>}
            <div className="ct-meta">
              <span className="ct-chip">
                {c.mode === 'team' ? <Swords size={13} /> : <Users size={13} />}
                {c.mode === 'team' ? `${t('ctTeam')} · ${c.team_size ?? 3}` : t('ctSolo')}
              </span>
              <span className="ct-chip">{c.visibility === 'public' ? t('ctPublic') : t('ctPrivate')}</span>
              <span className="ct-chip">
                {c.submissions === 'single' ? t('ctSingle') : t('ctMultiple')}
              </span>
              <span className="ct-chip">
                <Clock size={13} /> {c.duration_min} {t('ctMinutes')}
              </span>
              <span className="ct-chip">
                <Trophy size={13} /> {c.paper?.n_questions ?? 0} {t('ctQuestions')} ·{' '}
                {c.paper?.total_points ?? 0} {t('ctPoints')}
              </span>
              <span className="ct-chip">
                <Users size={13} /> {c.participants}
              </span>
              {c.state === 'running' && (
                <span className="ct-chip ct-left">
                  <Clock size={13} /> {fmtLeft(c.seconds_left)}
                </span>
              )}
            </div>
            <div className="ct-actions">
              <Link className="btn" to={`/contests/${c.id}`}>
                {t('ctDetail')} <ArrowRight size={15} />
              </Link>
              {c.state === 'running' && c.joined && (
                <Link className="btn btn-ghost" to={`/contests/${c.id}/run`}>
                  {t('ctEnter')}
                </Link>
              )}
              {!c.joined && c.visibility === 'public' && c.status === 'published' && user && (
                <button
                  className="btn btn-ghost"
                  type="button"
                  onClick={() =>
                    api
                      .contestJoin(c.id)
                      .then(() => load())
                      .catch((e: unknown) => setError(String(e)))
                  }
                >
                  {t('ctJoin')}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {lang === 'zh' && <p className="ct-foot">{t('ctFootNote')}</p>}
    </div>
  )
}
