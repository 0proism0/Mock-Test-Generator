import { Suspense, useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { useTheme } from '../lib/theme'
import { RouteFallback } from './RouteFallback'
import {
  BarChart2,
  BookOpen,
  Camera,
  Edit3,
  FileText,
  Folder,
  Gamepad2,
  LogIn,
  LogOut,
  Moon,
  PlusSquare,
  School,
  Shield,
  Sun,
  Swords,
  Target,
  Trophy,
  Users,
} from './icons'

interface Tab {
  to: string
  labelKey: string
  icon: ReactNode
  end?: boolean
  /** Hidden until signed in (mirrors the legacy tab bar). */
  authOnly?: boolean
  /** Only shown to role == "admin" (batch account tooling). */
  adminOnly?: boolean
}

const tabs: Tab[] = [
  { to: '/', labelKey: 'tabNew', icon: <PlusSquare size={18} />, end: true },
  { to: '/worksheet', labelKey: 'tabWorksheet', icon: <BookOpen size={18} /> },
  { to: '/photo', labelKey: 'tabPhoto', icon: <Camera size={18} /> },
  { to: '/practice', labelKey: 'tabPractice', icon: <Target size={18} /> },
  { to: '/tests', labelKey: 'tabTests', icon: <FileText size={18} /> },
  { to: '/stats', labelKey: 'tabStats', icon: <BarChart2 size={18} /> },
  { to: '/questions', labelKey: 'tabBank', icon: <Folder size={18} /> },
  { to: '/whiteboard', labelKey: 'tabWhiteboard', icon: <Edit3 size={18} /> },
  { to: '/games', labelKey: 'tabGames', icon: <Gamepad2 size={18} /> },
  { to: '/friends', labelKey: 'tabFriends', icon: <Users size={18} />, authOnly: true },
  { to: '/pk', labelKey: 'tabPK', icon: <Swords size={18} />, authOnly: true },
  { to: '/classes', labelKey: 'tabClasses', icon: <School size={18} />, authOnly: true },
  { to: '/contests', labelKey: 'tabContests', icon: <Trophy size={18} /> },
  { to: '/admin', labelKey: 'tabAdmin', icon: <Shield size={18} />, authOnly: true, adminOnly: true },
]

export function Layout() {
  const { t, lang, setLang } = useI18n()
  const { user, role, ready, logout } = useAuth()
  const { theme, toggle: toggleTheme } = useTheme()
  const visible = tabs.filter(
    (tab) => (!tab.authOnly || user) && (!tab.adminOnly || role === 'admin'),
  )
  const themeLabel = t(theme === 'dark' ? 'themeToLight' : 'themeToDark')
  const [adminBack, setAdminBack] = useState<string | null>(null)
  const [backBusy, setBackBusy] = useState(false)

  useEffect(() => {
    setAdminBack(role === 'admin' ? null : sessionStorage.getItem('mt_admin_sid'))
  }, [role])

  async function backToAdmin() {
    if (!adminBack) return
    setBackBusy(true)
    try {
      await api.adminImpersonateBack(adminBack)
      sessionStorage.removeItem('mt_admin_sid')
      window.location.href = '/admin'
    } catch {
      sessionStorage.removeItem('mt_admin_sid')
      setAdminBack(null)
      setBackBusy(false)
    }
  }

  return (
    <>
      {adminBack && user && (
        <div className="imp-bar">
          <span>
            {t('admImpersonating')} <b>{user}</b>
          </span>
          <button type="button" className="btn ghost" onClick={backToAdmin} disabled={backBusy}>
            <Shield size={14} /> {t('admBackToAdmin')}
          </button>
        </div>
      )}
      <header className="top">
        <div className="container" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Edit3 size={20} />
              MockTest Maker
            </h1>
            <p>{t('headerSubtitle')}</p>
          </div>
          <div className="user-area">
            {ready &&
              (user ? (
                <>
                  <span className="user-name">{user}</span>
                  <button type="button" className="link" onClick={() => void logout()}>
                    <LogOut size={14} />
                    {t('logout')}
                  </button>
                </>
              ) : (
                <NavLink to="/login" className="link">
                  <LogIn size={14} />
                  {t('login')}
                </NavLink>
              ))}
          </div>
        </div>
      </header>
      <nav className="tabs">
        {visible.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end ?? false}
            className={({ isActive }) => (isActive ? 'active' : '')}
          >
            {tab.icon}
            <span>{t(tab.labelKey)}</span>
          </NavLink>
        ))}
        <div className="lang-toggle">
          <span role="button" tabIndex={0} className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
            EN
          </span>
          <span role="button" tabIndex={0} className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>
            中文
          </span>
        </div>
        <button
          type="button"
          className="theme-toggle"
          onClick={toggleTheme}
          title={themeLabel}
          aria-label={themeLabel}
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </nav>
      <main className="container">
        <Suspense fallback={<RouteFallback />}>
          <Outlet />
        </Suspense>
      </main>
    </>
  )
}
