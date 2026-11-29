// Same-origin JSON API client for app/server.py.
// In dev, Vite proxies /api to the stdlib Python server (see vite.config.ts).
// In prod, the Python server serves both this SPA and the /api routes.
//
// Views should call these functions instead of using fetch() directly.

export interface Me {
  user: string | null
  role?: string
  school?: string
}

// --- admin panel (batch account management) --------------------------------

export interface AdminUserRow {
  username: string
  role: string
  school: string
  created_at: string
  classes: string[]
  tests: number
  results: number
}

export interface AdminClass {
  code: string
  name: string
  teacher: string
  count: number
}

export interface AdminUsers {
  total: number
  users: AdminUserRow[]
  classes: AdminClass[]
}

export interface AdminCreateBody {
  prefix: string
  start?: number
  count?: number
  digits?: number
  password?: string
  role?: string
  school?: string
  class_code?: string
}

export interface AdminCreateResult {
  ok: boolean
  created: string[]
  skipped: string[]
  password: string
}

export interface AdminUpdateBody {
  user: string
  password?: string
  role?: string
  school?: string
  class_code?: string
}

export interface BuildGit {
  available: boolean
  head: string
  head_short: string
  subject: string
  author: string
  time: string
  time_ts: number | null
  branch: string
  dirty: number
  untracked: number
  error: string
}

export interface BuildServer {
  pid: number
  started_at: string
  started_ts: number
  uptime_s: number
  python: string
  port: string
  source_at: string
  /** the running process is older than the code on disk */
  code_stale: boolean
}

export interface BuildLast {
  at: string
  at_ts: number
  ok: boolean
  ms: number
  tail: string
  by?: string
}

export interface BuildWeb {
  dist_at: number
  dist_at_text: string
  src_at: number
  src_at_text: string
  /** sources are newer than the built bundle */
  stale: boolean
  building: boolean
  build_started_s: number | null
  last: BuildLast | null
}

export interface BuildDev {
  supervisor: boolean
  supervisor_pid: number | null
  reload: boolean
  auto_build: boolean
  server_pid: number | null
  server_started_at: string
  restarts: number
  builds: number
  last_event: string
  updated_at: string
  alive: boolean
}

export interface BuildInfo {
  now: string
  git: BuildGit
  server: BuildServer
  web: BuildWeb
  dev: BuildDev
}

export interface Bank {
  slug: string
  /** null for single-round competitions; otherwise the round name. */
  round: string | null
  name: string
  category?: string
  family?: string
  n_questions: number
  time_limit_min?: number
  ready?: boolean
  total_variants?: number
  positions_covered?: number
  tests_remaining?: number
  tests_total?: number
  real?: boolean
  /** Bank versions this competition can be generated from (1 = classic, 2 = figure bank). */
  versions?: number[]
  /** Eligible questions in the figure bank (0 when that bank is not installed). */
  v2_variants?: number
  /** How many of those questions carry a figure. */
  v2_figures?: number
}

export interface TestSummary {
  id: string
  title: string
  competition: string
  n_questions: number
  time_limit_min?: number | null
}

export interface WorksheetQuestion {
  n: number
  question: string
  choices: string[]
  answer: string
  solution: string
  points: number
}

export interface Worksheet {
  id: string
  title: string
  owner: string
  created_at: string
  questions: WorksheetQuestion[]
  total_points: number
}

export interface WorksheetSummary {
  id: string
  title: string
  n_questions: number
  created_at: string
}

// photo -> paper (see app/photo_import.py on the server)
export interface PhotoFigure {
  kind?: string
  state?: string
  placement?: string
  src?: string
  width?: number
  height?: number
  alt?: string
  sha256?: string
}

export interface PhotoQuestion {
  n: number
  type: string
  question: string
  choices?: Record<string, string>
  answer?: string | null
  solution?: string
  points?: number
  figure?: PhotoFigure
}

export interface PhotoPaper {
  format_version: string
  paper_version: number
  id: string
  title: string
  total_points: number
  questions: PhotoQuestion[]
  'x-page'?: { file: string; width: number; height: number }
}

export interface PhotoProblem {
  level: string
  code: string
  message: string
}

