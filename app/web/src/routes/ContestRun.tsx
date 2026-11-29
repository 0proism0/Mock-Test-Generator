import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AutoMath } from '../components/AutoMath'
import { api } from '../lib/api'
import type { ContestPaperResponse, ContestQuestion, ContestSubmitResult } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { AlertTriangle, ArrowLeft, Check, Clock, Trophy } from '../components/icons'

const fmtTime = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

/** Wrap a bare number/expression in $…$ so KaTeX picks it up; leave real LaTeX alone. */
const wrapMath = (v: string, force = false) => {
  const s = String(v ?? '')
  if (!s) return ''
  if (s.includes('$') || s.includes('\\')) return s
  if (force || /[\\^_{}]/.test(s)) return `$${s}$`
  return s
}

export function ContestRun() {
  const { id = '' } = useParams()
  const { t, lang } = useI18n()
  const [data, setData] = useState<ContestPaperResponse | null>(null)
  const [error, setError] = useState('')
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [left, setLeft] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<ContestSubmitResult | null>(null)
  const [done, setDone] = useState(false)
  const startedAt = useRef(Date.now())
  const submittedRef = useRef(false)

  const load = useCallback(() => {
    api
      .contestPaper(id)
      .then((d) => {
        setData(d)
        setLeft(d.seconds_left ?? (d.test?.time_limit_min ?? 0) * 60)
        startedAt.current = Date.now()
      })
      .catch((e: unknown) => setError(String(e)))
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (done || !data?.ok) return
    const timer = window.setInterval(() => {
      setLeft((v) => (v > 0 ? v - 1 : 0))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [done, data?.ok])

  const submit = useCallback(
    (auto = false) => {
      if (submittedRef.current || !data?.test) return
      submittedRef.current = true
      setBusy(true)
      const duration_s = Math.round((Date.now() - startedAt.current) / 1000)
      api
        .contestSubmit(id, { answers, duration_s })
        .then((r) => {
          setResult(r)
          setDone(true)
          if (auto) setError(t('ctAutoSubmitted'))
        })
        .catch((e: unknown) => {
          submittedRef.current = false
          setError(String(e))
        })
        .finally(() => setBusy(false))
    },
    [answers, data?.test, id, t],
  )

  // Out of time: hand in whatever is on the page.
  useEffect(() => {
    if (left === 0 && data?.ok && !done && !submittedRef.current) submit(true)
  }, [left, data?.ok, done, submit])

  if (error && !data) {
    return (
      <div className="ct-page">
        <p className="ct-err">
          <AlertTriangle size={14} /> {error}
        </p>
        <Link className="btn btn-ghost" to={`/contests/${id}`}>
          <ArrowLeft size={15} /> {t('ctBack')}
        </Link>
      </div>
    )
  }

  if (!data) return <p className="ct-hint">{t('loading')}</p>

  if (!data.ok) {
    return (
      <div className="ct-page">
        <h1>{t('ctClosedPaper')}</h1>
        {data.last && (
          <p className="ct-sub">
            {t('ctLastScore')}: {data.last.score}/{data.last.total}
          </p>
        )}
        <Link className="btn btn-ghost" to={`/contests/${id}`}>
          <ArrowLeft size={15} /> {t('ctBack')}
        </Link>
      </div>
    )
  }

  const test = data.test!
  const questions: ContestQuestion[] = test.questions || []

  if (result) {
    return (
      <div className="ct-page">
        <h1>
          <Trophy size={20} /> {t('ctSubmitted')}
        </h1>
        <p className="ct-big">
          {result.score} / {result.total}
        </p>
        <p className="ct-sub">
          {t('ctRankLabel')}: <b>#{result.rank}</b> · {t('ctAttempts')}: {result.attempts}
        </p>
        <section className="card ct-panel">
          <h2 className="ct-panel-title">
            <Trophy size={16} /> {t('ctLeaderboard')}
          </h2>
          <table className="ct-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{t('ctUser')}</th>
                <th>{t('ctScore')}</th>
                <th>{t('ctAttempts')}</th>
              </tr>
            </thead>
            <tbody>
              {result.leaderboard.map((r) => (
                <tr key={`${r.rank}-${r.user}`}>
                  <td>{r.rank}</td>
                  <td>{r.user}</td>
                  <td>
                    {r.score}/{r.total}
                  </td>
                  <td>{r.attempts}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="ct-form-actions">
          <Link className="btn" to={`/contests/${id}`}>
            {t('ctBack')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="ct-page ct-run">
      <header className="ct-runbar">
        <div>
          <h1>{test.title}</h1>
          <p className="ct-sub">{test.competition}</p>
        </div>
        <div className="ct-runbar-right">
          <span className={`ct-clock${left < 300 ? ' low' : ''}`}>
            <Clock size={15} /> {fmtTime(left)}
          </span>
          <button className="btn" type="button" disabled={busy} onClick={() => submit(false)}>
            <Check size={15} /> {busy ? t('ctSubmitting') : t('ctSubmit')}
          </button>
        </div>
      </header>
      {error && (
        <p className="ct-err">
          <AlertTriangle size={14} /> {error}
        </p>
      )}
      <p className="ct-hint">{t('ctBlindHint')}</p>

      {questions.map((q) => {
        const value = answers[String(q.n)]
        return (
          <div className="card" key={q.n}>
            <div className="qhead">
              <span className="qnum">
                {t('problem')} {q.n}
              </span>
              <span className="badge">
                {q.points || 1} {t('pt')}
              </span>
            </div>
            <AutoMath
              html={lang === 'zh' && q.question_zh ? q.question_zh : q.question}
              className="qtext"
            />
            {q.figure?.src && (
              <figure className="qfig">
                <img
                  src={q.figure.src}
                  alt={q.figure.alt ?? ''}
                  width={q.figure.width}
                  height={q.figure.height}
                  loading="lazy"
                />
              </figure>
            )}
            {q.choices ? (
              <div className="choices">
                {Object.entries(q.choices).map(([letter, v]) => (
                  <div
                    key={letter}
                    className={`choice${value === letter ? ' selected' : ''}`}
                    onClick={() => setAnswers((a) => ({ ...a, [String(q.n)]: letter }))}
                  >
                    <span className="letter">{letter}</span>
                    <AutoMath html={wrapMath(v)} />
                  </div>
                ))}
              </div>
            ) : (
              <input
                className="int-input"
                type="text"
                inputMode={q.type === 'numeric' ? 'decimal' : 'numeric'}
                value={value ?? ''}
                placeholder={q.type === 'numeric' ? (lang === 'zh' ? '数值答案' : 'number') : '000–999'}
                onChange={(e) => setAnswers((a) => ({ ...a, [String(q.n)]: e.target.value }))}
              />
            )}
          </div>
        )
      })}

      <div className="ct-form-actions">
        <button className="btn" type="button" disabled={busy} onClick={() => submit(false)}>
          <Check size={15} /> {busy ? t('ctSubmitting') : t('ctSubmit')}
        </button>
      </div>
    </div>
  )
}
