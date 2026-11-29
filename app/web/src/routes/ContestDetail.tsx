import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import type { ContestDetail as Detail, ContestEntry } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  RefreshCw,
  Swords,
  Trash2,
  Trophy,
  Users,
} from '../components/icons'

const fmtLeft = (s: number) => {
  if (!s || s <= 0) return '00:00'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

const fmtDur = (s: number) => {
  const m = Math.floor((s || 0) / 60)
  const sec = (s || 0) % 60
  return `${m}:${String(sec).padStart(2, '0')}`
}

export function ContestDetail() {
  const { id = '' } = useParams()
  const { t } = useI18n()
  const { user, role } = useAuth()
  const nav = useNavigate()
  const isAdmin = role === 'admin'
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [invite, setInvite] = useState('')
  const [teamsText, setTeamsText] = useState('')
  const [notice, setNotice] = useState('')
  const timer = useRef<number | null>(null)

  const load = useCallback(() => {
    api
      .contest(id)
      .then((d) => {
        setData(d)
        setError('')
      })
      .catch((e: unknown) => setError(String(e)))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  // Live leaderboard: poll while the contest is running, stop once it is over.
  useEffect(() => {
    if (!data) return
    if (data.state !== 'running') return
    timer.current = window.setInterval(() => {
      api
        .contestLeaderboard(id)
        .then((d) =>
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  leaderboard: d.leaderboard,
                  team_board: d.team_board,
                  state: d.state as Detail['state'],
                  seconds_left: d.seconds_left,
                }
              : prev,
          ),
        )
        .catch(() => undefined)
    }, 5000)
    return () => {
      if (timer.current) window.clearInterval(timer.current)
      timer.current = null
    }
  }, [data, id])

  useEffect(() => {
    if (data?.teams_detail) {
      setTeamsText(
        Object.entries(data.teams_detail)
          .map(([name, members]) => `${name}: ${members.join(', ')}`)
          .join('\n'),
      )
    }
  }, [data?.teams_detail])

  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true)
    setNotice('')
    try {
      await fn()
      setNotice(msg)
      load()
    } catch (e: unknown) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }

  function parseTeams(): Record<string, string[]> {
    const out: Record<string, string[]> = {}
    for (const line of teamsText.split('\n')) {
      const idx = line.indexOf(':')
      if (idx < 0) continue
      const name = line.slice(0, idx).trim()
      if (!name) continue
      out[name] = line
        .slice(idx + 1)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    }
    return out
  }

  if (error && !data) {
    return (
      <div className="ct-page">
        <p className="ct-err">
          <AlertTriangle size={14} /> {error}
        </p>
        <Link className="btn btn-ghost" to="/contests">
          <ArrowLeft size={15} /> {t('ctBack')}
        </Link>
      </div>
    )
  }

  if (!data) return <p className="ct-hint">{t('loading')}</p>

  const canRun = data.state === 'running' && data.joined && data.status === 'published'
  const rows: ContestEntry[] = data.leaderboard || []
  const teamRows = data.team_board || []
  const cols = data.columns || []

  return (
    <div className="ct-page">
      <header className="ct-head">
        <div>
          <Link className="ct-back" to="/contests">
            <ArrowLeft size={15} /> {t('ctBack')}
          </Link>
          <h1>{data.title}</h1>
          {data.description && <p className="ct-sub">{data.description}</p>}
        </div>
        <div className="ct-head-actions">
          {canRun && (
            <Link className="btn" to={`/contests/${data.id}/run`}>
              {data.submission_count > 0 ? t('ctReenter') : t('ctEnter')} <ArrowRight size={15} />
            </Link>
          )}
          {!data.joined && data.status === 'published' && user && (
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => act(() => api.contestJoin(data.id), t('ctJoined'))}
            >
              <Check size={15} /> {t('ctJoin')}
            </button>
          )}
          {isAdmin && data.status === 'draft' && (
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => act(() => api.contestPublish(data.id), t('ctPublished'))}
            >
              <Check size={15} /> {t('ctPublish')}
            </button>
          )}
          {isAdmin && data.status === 'published' && (
            <button
              className="btn btn-ghost"
              type="button"
              disabled={busy}
              onClick={() => act(() => api.contestClose(data.id), t('ctClosed'))}
            >
              {t('ctClose')}
            </button>
          )}
          {isAdmin && (
            <button
              className="btn btn-ghost danger"
              type="button"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(t('ctDeleteConfirm'))) return
                act(() => api.contestDelete(data.id), t('ctDeleted')).then(() =>
                  nav('/contests'),
                )
              }}
            >
              <Trash2 size={15} /> {t('ctDelete')}
            </button>
          )}
        </div>
      </header>

      {notice && (
        <p className="ct-ok">
          <Check size={14} /> {notice}
        </p>
      )}
      {error && (
        <p className="ct-err">
          <AlertTriangle size={14} /> {error}
        </p>
      )}

      <div className="ct-meta">
        <span className={`ct-state ${data.status === 'draft' ? 'draft' : data.state}`}>
          {data.status === 'draft'
            ? t('ctDraft')
            : data.state === 'pending'
              ? t('ctPending')
              : data.state === 'running'
                ? t('ctRunning')
                : t('ctEnded')}
        </span>
        <span className="ct-chip">
          {data.mode === 'team' ? <Swords size={13} /> : <Users size={13} />}
          {data.mode === 'team' ? `${t('ctTeam')} · ${data.team_size ?? 3}` : t('ctSolo')}
        </span>
        <span className="ct-chip">
          {data.visibility === 'public' ? t('ctPublic') : t('ctPrivate')}
        </span>
        <span className="ct-chip">
          {data.submissions === 'single' ? t('ctSingle') : t('ctMultiple')}
        </span>
        <span className="ct-chip">
          <Clock size={13} /> {data.duration_min} {t('ctMinutes')}
        </span>
        <span className="ct-chip">
          <Trophy size={13} /> {data.paper?.n_questions ?? 0} {t('ctQuestions')} ·{' '}
          {data.paper?.total_points ?? 0} {t('ctPoints')}
        </span>
        {data.state === 'running' && (
          <span className="ct-chip ct-left">
            <Clock size={13} /> {fmtLeft(data.seconds_left)}
          </span>
        )}
      </div>

      <div className={`ct-cols${cols.length > 8 ? ' ct-cols-wide' : ''}`}>
        <section className="card ct-panel">
          <h2 className="ct-panel-title">
            <Trophy size={16} /> {t('ctLeaderboard')}
          </h2>
          {data.mode === 'team' && teamRows.length > 0 ? (
            <table className="ct-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('ctTeamLabel')}</th>
                  <th>{t('ctScore')}</th>
                  <th>{t('ctParticipants')}</th>
                  <th>{t('ctAttempts')}</th>
                </tr>
              </thead>
              <tbody>
                {teamRows.map((r) => (
                  <tr key={r.team} className={r.members.includes(user || '') ? 'me' : ''}>
                    <td>{r.rank}</td>
                    <td>{r.team}</td>
                    <td>
                      {r.score}/{r.total}
                    </td>
                    <td>{r.members.join('、')}</td>
                    <td>{r.attempts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : rows.length === 0 ? (
            <p className="ct-hint">{t('ctNoSubs')}</p>
          ) : (
            <div className="oi-wrap">
              <table className="oi-table">
                <thead>
                  <tr>
                    <th className="oi-col-rank">{t('ctRank')}</th>
                    <th className="oi-col-user">{t('ctUser')}</th>
                    <th className="oi-col-nick">{t('ctNick')}</th>
                    {data.mode === 'team' && <th>{t('ctTeamLabel')}</th>}
                    <th className="oi-col-num">{t('ctSolved')}</th>
                    <th className="oi-col-num">{t('ctMark')}</th>
                    {cols.map((c) => (
                      <th key={c.n} className="oi-prob" title={`${c.label} · ${c.points} ${t('ctPoints')}`}>
                        {c.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.rank}-${r.user}`} className={r.user === user ? 'me' : ''}>
                      <td className="oi-rank">
                        {r.rank <= 3 ? (
                          <span className={`oi-medal oi-m${r.rank}`}>{r.rank}</span>
                        ) : (
                          r.rank
                        )}
                      </td>
                      <td className="oi-user">{r.user}</td>
                      <td className="oi-nick">{r.nick || r.user}</td>
                      {data.mode === 'team' && <td>{r.team || '—'}</td>}
                      <td className="oi-num">{r.solved ?? 0}</td>
                      <td className="oi-mark">{r.score}</td>
                      {cols.map((c, i) => {
                        const cell = (r.problems || [])[i]
                        const status = cell?.status || 'none'
                        return (
                          <td
                            key={c.n}
                            className={`oi-prob oi-${status}`}
                            title={
                              status === 'none'
                                ? `${c.label} · ${t('ctNotTried')}`
                                : `${c.label} · ${status === 'ac' ? t('ctAccepted') : t('ctWrong')} · ${cell?.points ?? c.points} ${t('ctPoints')}`
                            }
                          >
                            {status === 'none' ? '' : cell?.points ?? c.points}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.state === 'running' && <p className="ct-hint">{t('ctLiveHint')}</p>}
        </section>

        <aside className="ct-side">
          <section className="card ct-panel">
            <h2 className="ct-panel-title">
              <Users size={16} /> {t('ctParticipants')} · {data.participants}
            </h2>
            <p className="ct-names">
              {(data.participants_list || []).join('、') || t('ctNone')}
            </p>
            {data.my_attempts && data.my_attempts.length > 0 && (
              <>
                <h3 className="ct-mini">{t('ctMyAttempts')}</h3>
                <ul className="ct-attempts">
                  {data.my_attempts.map((a, i) => (
                    <li key={i}>
                      <span>
                        {a.score}/{a.total}
                      </span>
                      <span className="ct-dim">{fmtDur(a.duration_s)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {isAdmin && (
            <section className="card ct-panel">
              <h2 className="ct-panel-title">
                <RefreshCw size={16} /> {t('ctAdmin')}
              </h2>
              <label className="ct-field">
                <span>{t('ctInvite')}</span>
                <input
                  value={invite}
                  placeholder="alice, bob"
                  onChange={(e) => setInvite(e.target.value)}
                />
              </label>
              <button
                className="btn btn-ghost"
                type="button"
                disabled={busy || !invite.trim()}
                onClick={() => {
                  const names = invite
                    .split(',')
                    .map((s) => s.trim().toLowerCase())
                    .filter(Boolean)
                  act(() => api.contestInvite(data.id, names), t('ctInvited'))
                  setInvite('')
                }}
              >
                {t('ctInviteBtn')}
              </button>
              {data.mode === 'team' && (
                <>
                  <label className="ct-field">
                    <span>{t('ctTeams')}</span>
                    <textarea
                      rows={4}
                      value={teamsText}
                      placeholder={'Team A: alice, bob\nTeam B: carol'}
                      onChange={(e) => setTeamsText(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn btn-ghost"
                    type="button"
                    disabled={busy}
                    onClick={() => act(() => api.contestTeams(data.id, parseTeams()), t('ctTeamsSaved'))}
                  >
                    {t('ctSaveTeams')}
                  </button>
                </>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