// One detected block from the OCR model (stage 1).
export interface PhotoBlock {
  page: number
  kind: string
  level: number | null
  bbox: [number, number, number, number]
  text: string
}

export interface PhotoOcrResult {
  ok: boolean
  id: string
  width: number
  height: number
  ms: number
  count: number
  raw: string
  blocks: PhotoBlock[]
}

export interface PhotoImportResult {
  ok: boolean
  id: string
  ms?: number
  paper: PhotoPaper
  errors: number
  warnings: number
  problems: PhotoProblem[]
  ocr?: { ms: number; count: number; raw: string; blocks: PhotoBlock[] }
}

export interface PracticeLevelStats {
  best_pct: number
  best_time: number | null
  sessions: number
  streak: number
}

export type PracticeStats = Record<string, Record<string, PracticeLevelStats>>

export interface Announcement {
  title?: string
  date?: string
  body?: string
}

export interface TestResult {
  test_id: string
  title: string
  competition: string
  score: number
  total: number
  answered: number
  duration_s?: number
  submitted_at: string
  user: string
}

export interface Friend {
  username: string
  online: boolean
}

export interface FriendsData {
  friends: Friend[]
  incoming: string[]
  outgoing: string[]
}

export interface ChatMessage {
  ts: number
  frm: string
  text: string
}

export interface PkScore {
  done: boolean
  score: number | null
  total: number | null
  answered: number
}

/** 1v1 duel view (server pk_game_view). */
export interface PkDuel {
  id: string
  mode?: 'duel'
  opponent: string
  me: string
  role: 'challenger' | 'opponent'
  slug: string
  difficulty: string
  status: string
  created_at?: string
  test_id?: string
  my: PkScore
  their: PkScore
  winner?: 'me' | 'them' | 'draw'
}

export interface PkStanding {
  user: string
  done: boolean
  score: number | null
  total: number | null
  duration_s: number | null
  answered: number
}

/** Race view (server pk_race_view). */
export interface PkRace {
  id: string
  mode: 'race'
  host: string
  me: string
  is_host: boolean
  slug: string
  difficulty: string
  status: string
  created_at?: string
  test_id?: string
  players: string[]
  accepted: string[]
  invited: string[]
  standings: PkStanding[]
  winner: string | null
}

export type PkGame = PkDuel | PkRace

export interface ClassInfo {
  code: string
  name: string
  school?: string
  teacher?: string
  students?: string[]
}

export interface ClassReport {
  class_id: string
  student: string
  test_id: string
  title: string
  competition: string
  score: number
  total: number
  pct: number | null
  answered: number
  duration_s?: number
  submitted_at: string
}

/** Thrown for any non-2xx response; `status` mirrors the HTTP code, message is the server's `error`. */
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
}

async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    credentials: 'same-origin',
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `${res.status} ${res.statusText}`
    throw new ApiError(res.status, message)
  }
  return data as T
}

const post = <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body })

export interface TaxonomyNode {
  en: string
  zh: string
  /** Depth in the taxonomy tree: 1 = domain, 2 = topic, 3 = tag. */
  level: number
}

/** Label map for the topic taxonomy; questions reference these ids. */
export interface Taxonomy {
  id: string
  version?: string
  name?: { en?: string; zh?: string }
  nodes: Record<string, TaxonomyNode>
}

/** One answered question, as posted with a test result and stored per attempt. */
export interface MasteryItem {
  n: number
  qid?: string
  /** Taxonomy id of the primary topic, e.g. `plane_geometry.triangles`. */
  topic?: string
  /** amc20 difficulty level (1-60). */
  level?: number
  type?: string
  correct: boolean
}

/** One difficulty bucket inside a topic, e.g. bucket "6-10". */
export interface MasteryCell {
  bucket: string
  mastery: number | null
  n: number
  wins: number
}

export interface MasteryTopic {
  id: string
  en: string | null
  zh: string | null
  mastery: number | null
  accuracy: number | null
  n: number
  cells: MasteryCell[]
}

