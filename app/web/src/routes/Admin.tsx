import { useEffect, useMemo, useState } from 'react'
import {
  api,
  type AdminClass,
  type BuildInfo,
  type AdminUserRow,
} from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import {
  AlertTriangle,
  Check,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  User,
  LogIn,
  Key,
} from '../components/icons'

type Msg = { ok: boolean; text: string } | null

function shortAgo(ts: number | null | undefined): string {
  if (!ts) return '-'
  const s = Math.max(0, Math.round(Date.now() / 1000 - ts))
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.round(s / 60)}m`
  if (s < 86400) return `${Math.round(s / 3600)}h`
  return `${Math.round(s / 86400)}d`
}

function fmtUptime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return h ? `${h}h ${m}m` : `${m}m ${Math.floor(sec % 60)}s`
}


/** Admin panel: batch-create and manage accounts for competition dry runs. */
export function Admin() {
  const { t } = useI18n()
  const { role } = useAuth()
  const isAdmin = role === 'admin'

  const [rows, setRows] = useState<AdminUserRow[]>([])
  const [classes, setClasses] = useState<AdminClass[]>([])
  const [total, setTotal] = useState(0)
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState<Msg>(null)
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [build, setBuild] = useState<BuildInfo | null>(null)
  const [rebuilding, setRebuilding] = useState(false)


  // batch create form
  const [prefix, setPrefix] = useState('cmp')
  const [start, setStart] = useState('1')
  const [count, setCount] = useState('20')
  const [digits, setDigits] = useState('3')
  const [password, setPassword] = useState('test1234')
  const [newRole, setNewRole] = useState('student')
  const [school, setSchool] = useState('')
  const [newClass, setNewClass] = useState('')

  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    const timer = setTimeout(() => {
      api
        .adminUsers({ q, role: roleFilter, class: classFilter, limit: 1000 })
        .then((d) => {
          if (!alive) return
          setRows(d.users)
          setClasses(d.classes)
          setTotal(d.total)
        })
        .catch((e: unknown) => alive && setMsg({ ok: false, text: String(e) }))
    }, 220)
    return () => {
      alive = false
      clearTimeout(timer)
    }
  }, [isAdmin, q, roleFilter, classFilter, tick])

  // build / version card: poll (faster while a rebuild is running)
  useEffect(() => {
    if (!isAdmin) return
    let alive = true
    let timer = 0
    const load = () => {
      api
        .adminBuild()
        .then((d) => {
          if (!alive) return
          setBuild(d)
          timer = window.setTimeout(load, d.web.building ? 1200 : 5000)
        })
        .catch(() => {
          if (alive) timer = window.setTimeout(load, 8000)
        })
    }
    load()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [isAdmin])


  const counts = useMemo(() => {
    let students = 0
    let teachers = 0
    let admins = 0
    for (const r of rows) {
      if (r.role === 'teacher') teachers += 1
      else if (r.role === 'admin') admins += 1
      else students += 1
    }
    return { students, teachers, admins }
  }, [rows])

  if (!isAdmin) {
    return (
      <section className="card adm-gate">
        <h2 className="section-title">{t('admTitle')}</h2>
        <p className="muted">{t('admNeedAdmin')}</p>
        <pre className="adm-hint">python scripts/admin_cli.py promote &lt;your-username&gt;</pre>
      </section>
    )
  }

  function flash(ok: boolean, text: string) {
    setMsg({ ok, text })
  }

  async function rebuild() {
    setRebuilding(true)
    try {
      const d = await api.adminRebuild()
      flash(d.ok, d.ok ? t('admBuildStarted') : d.error || t('admBuildFail'))
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    } finally {
      setRebuilding(false)
    }
  }

  async function createBatch() {
    setBusy(true)
    try {
      const d = await api.adminCreateUsers({
        prefix: prefix.trim(),
        start: Number(start) || 1,
        count: Number(count) || 1,
        digits: Number(digits) || 3,
        password: password || undefined,
        role: newRole,
        school: school.trim(),
        class_code: newClass,
      })
      const head = d.created.length
        ? `${t('admCreated')} ${d.created.length}${d.created.length ? ` (${d.created[0]} … ${d.created[d.created.length - 1]})` : ''}`
        : t('admCreated') + ' 0'
      const skipped = d.skipped.length ? ` · ${t('admSkipped')} ${d.skipped.length}` : ''
      flash(true, `${head}${skipped} · ${t('admPassword')}: ${d.password}`)
      setTick((n) => n + 1)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  function toggle(name: string) {
    setSel((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  function toggleAll() {
    setSel((prev) => (prev.size === rows.length ? new Set() : new Set(rows.map((r) => r.username))))
  }

  async function bulkDelete() {
    const names = [...sel]
    if (!names.length) return
    if (!window.confirm(`${t('admDeleteConfirm')}\n${names.join(', ')}`)) return
    setBusy(true)
    try {
      const d = await api.adminDeleteUsers({ names, purge: true })
      flash(true, `${t('admDelete')}: ${d.removed.length}`)
      setSel(new Set())
      setTick((n) => n + 1)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function bulkReset() {
    const names = [...sel]
    if (!names.length) return
    if (!window.confirm(`${t('admResetData')}\n${names.join(', ')}`)) return
    setBusy(true)
    try {
      const d = await api.adminResetUsers({ names })
      flash(true, `${t('admResetData')}: ${d.reset.length}`)
      setTick((n) => n + 1)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function bulkClass(code: string) {
    const names = [...sel]
    if (!names.length || !code) return
    setBusy(true)
    try {
      for (const name of names) await api.adminUpdateUser({ user: name, class_code: code })
      flash(true, `${t('admBulkClass')}: ${names.length} → ${code}`)
      setSel(new Set())
      setTick((n) => n + 1)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  async function resetPassword(name: string) {
    const next = window.prompt(`${t('admResetPw')}: ${name}`, 'test1234')
    if (next === null) return
    try {
      await api.adminUpdateUser({ user: name, password: next })
      flash(true, `${name}: ${t('admResetPw')} ✓`)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    }
  }

  async function setRoleOf(name: string, next: string) {
    try {
      await api.adminUpdateUser({ user: name, role: next })
      setTick((n) => n + 1)
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    }
  }

  async function impersonate(name: string) {
    try {
      const d = await api.adminImpersonate(name)
      if (d.back) sessionStorage.setItem('mt_admin_sid', d.back)
      window.location.href = '/'
    } catch (e) {
      flash(false, e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="adm">
      <section className="card adm-head">
        <div>
          <h2 className="section-title">{t('admTitle')}</h2>
          <p className="muted">{t('admSubtitle')}</p>
        </div>
        <div className="adm-stats">
          <span>
            <b>{total}</b> {t('admAccounts')}
          </span>
          <span>
            <b>{counts.students}</b> {t('admStudents')}
          </span>
          <span>
            <b>{counts.teachers}</b> {t('admTeachers')}
          </span>
          <span>
            <b>{counts.admins}</b> {t('admAdmins')}
          </span>
        </div>
      </section>

      <section className="card adm-build">
        <div className="adm-build-head">
          <h3 className="section-title">{t('admBuild')}</h3>
          <button
            className="btn"
            type="button"
            onClick={rebuild}
            disabled={rebuilding || !!build?.web.building}
          >
            <RefreshCw size={16} />
            {build?.web.building ? t('admBuilding') : t('admRebuild')}
          </button>
        </div>
        {!build ? (
          <p className="muted">{t('admBuildLoading')}</p>
        ) : (
          <div className="adm-build-grid">
            <div className="adm-build-item">
              <span className="adm-build-label">{t('admGitHead')}</span>
              <code className="adm-sha">{build.git.head_short || '-'}</code>
              <span className="muted">
                {build.git.time ? new Date(build.git.time).toLocaleString() : '-'}
                {build.git.time_ts ? ` (${shortAgo(build.git.time_ts)})` : ''}
              </span>
              <span className="adm-build-sub">{build.git.subject || build.git.error}</span>
            </div>

            <div className="adm-build-item">
              <span className="adm-build-label">{t('admGitBranch')}</span>
              <code>{build.git.branch || '-'}</code>
              <span className={build.git.dirty + build.git.untracked ? 'adm-warn' : 'muted'}>
                {build.git.dirty} {t('admGitDirty')} · {build.git.untracked} {t('admGitNew')}
              </span>
            </div>

            <div className="adm-build-item">
              <span className="adm-build-label">{t('admServer')}</span>
              <code>
                pid {build.server.pid} · :{build.server.port}
              </code>
              <span className="muted">
                {t('admUptime')} {fmtUptime(build.server.uptime_s)}
              </span>
              {build.server.code_stale && (
                <span className="adm-bad">
                  <AlertTriangle size={14} /> {t('admCodeStale')}
                </span>
              )}
            </div>

            <div className="adm-build-item">
              <span className="adm-build-label">{t('admReload')}</span>
              {build.dev.supervisor && build.dev.alive ? (
                <span className="adm-ok">
                  <Check size={14} /> {t('admReloadOn')}
                </span>
              ) : (
                <span className="muted">{t('admReloadOff')}</span>
              )}
              <span className="muted">
                {build.dev.restarts} {t('admRestarts')}
                {build.dev.last_event ? ` · ${build.dev.last_event}` : ''}
              </span>
            </div>

            <div className="adm-build-item adm-build-wide">
              <span className="adm-build-label">{t('admWeb')}</span>
              <span className="muted">
                {t('admBuiltAt')} {build.web.last?.at || build.web.dist_at_text || '-'}
                {build.web.last
                  ? ` · ${(build.web.last.ms / 1000).toFixed(1)}s · ${
                      build.web.last.ok ? t('admBuildOk') : t('admBuildFail')
                    }`
                  : ''}
              </span>
              {build.web.stale && (
                <span className="adm-warn">
                  <AlertTriangle size={14} /> {t('admWebStale')}
                </span>
              )}
              {build.web.building && (
                <span className="muted">
                  <RefreshCw size={14} className="ph-spin" /> {t('admBuilding')}{' '}
                  {build.web.build_started_s ?? 0}s
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="card adm-create">
        <h3 className="section-title">{t('admCreate')}</h3>
        <div className="adm-form">
          <label>
            {t('admPrefix')}
            <input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="cmp" />
          </label>
          <label>
            {t('admStart')}
            <input value={start} onChange={(e) => setStart(e.target.value)} inputMode="numeric" />
          </label>
          <label>
            {t('admCount')}
            <input value={count} onChange={(e) => setCount(e.target.value)} inputMode="numeric" />
          </label>
          <label>
            {t('admDigits')}
            <input value={digits} onChange={(e) => setDigits(e.target.value)} inputMode="numeric" />
          </label>
          <label>
            {t('admPassword')}
            <input value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label>
            {t('admRole')}
            <select value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              <option value="student">{t('admStudents')}</option>
              <option value="teacher">{t('admTeachers')}</option>
              <option value="admin">{t('admAdmins')}</option>
            </select>
          </label>
          <label>
            {t('admSchool')}
            <input value={school} onChange={(e) => setSchool(e.target.value)} placeholder="—" />
          </label>
          <label>
            {t('admClass')}
            <select value={newClass} onChange={(e) => setNewClass(e.target.value)}>
              <option value="">{t('admNoClass')}</option>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <button className="btn" type="button" onClick={createBatch} disabled={busy}>
            <Plus size={16} /> {t('admCreateBtn')}
          </button>
        </div>
        <p className="muted adm-preview">
          {prefix}
          {String(Math.max(1, Number(start) || 1)).padStart(Number(digits) || 3, '0')} … {prefix}
          {String(Math.max(1, Number(start) || 1) + Math.max(1, Number(count) || 1) - 1).padStart(
            Number(digits) || 3,
            '0',
          )}
        </p>
        {msg && <p className={msg.ok ? 'adm-msg ok' : 'adm-msg err'}>{msg.text}</p>}
      </section>

      <section className="card adm-list">
        <div className="adm-tools">
          <input
            className="adm-search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('admSearch')}
          />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">{t('admAllRoles')}</option>
            <option value="student">student</option>
            <option value="teacher">teacher</option>
            <option value="admin">admin</option>
          </select>
          <select value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
            <option value="">{t('admAllClasses')}</option>
            {classes.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} · {c.name}
              </option>
            ))}
          </select>
          <button className="btn ghost" type="button" onClick={() => setTick((n) => n + 1)}>
            <RefreshCw size={16} /> {t('admRefresh')}
          </button>
        </div>

        {sel.size > 0 && (
          <div className="adm-bulk">
            <span>
              {t('admSelected')} {sel.size}
            </span>
            <button className="btn ghost" type="button" onClick={bulkReset} disabled={busy}>
              <RotateCcw size={16} /> {t('admResetData')}
            </button>
            <select
              value=""
              onChange={(e) => {
                const code = e.target.value
                e.currentTarget.value = ''
                bulkClass(code)
              }}
            >
              <option value="">{t('admBulkClass')}</option>
              {classes.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
            <button className="btn ghost danger" type="button" onClick={bulkDelete} disabled={busy}>
              <Trash2 size={16} /> {t('admDelete')}
            </button>
          </div>
        )}

        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && sel.size === rows.length}
                    onChange={toggleAll}
                  />
                </th>
                <th>{t('admUser')}</th>
                <th>{t('admRoleCol')}</th>
                <th>{t('admClasses')}</th>
                <th>{t('admTests')}</th>
                <th>{t('admResults')}</th>
                <th>{t('admCreatedAt')}</th>
                <th>{t('admActions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.username} className={sel.has(r.username) ? 'on' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      checked={sel.has(r.username)}
                      onChange={() => toggle(r.username)}
                    />
                  </td>
                  <td>
                    <b>{r.username}</b>
                  </td>
                  <td>
                    <select
                      className="adm-role"
                      value={r.role}
                      onChange={(e) => setRoleOf(r.username, e.target.value)}
                    >
                      <option value="student">student</option>
                      <option value="teacher">teacher</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td>{r.classes.length ? r.classes.join(', ') : '—'}</td>
                  <td>{r.tests}</td>
                  <td>{r.results}</td>
                  <td className="adm-dim">{r.created_at}</td>
                  <td className="adm-acts">
                    <button
                      className="icon-btn"
                      type="button"
                      title={t('admLoginAs')}
                      onClick={() => impersonate(r.username)}
                    >
                      <LogIn size={16} />
                    </button>
                    <button
                      className="icon-btn"
                      type="button"
                      title={t('admResetPw')}
                      onClick={() => resetPassword(r.username)}
                    >
                      <Key size={16} />
                    </button>
                    <button
                      className="icon-btn danger"
                      type="button"
                      title={t('admDelete')}
                      onClick={async () => {
                        if (!window.confirm(`${t('admDeleteConfirm')}\n${r.username}`)) return
                        try {
                          await api.adminDeleteUsers({ names: [r.username], purge: true })
                          setTick((n) => n + 1)
                        } catch (e) {
                          flash(false, e instanceof Error ? e.message : String(e))
                        }
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={8} className="adm-empty">
                    <User size={16} /> {t('admEmpty')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="muted adm-foot">
          <Check size={14} /> {t('admFootNote')}
        </p>
      </section>
    </div>
  )
}