export interface MasteryDomain {
  id: string
  en: string | null
  zh: string | null
  mastery: number | null
  accuracy: number | null
  n: number
  /** Rasch estimate on the amc20 scale, null while there is too little evidence. */
  level: number | null
  band: string | null
  topics: MasteryTopic[]
}

export interface MasteryRating {
  level: number
  band: string | null
  theta: number
  se: number
  ci: [number, number]
  n: number
}

export interface MasteryWeakSpot {
  domain: string
  topic: string
  en: string | null
  zh: string | null
  bucket: string
  mastery: number | null
  n: number
}

/** `GET /api/mastery`: decayed accuracy per area/topic/bucket plus one rating. */
export interface Mastery {
  model: {
    name: string
    scale: string
    anchor: number
    levels_per_logit: number
    decay: number
    decay_rule: string
    prior: [number, number]
    generated_at: string
  }
  totals: {
    attempts: number
    answered: number
    correct: number
    accuracy: number | null
    decayed_n: number
    first_at: string | null
    last_at: string | null
  }
  rating: MasteryRating | null
  domains: MasteryDomain[]
  buckets: MasteryCell[]
  weakest: MasteryWeakSpot[]
}

/** One question as returned by the bank browser (`GET /api/questions`). */
export interface QuestionRow {
  /** Stable "slug:version:qid" key for React lists. */
  id: string
  qid: string
  /** Bank file stem, e.g. `amc12_A` or `amc12` for the v2 figure bank. */
  bank: string
  slug: string
  /** 1 = classic bank, 2 = figure bank. */
  version: number
  /** Display name from COMP_META, e.g. `AMC 12`. */
  competition: string
  set: string
  position: number | null
  source: string
  type: string
  points: number | null
  question: string
  question_zh: string
  choices: string[]
  answer: string
  solution: string
  solution_zh: string
  /** Topic id (taxonomy) the classifier picked, e.g. `algebra.substitution`. */
  primary: string | null
  /** Level-1 domain of `primary`. */
  domain: string | null
  /** All topic ids this question is tagged with (primary first, roughly). */
  tags: string[]
  /** Difficulty on the amc20 scale (20 = average AMC 12 #25); null when unclassified. */
  level: number | null
  band: string | null
  has_figure: boolean
  figure: { src?: string; alt?: string; width?: number; height?: number; kind?: string } | null
  has_solution: boolean
}

export interface QuestionFacets {
  all: number
  competition: Record<string, number>
  competition_labels: Record<string, string>
  domain: Record<string, number>
  level: Record<string, number>
  type: Record<string, number>
}

export interface QuestionPage {
  total: number
  limit: number
  offset: number
  counts: QuestionFacets
  items: QuestionRow[]
}

export interface QuestionQuery {
  q?: string
  comp?: string
  v?: string
  domain?: string
  topic?: string
  level_min?: string
  level_max?: string
  type?: string
  figure?: boolean
  classified?: boolean
  sort?: string
  limit?: number
  offset?: number
}

/** One row of reports.jsonl, as served by GET /api/reports. */
export interface ReportRow {
  id: string
  qid: string
  reason: string
  note?: string
  bank?: string
  version?: number
  source?: string
  competition?: string
  user?: string | null
  created_at?: string
  status?: string
}

/** Payload of POST /api/report; reason must be one of the server's REPORT_REASONS. */
export interface ReportBody {
  qid: string
  reason: string
  note?: string
  bank?: string
  version?: number
  source?: string
  competition?: string
  question?: string
}

// contests (OI-style: an admin publishes a frozen paper, everyone races the clock)
export interface ContestPaperInfo {
  competition?: string
  title?: string
  n_questions?: number
  total_points?: number
  bank_version?: number
  slug?: string
}

export interface ContestCard {
  id: string
  title: string
  description: string
  mode: 'solo' | 'team'
  visibility: 'public' | 'private'
  submissions: 'single' | 'multiple'
  status: 'draft' | 'published' | 'closed'
  state: 'pending' | 'running' | 'closed'
  seconds_left: number
  start_at?: string | null
  end_at?: string | null
  duration_min: number
  team_size?: number
  paper: ContestPaperInfo
  participants: number
  joined: boolean
  teams: Record<string, number>
  created_by?: string
  created_at?: string
  submission_count: number
  is_admin: boolean
}

export type ContestProblemStatus = 'ac' | 'wa' | 'none'

export interface ContestProblem {
  n: number
  label: string
  points: number
  status: ContestProblemStatus
}

export interface ContestColumn {
  n: number
  label: string
  points: number
}

export interface ContestEntry {
  rank: number
  user: string
  nick?: string
  team?: string | null
  score: number
  total: number
  answered?: number
  solved?: number
  problems?: ContestProblem[]
  duration_s: number
  attempts: number
  at?: string
}

export interface ContestTeamRow {
  rank: number
  team: string
  score: number
  total: number
  members: string[]
  attempts: number
  duration_s: number
  solved?: number
  problems?: ContestProblem[]
}

export interface ContestDetail extends ContestCard {
  participants_list: string[]
  teams_detail: Record<string, string[]>
  paper_detail?: {
    id: string
    title: string
    competition: string
    time_limit_min: number
    n_questions: number
  } | null
  my_attempts: ContestEntry[]
  leaderboard: ContestEntry[]
  team_board?: ContestTeamRow[]
  columns?: ContestColumn[]
}

export interface ContestQuestion {
  n: number
  qid?: string
  source?: string
  question: string
  question_zh?: string
  choices?: Record<string, string>
  type?: string
  points?: number
  figure?: { src?: string; alt?: string; width?: number; height?: number }
  classification?: { primary?: string | null }
  difficulty?: { level?: number; band?: string }
}

export interface ContestPaperResponse {
  ok: boolean
  state?: string
  seconds_left?: number
  attempts?: number
  closed?: boolean
  last?: { score: number; total: number; at?: string } | null
  test?: {
    id: string
    title: string
    competition: string
    instructions: string
    time_limit_min: number
    questions: ContestQuestion[]
  }
}

export interface ContestSubmitResult {
  ok: boolean
  score: number
  total: number
  attempts: number
  rank: number
  leaderboard: ContestEntry[]
}

export interface ContestCreateBody {
  title: string
  description?: string
  slug: string
  round?: string | null
  version?: 1 | 2
  duration_min?: number
  mode?: 'solo' | 'team'
  visibility?: 'public' | 'private'
  submissions?: 'single' | 'multiple'
  team_size?: number
  start_at?: string | null
  end_at?: string | null
}

export const api = {
  // identity
  me: () => request<Me>('/api/me'),
  login: (username: string, password: string) =>
    post<{ ok: boolean; user: string }>('/api/login', { username, password }),
  register: (username: string, password: string, role: string, school?: string) =>
    post<{ ok: boolean; user: string }>(
      '/api/register',
      school ? { username, password, role, school } : { username, password, role },
    ),
  logout: () => post<{ ok: boolean }>('/api/logout'),

  // banks / tests / results
  banks: () => request<Bank[]>('/api/banks'),
  taxonomy: () => request<Taxonomy>('/api/taxonomy'),
  /** Bank browser: search + filter over every question on disk (paged). */
  questions: (query: QuestionQuery = {}) => {
    const params = new URLSearchParams()
    const put = (key: string, value: string | number | boolean | undefined) => {
      if (value === undefined || value === '') return
      params.set(key, String(value))
    }
    put('q', query.q)
    put('comp', query.comp)
    put('v', query.v)
    put('domain', query.domain)
    put('topic', query.topic)
    put('level_min', query.level_min)
    put('level_max', query.level_max)
    put('type', query.type)
    put('figure', query.figure ? 1 : '')
    put('classified', query.classified ? 1 : '')
    put('sort', query.sort)
    put('limit', query.limit)
    put('offset', query.offset)
    const qs = params.toString()
    return request<QuestionPage>(`/api/questions${qs ? `?${qs}` : ''}`)
  },
  tests: () => request<TestSummary[]>('/api/tests'),
  test: (id: string) => request<unknown>(`/api/test/${id}`),
  generate: (slug: string, round?: string | null, version?: 1 | 2) =>
    request<{ ok: boolean; id: string; bank_version?: number; fallback?: boolean }>(
      `/api/generate/${slug}${round ? `/${encodeURIComponent(round)}` : ''}${version === 2 ? '?v=2' : ''}`,
    ),
  results: () => request<TestResult[]>('/api/results'),
  stats: () => request<unknown>('/api/stats'),
  mastery: () => request<Mastery>('/api/mastery'),
  submitResult: (payload: {
    test_id: string
    title: string
    competition: string
    score: number
    total: number
    answered: number
    duration_s: number
    /** Per-question outcomes; without these the mastery page has nothing to chew on. */
    items?: MasteryItem[]
  }) => post<{ ok: boolean; guest?: boolean }>('/api/result', payload),
  announcements: () => request<{ announcements: Announcement[] }>('/api/announcements'),

  // friends / chat
  friends: () => request<FriendsData>('/api/friends'),
  friendsBadge: () => request<{ count: number }>('/api/friends/badge'),
  friendAction: (action: 'request' | 'accept' | 'decline' | 'remove', username: string) =>
    post<{ ok: boolean }>(`/api/friends/${action}`, { username }),
  chat: (username: string, since = 0) =>
    request<{ messages: ChatMessage[]; online: boolean }>(`/api/chat/${username}?since=${since}`),
  chatSend: (username: string, text: string) =>
    post<{ ok: boolean; message: ChatMessage }>(`/api/chat/${username}`, { text }),

  // pk battles
  pk: () => request<{ games: PkGame[]; levels: string[] }>('/api/pk'),
  pkInvites: () => request<{ count: number; invites: unknown[] }>('/api/pk/invites'),
  pkGame: (id: string) => request<unknown>(`/api/pk/${id}`),
  pkChallenge: (payload: {
    mode: 'duel' | 'race'
    slug: string
    difficulty: string
    opponent?: string
    opponents?: string[]
  }) => post<{ ok: boolean; id: string }>('/api/pk/challenge', payload),
  pkRespond: (game_id: string, accept: boolean) =>
    post<{ ok: boolean; test_id?: string }>('/api/pk/respond', { game_id, accept }),
  pkStart: (game_id: string) => post<{ ok: boolean; test_id: string }>('/api/pk/start', { game_id }),

  // classes
  classes: () => request<{ teaching: ClassInfo[]; joined: ClassInfo[] }>('/api/classes'),
  classCreate: (name: string, code: string) => post<{ ok: boolean; code: string }>('/api/class/create', { name, code }),
  classJoin: (code: string) => post<{ ok: boolean; name: string; school: string }>('/api/class/join', { code }),
  classReports: (code: string) => request<{ reports: ClassReport[] }>(`/api/class/${code}/reports`),

  // worksheets (upload a txt/md/json file -> printable worksheet)
  worksheetGenerate: (body: { filename: string; data_b64: string }) =>
    post<Worksheet>('/api/worksheet/generate', body),
  worksheet: (id: string) => request<Worksheet>(`/api/worksheet/${id}`),
  worksheets: () => request<WorksheetSummary[]>('/api/worksheets'),

  // photo -> paper (OCR a photographed worksheet)
  photoImport: (body: { filename: string; data_b64: string; use_llm?: boolean }) =>
    post<PhotoImportResult>('/api/photo/import', body),
  // stage 1: OCR only, returns the detected blocks so the UI can show them live
  photoOcr: (body: { filename: string; data_b64: string }) =>
    post<PhotoOcrResult>('/api/photo/ocr', body),
  // stage 2: structure the blocks already saved for that photo id
  photoStructure: (body: { id: string; use_llm?: boolean }) =>
    post<PhotoImportResult>('/api/photo/structure', body),
  photoPaper: (id: string) => request<PhotoPaper>(`/api/photo/paper/${id}`),

  // practice drills
  practice: () => request<PracticeStats | { guest: true }>('/api/practice'),
  practiceSave: (body: { drill: string; level: string; pct: number; time_s: number; correct: number; total: number }) =>
    post<{ ok: boolean; stats: PracticeStats; new_best_pct: boolean; new_best_time: boolean }>(
      '/api/practice',
      body,
    ),

  // "report a problem" on a question (stored in reports.jsonl on the server)
  report: (body: ReportBody) => post<{ ok: boolean; id: string }>('/api/report', body),
  /** Reports the signed-in user filed, newest first. */
  reports: (limit = 50) => request<{ reports: ReportRow[]; count: number }>(`/api/reports?mine=1&limit=${limit}`),

  // admin panel (batch account management for competition dry runs)
  adminUsers: (params: { q?: string; role?: string; class?: string; limit?: number; offset?: number } = {}) => {
    const qs = new URLSearchParams()
    if (params.q) qs.set('q', params.q)
    if (params.role) qs.set('role', params.role)
    if (params.class) qs.set('class', params.class)
    if (params.limit) qs.set('limit', String(params.limit))
    if (params.offset) qs.set('offset', String(params.offset))
    const tail = qs.toString()
    return request<AdminUsers>(`/api/admin/users${tail ? `?${tail}` : ''}`)
  },
  adminCreateUsers: (body: AdminCreateBody) => post<AdminCreateResult>('/api/admin/users', body),
  adminUpdateUser: (body: AdminUpdateBody) => post<{ ok: boolean; user: string }>('/api/admin/user/update', body),
  adminDeleteUsers: (body: { names: string[]; purge?: boolean }) =>
    post<{ ok: boolean; removed: string[]; purged: boolean }>('/api/admin/users/delete', body),
  adminResetUsers: (body: { names: string[] }) =>
    post<{ ok: boolean; reset: string[] }>('/api/admin/users/reset', body),
  /** Switch the session cookie to another account; `back` is the admin's own sid. */
  adminImpersonate: (user: string) =>
    post<{ ok: boolean; user: string; back: string | null }>('/api/admin/impersonate', { user }),
  adminImpersonateBack: (sid: string) =>
    post<{ ok: boolean; user: string }>('/api/admin/impersonate/back', { sid }),
  /** Build / version card: git HEAD, process age, frontend staleness. */
  adminBuild: () => request<BuildInfo>('/api/admin/build'),
  adminRebuild: () =>
    post<{ ok: boolean; building: boolean; error?: string }>('/api/admin/build/rebuild', {}),

  // contests (OI-style)
  contests: () => request<{ contests: ContestCard[]; is_admin: boolean }>('/api/contests'),
  contest: (id: string) => request<ContestDetail>(`/api/contest/${id}`),
  contestPaper: (id: string) => request<ContestPaperResponse>(`/api/contest/${id}/paper`),
  contestLeaderboard: (id: string) =>
    request<{
      leaderboard: ContestEntry[]
      team_board: ContestTeamRow[]
      state: string
      seconds_left: number
      updated_at?: string
    }>(`/api/contest/${id}/leaderboard`),
  contestCreate: (body: ContestCreateBody) =>
    post<{ ok: boolean; contest: ContestCard }>('/api/contest/create', body),
  contestUpdate: (id: string, body: Partial<ContestCreateBody>) =>
    post<{ ok: boolean; contest: ContestCard }>(`/api/contest/${id}/update`, body),
  contestPublish: (id: string) =>
    post<{ ok: boolean; contest: ContestCard }>(`/api/contest/${id}/publish`, {}),
  contestClose: (id: string) =>
    post<{ ok: boolean; contest: ContestCard }>(`/api/contest/${id}/close`, {}),
  contestDelete: (id: string) => post<{ ok: boolean }>(`/api/contest/${id}/delete`, {}),
  contestJoin: (id: string) =>
    post<{ ok: boolean; contest: ContestCard }>(`/api/contest/${id}/join`, {}),
  contestInvite: (id: string, users: string[], team?: string) =>
    post<{ ok: boolean; added: string[]; missing: string[]; contest: ContestCard }>(
      `/api/contest/${id}/invite`,
      { users, team },
    ),
  contestTeams: (id: string, teams: Record<string, string[]>) =>
    post<{ ok: boolean; contest: ContestCard }>(`/api/contest/${id}/teams`, { teams }),
  /** Server-side grading: the paper we render has no answers, so this is the only judge. */
  contestSubmit: (id: string, body: { answers: Record<string, string>; duration_s: number }) =>
    post<ContestSubmitResult>(`/api/contest/${id}/submit`, body),
}
