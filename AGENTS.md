# AGENTS.md

给接手的 agent 看的落地说明。目标是：**读完这一页就能跑起来、知道东西在哪、不踩已经踩过的坑。**
人看的项目介绍在 `README.md`；试卷格式规范在 `docs/paper-format.md`（当前 v1.1）；
题目分类法词表在 `taxonomy/amc-v1.json`（3 层：板块 → 考点 → 题型标签）。

---

## 1. 这是什么

竞赛数学的**模拟卷生成器 + 在线做题站**。

- 后端：`app/server.py`，**单文件、纯 Python 标准库、零依赖**（Flask 没被用到，别被 `requirements.txt` 误导）。
- 前端：`app/web/`，React 19 + TypeScript 6 + Vite 8，构建产物 `app/web/dist` 由 `server.py` 在 `/` 直接托管。
- 老界面：`app/static/index.html`（vanilla JS），`dist` 不存在时兜底，也可直接访问 `/legacy`。
- 题库：`bank/` 下的 JSON，**不联网、不调用模型**，生成试卷时只是分层随机抽题，题干一字不改。

## 2. 60 秒跑起来

```powershell
python app/server.py                     # 后端，默认 http://localhost:8020
pwsh scripts/build.ps1                   # 或 scripts\build.bat / sh scripts/build.sh —— 构建 React（需要 Node 20+）
pwsh scripts/start.ps1 -Dev              # 或 scripts\start.bat dev —— API :8020 + Vite HMR :5173
pwsh scripts/watch.ps1                   # 改了前端不想开 dev server 时：持续重建 dist
```

端口：默认 **8020**，用环境变量 `MOCKTEST_PORT` 覆盖。改端口只改 `app/server.py:40` 的默认值即可——
`app/web/vite.config.ts`、三套 `scripts/start.*` 都从同一个环境变量读，别再各处硬编码。

开发时（推荐）：热重载 + 自动构建

```powershell
python scripts/dev.py        # 或 scripts\dev.bat
```

它把 `app/server.py` 当子进程跑：`app/**/*.py` 变了就重启后端（约 1 秒），
`app/web/src/**`（以及 `vite.config.ts` / `package.json` / `index.html`）变了就跑 `npm run build`
（防抖 1.5 秒、单飞，构建期间不会重复触发）。状态写进 `dev_state.json`（gitignored），
管理面板的「构建与版本」卡片读它。可选参数：`--no-build`、`--no-reload`、`--port 8030`。
不开它也能正常跑，只是没有自动重启、面板上会显示「热重载 未开启」。

常见一次性自检：

```powershell
cd app/web; npx tsc -b ; npm run build   # 类型 + 构建
curl http://127.0.0.1:8020/api/banks     # 后端活着吗（200 且返回 ~25 张卡）
```

## 3. 仓库地图

| 路径 | 是什么 |
|---|---|
| `app/server.py` | 全部后端：HTTP 路由、认证、题库加载、组卷、统计、PK、班级、学校文档、练习 |
| `app/web/src/` | React 前端（见 §6） |
| `app/web/dist/` | 构建产物，gitignore，由 server 托管 |
| `app/static/index.html` | 老 UI，兜底 |
| `app/latex_wrap.py` | 帮老 UI 包 LaTeX 的小工具 |
| `bank/<slug>_<set>.json` | **题库真源**：`{competition, set, variants[]}` |
| `bank/<slug>_<set>.v1.json` | 同一批题按试卷格式 v1.0 迁移的副本（加 `qid`、规范化 `type`、`has_diagram`→`figure` 占位） |
| `bank/v2/*.json` + `bank/v2/figures/*.svg` | **含图题库**（amc10 / amc12），导入源在仓库外，见 §4.3 |
| `tests/` | 已生成的试卷 JSON（**受控文件，146 个，别乱删**） |
| `schema/`, `examples/`, `docs/paper-format.md` | 试卷 JSON 格式 v1.1 的规范 / Schema / 示例 / 文档（`paper-1.0.schema.json` 冻结保留） |
| `taxonomy/amc-v1.json` | AMC 考点分类体系：8 板块 / 86 考点 / 339 题型标签（共 433 节点），`classification` 只引它的 id，不复制词表 |
| `classifier/` | 题库自动分类 + 难度评级（本地大模型），见 `classifier/README.md`、`classifier/SCHEMES.md` |
| `scripts/` | 构建、启动、校验、迁移、导入脚本（每个都有 `.ps1/.bat/.sh` 三套或单份 Python） |
| `scraper/` | 抓题流水线（AoPS wiki、官方 PDF），当前与实际 bank 之间有断链，见 §12 |
| `competitions.yaml` | 竞赛注册表（分类、来源适配器、状态） |
| `screenshots/` | **放截图的地方**，见 §11 |

被 gitignore 的运行时数据（都在仓库根，**绝不提交**）：`users.json`、`sessions.json`、
`friends.json`、`messages.jsonl`、`classes.json`、`class_reports.jsonl`、`school_docs.json`、
`school_docs/`、`worksheets/`、`pk/`、`users/`、`results.jsonl`、`*.log`。

## 4. 数据模型

### 4.1 题库（bank v1，经典库）

```json
{ "competition": "amc10", "set": "A",
  "variants": [ { "position": 1, "source": "AMC 10 2003 Problem 4",
                  "question": "...", "choices": ["...", ...],
                  "answer": "B", "solution": "...",
                  "type": "multiple_choice", "points": 6 } ] }
```

- `position` = 原卷题号。组卷就靠它：**第 N 题只从各年原卷第 N 题里抽**，难度梯度天然保留。
- `type` 枚举：`multiple_choice` / `integer_answer` / `numeric` / `proof`。
- 缺 `solution` 或 `answer` 的题不参与常规抽题；某一位置凑不出候选就整卷 400（不出半套卷）。

### 4.2 试卷（paper format v1.1）

`docs/paper-format.md` 是完整规范，`schema/paper-1.1.schema.json` 是机器可校验版
（`paper-1.0.schema.json` 冻结保留，校验器同时接受 `1.0` / `1.1`）。两个版本号分工：

- `format_version`（结构版本，`1.x` 只增字段不破坏）——改结构时动它。
- `paper_version`（内容版本，整数，每次改卷 +1）——改内容时动它。
- `figure` 三态：缺省 = 无图；`state:"ready"` = 有图（`src` / `inline` 二选一）；
  `state:"placeholder"` = 留位待补（必须有 `width`/`height`/`alt`，不得带 `src`/`inline`）。
- `difficulty` 是**对象**（`level` 必填，**1–20 分制**：20 = 平均的 AMC 12 第 25 题，
  AIME/奥赛题在 20 以上，上限 60；可带 `scale/band/score/method/confidence/components`），
  旧的 `"easy"|"medium"|"hard"` 仍可读。算法见 `classifier/SCHEMES.md`。
- `content_hash` = 对 `questions` 做 `sha256(json.dumps(..., sort_keys=True, separators=(",",":")))`，前缀 `sha256:`；
  算之前剔除 `classification`、`difficulty` 和所有 `x-*`（都是标注/估计，不是内容）。
- `classification`（**v1.1 新增**，详见 `docs/paper-format.md` §4.5）：每题的分类槽位。
  三态：字段缺省/null = 还没考虑过；`{state:"pending"}` = 排队待分类；
  `{state:"done", primary, tags[]}` = 已分类。`primary` 必须 ∈ `tags`，`tags` 1–8 条带 `weight`。
  词表不在卷子里，顶层只用 `taxonomy: {id: "amc-v1"}` 引一下。
  层级 = id 段数：`combinatorics`(板块) → `combinatorics.lattice_paths`(考点) →
  `combinatorics.lattice_paths.forbidden_points`(题型标签)。`primary` 不可只写板块；
  `methods.*` 是跨板块方法轴，可与任意知识板块同挂。

```powershell
python scripts/validate_paper.py tests\amc8_rand_01.json --legacy-ok   # 校验
python scripts/validate_paper.py <paper> --upgrade                    # 旧卷 → 当前格式（另存 <name>.v1.json）
python scripts/migrate_banks.py --check                               # 校验所有 *.v1.json
python scripts/validate_paper.py <paper> --coverage                   # 分类覆盖率
python scripts/validate_paper.py <paper> --upgrade --mark-pending     # 升级时种待分类占位
```

### 4.3 含图题库（bank v2）

- 内容：`bank/v2/amc10.json`、`bank/v2/amc12.json` + `bank/v2/figures/*.svg`（250+ 张）。
- 来源：`C:\Users\xiang\Projects\AutoAOPS\papers`（仓库外，所以必须提交 `bank/v2/`，无法重跑复现）。
- 重新导入：`python scripts/import_papers.py --source <dir>`（`--dry-run` / `--check`）。
- 服务端：`BANK_V2`、`BANK_VERSIONS = (1, 2)`、`bank_files(slug, version)`、`load_bank(slug, round, version)`、
  `generate_test(..., version=)`；卡片上带 `versions / v2_variants / v2_figures`。
- 前端：`NewTest` 有版本选择框（localStorage `mt_bank_version`），v2 生成失败会**自动回退 v1** 并把
  `fallback: true` 传回，`TestRunner` 显示提示。
- 做题页（`routes/TestRunner.tsx`）的题头有两个徽章：**考点**（`classification.primary`，
  经 `/api/taxonomy` 查 `amc-v1` 的 en/zh 标签；`title` 里列出全部 `tags`）与
  **难度**（`difficulty.level`，显示 `L13 · 中等`，`title` 里有 `amc20` 刻度）。
  未标注的老卷子没有这两个字段，难度徽章回退到按题号猜的旧逻辑。
- **已标注**：每个 variant 都带 `classification`（`amc-v1` 词表 id）与 `difficulty`（1–20 分制对象），
  顶层有 `taxonomy` + `classified_at`。回写用 `python scripts/apply_classification.py`，
  它只搬运这两个字段、绝不改题干；`--check` 判断题库是否落后于 `classifier/out/*_v2.jsonl`。
  `generate_test` 会把这两个字段原样带进生成的试卷。

### 4.4 题库浏览（`/questions`）

- 后端 `GET /api/questions`：把 `bank/*.json`（v1）与 `bank/v2/*.json` 建成一个平铺索引
  （`build_qindex()`，按文件 mtime 缓存，11898 行约 0.3s），支持 `q`（全文，含题干/来源/选项/答案/解析）、
  `comp`、`v`（1/2）、`domain`、`topic`（含子节点前缀）、`level_min`/`level_max`、`type`、
  `figure`、`classified`、`sort`（default/level_asc/level_desc/position）、`limit`（≤200）/`offset`。
  返回 `{total, items, counts:{all, competition, domain, level, type}}`，facets 跟随当前搜索词。
- 前端 `routes/Bank.tsx`（侧栏 Bank）：搜索框 250ms 防抖 + 7 个筛选下拉 + 2 个复选 + 分页（25/页），
  卡片显示难度徽章、考点徽章（经 `/api/taxonomy` 翻译）、题型/库/配图/分值，展开看选项、答案、解析、其余标签。
- v1 题库没有 `classification`/`difficulty`，所以那些卡上只有题型与来源；`--classified` 勾选可只看已标注的 v2 题。
- 每张卡右下角有 **Report a problem**（`components/ReportIssue.tsx`，做题页也挂了同一个控件）：
  选原因（`wrong_statement` / `wrong_answer` / `wrong_solution` / `broken_latex` / `missing_figure` /
  `duplicate_choices` / `not_a_problem` / `other`）+ 可选备注，`POST /api/report` 追加一行到
  `reports.jsonl`（**gitignored**，含 qid/来源/题干前 400 字，方便离线核对）。
  登录用户可用 `GET /api/reports?mine=1` 回看自己的上报；原因码必须与 `server.py` 的
  `REPORT_REASONS` 和 `ReportIssue.tsx` 的 `REASONS` 三处同步。

### 4.5 掌握度与 rating（`/stats`）

- 数据来源：`POST /api/result` 除整卷聚合外，还存**逐题结果** `items[]`
  （`{n, qid, topic, level, type, correct}`；服务端 `_clean_items()` 只留这几个字段并截断，单卷上限 300 条）。
  做题页提交时自动带上。**旧试卷没有 items，补不回来** —— 只能靠新做的卷子积累。
- 计算全在 `app/mastery.py`（纯标准库，`server.py` 直接 import），接口 `GET /api/mastery`（需登录，未登录 401）。
- 模型三件事：
  1. **衰减**：每条作答权重 `0.85 ** 跨过的月份数`（按月界算），即每月 1 日全部历史作答 ×0.85，一年后约 0.14。
  2. **正确率**：Beta(2,2) 收缩 —— `(答对权重 + 2) / (总权重 + 4)`，所以“1 题答对”读作 75% 而不是 100%。
  3. **rating**：Rasch/logistic，`P(答对) = sigmoid(theta - b)`，`b = (level - 20) / 6`；
     `theta` 用 N(0,1) 先验做加权 MLE（Newton），再换回 1–60 刻度（`level = 20 + 6θ`）并给 95% 区间；
     带难度的作答少于 3 条时 `rating: null`。
- 聚合口径（细 → 粗）：
  - 细格 = `(考点 topic, 难度桶)`，桶为 1–5 / 6–10 / 11–15 / 16–20 / 21–60；
  - 考点掌握度 = 其细格按题量加权平均；板块（第一层 domain）掌握度 = 其考点按题量加权平均；
  - 顶层 `rating` 用全部带难度题的原始作答重算（不经过上面的平均），所以两者不会互相污染。
- 返回：`{model, totals, rating, domains[{id,en,zh,mastery,accuracy,n,level,band,topics[{...,cells}]}], buckets, weakest}`。
- 前端 `routes/Stats.tsx`：顶部 rating（**两位小数**）+ band + 区间 + 题数/正确率/套数；主面板左半是
  难度分段筛选（全部 / 每个桶，按钮上带该桶整体掌握度）+ **第一层 8 个板块的雷达图**（中心显示当前
  筛选档的整体掌握度），右半是同一筛选下的**精确数值表**（板块 / 掌握度条+% / 正确率 / 题量）；
  下面按难度 5 条、最薄弱 5 个细格；二级及以下的考点**不在面板上铺开**（数量太多），旧版汇总折叠在底部。
- 调参都在 `app/mastery.py` 顶部常量：`DECAY`、`PRIOR_WINS/PRIOR_LOSSES`、`BUCKETS`、`ANCHOR`、
  `LEVELS_PER_LOGIT`、`THETA_PRIOR_SD`、`DOMAIN_PRIOR_SD`、`MIN_RATING_ITEMS`。
- **造测试数据**（不用真的做卷子）：`python scripts/simulate_practice.py --user test --tests 12 --accuracy 0.55 --months 6`
  往 `users/<user>/results.jsonl` 追加与 `/api/result` 同构的行（含 `items[]`）。模拟一个 Rasch 学生：
  `P(对) = sigmoid(θ + 板块偏移 − (level−20)/6)`，θ 按 `--accuracy` 反解，所以**预期正确率就是你给的值**；
  `--months` 把作答摊到过去 N 个月（检验衰减），`--spread` 制造板块强弱差（让"最薄弱"有东西可看），
  `--seed` 可复现。`--reset` 只删 `sim_` 开头的行，`--purge` 清空该账号全部结果，
  `--show` / `--show-only` 直接打印模型读数（不写盘）。

### 4.6 图片转试卷（photo → paper v1.1）

- 两个远程模型（都不在仓库里，env 可覆盖）：
  - **OCR**：`OCR_BASE_URL`（默认 `http://192.168.2.185:8000/v1`），模型 `unlimited-ocr-2`，上下文 32768。
    请求形状：`content` 里**图在前**（`image_url` 的 data URI），后面跟一条 `text: "Multi page parsing."`。
    返回块语法 `<BLOCK><类型>(<LEVELn>)?[x0,y0,x1,y1]<FORK>内容`，类型 `title` / `text` / `image`；
    **坐标是各轴独立拉伸到 997 的方框**，换算 `像素 = round(coord / 997 * 边长)`（常量 `OCR_CANVAS`）。
  - **结构化**：`STRUCT_BASE_URL`（默认 `http://192.168.2.198:7863/v1`）+ `STRUCT_API_KEY` + `STRUCT_MODEL=global:hy4flash-free`，
    把 OCR 块整理成题目 JSON（合并断句、按编号切题、拆选项、读 Answer Key、图块挂到相邻题），**禁止改写题目内容**。
- 代码：`app/photo_import.py`（纯标准库：OCR 调用、块解析、正则兜底结构化、LLM 结构化、Answer Key 回填、
  坐标换算、PNG 裁剪——手写 PNG 编解码，8bit 非隔行，与 PIL 像素级一致）；CLI `scripts/photo_to_paper.py`。
- 用法：`python scripts/photo_to_paper.py page.png --out out/paper.json --check`
  （`--no-llm` 只用正则、`--dump-blocks` 看 OCR 块、`--no-figures` 不裁图、`--llm-base/--llm-key/--llm-model` 换模型）。
- 实测：A4 300dpi 15 题页 → prompt ~908 / completion ~1176 / 65 秒，`validate: 0 error 0 warning`；
  1240×1650 含图页 → 图框 `350x278`、`sha256` 写进 JSON。
- 限制：只认「编号开头的题」（`1.` / `2)`），多栏、手写、斜拍、跨页未验证；Answer Key 是唯一答案来源
  （页面上没有 key 就 `answer: null`，校验会报 `choice-answer`）。
- 网页端：侧栏 **Photo**（`/photo`，`routes/Photo.tsx`）——**分两段调用**，页面右边实时显示模型看到了什么：
  1. `POST /api/photo/ocr`（body `{filename, data_b64}`）→ 只跑 OCR，返回
     `{ok, id, width, height, ms, count, raw, blocks:[{page,kind,level,bbox,text}]}`，
     并把原图存成 `worksheets/photo/<id>.orig`、块存成 `<id>.ocr.json`（**gitignored**）。
  2. `POST /api/photo/structure`（body `{id, use_llm}`）→ 用已存的块做结构化 + 裁图，返回
     `{ok, id, ms, paper, errors, warnings, problems}`，落 `<id>.json` + `<id>/*.png`。
  - 页面右栏三页签：**块**（kind/bbox/文本，OCR 一返回就出现）、**原始输出**（模型原文）、**试卷 JSON**；
    左栏是图片 + 进度（OCR → 整理）+「用这些块重新整理」按钮（换个 use_llm 重跑不用重新 OCR）。
  - `POST /api/photo/import` 仍保留（两段连跑，CLI/脚本用），响应额外带 `ocr` 字段。
  - 图走 `GET /api/photo/figure/<id>/<file>.png`，`GET /api/photo/paper/<id>` 可重新取回。
  **注意**：存盘 JSON 里 `figure.src` 是相对路径 `<id>/q01.png`（校验器按 paper 所在目录解析），
  只有 API 响应副本才改写成 `/api/photo/figure/...`。
- 表格：OCR 会把表格吐成 `<table>xf(x)03254769</table>`（单元格无分隔符），`STRUCT_PROMPT` 要求模型
  重建成合法 HTML 表格（`<tr><th>` 表头 + `<tr><td>` 数据行），前端 `.ph-stem table` 有边框样式。
  正则兜底路径不会重建表格，只保留原标签。
- 一次一张图；多页/整本、人工校对页还没做。

### 4.7 管理面板（批量账号，`/admin`）

专门给「比赛功能测试」造数据用：一次建几十个号、批量清空、快速切换身份。

- **权限**：`users.json` 里 `role == "admin"` 才能进。提权用命令行（不通过网页，避免线上提权入口）：
  ```powershell
  python scripts/admin_cli.py list                 # 看所有账号
  python scripts/admin_cli.py promote <user>       # 提为管理员
  python scripts/admin_cli.py demote <user>        # 降回学生
  python scripts/admin_cli.py create <user> <pwd> [role]
  ```
  侧栏的「管理」标签只在 `role === "admin"` 时出现（`Layout.tsx` 的 `adminOnly`）。
- **接口**（全部 403 拦非管理员；body 都是 JSON）：
  - `GET /api/admin/users?q=&role=&class=&limit=&offset=` → `{total, users:[{username, role, school,
    created_at, classes, tests, results}], classes:[{code, name, teacher, count}]}`。
  - `POST /api/admin/users` → 批量建号 `{prefix, start, count, digits, password, role, school, class_code}`，
    名字形如 `cmp001`；已存在的跳过（幂等，可反复跑）；`class_code` 存在时顺手把新号加进班级。
  - `POST /api/admin/user/update` → `{user, password?, role?, school?, class_code?}`（改密 / 改角色 / 转班）。
  - `POST /api/admin/users/delete` → `{names[], purge}`（`purge: true` 连 `users/<name>/` 一起删）。
  - `POST /api/admin/users/reset` → `{names[]}` 只清试卷与成绩记录，账号保留（比赛前重置）。
  - `POST /api/admin/impersonate` → `{user}`，**服务端直接把 session cookie 换成目标账号**，响应带
    `back`（管理员自己的 sid）；前端把它存进 `sessionStorage['mt_admin_sid']`，
    `POST /api/admin/impersonate/back {sid}` 换回来，顶部会出现「切回管理员」提示条。
- **构建与版本卡片**（面板顶部，每 5 秒轮询、构建中 1.2 秒）：git HEAD（短 hash + 提交时间 + subject +
  分支 + 已修改/未跟踪文件数）、当前服务进程（pid / 端口 / 运行时长 / **代码是否比进程新**）、
  热重载状态（读 `dev_state.json`，没开 `scripts/dev.py` 时显示未开启）、前端产物
  （上次构建时间、耗时、成功与否、**源码是否比产物新**）。
  - `GET /api/admin/build` → `{now, git, server, web, dev}`，由 `app/devtools.py` 组装。
  - `POST /api/admin/build/rebuild` → 后台线程跑 `npm run build` 立即返回，结果写
    `app/web/dist/.build-stamp.json`，面板轮询即可看到进度。卡片上的「重新构建前端」按钮就是它。
  - 注意 npm 必须用 `[COMSPEC, "/c", "npm", "run", "build"]` 这种形式调用：传带引号的
    `"npm.cmd"` 会让 cmd 用空的 `%~dp0` 解析 shim，报
    `Cannot find module ...\app\web\node_modules\npm\bin\npm-cli.js`。
- 删号会同时删掉 sessions、从所有班级的 `students` 里移除。
- `users.json` / `sessions.json` / `classes.json` 都是 gitignored 的运行时数据，改坏了从 git 里恢复不了。

### 4.8 比赛（OI 式，`/contests`）

管理员建赛 → 发布 → 参赛者取卷盲跑 → 提交（服务端判分）→ 实时排行榜。

- 存储：`contests/<cid>.json`（比赛定义 + 冻结的试卷）与 `contests/<cid>.subs.jsonl`（每次提交），
  整个 `contests/` 已 gitignore。
- 配置项：`mode`（solo / team）、`visibility`（public / private）、`submissions`（single / multiple）、
  `slug` + `round` + `version`（从题库选卷）、`duration_min`、`start_at` / `end_at`、`team_size`。
- 发布时才真正组卷（`generate_test(..., save=False)`），试卷冻结进 contest JSON，**不污染受控 `tests/`**。
- 取卷走 `contest_paper_view()`，**剔除 `answer` / `solution`**；已结束或单次提交已交过时只回分数，
  不回逐题对错（否则等于发答案）。
- 提交由服务端 `_grade_answer()` 判分（不信任前端），同时写一条普通 result 进
  `users/<u>/results.jsonl`（`test_id = "contest_<cid>"`，带 `items`）⇒ **自动算进 rating 与掌握度**。
- 排行榜：solo 每人取最好一次（分数高优先、同分时长短优先）；team 按队伍累加成员最好成绩。
  前端每 5 秒轮询 `/api/contest/<id>/leaderboard`。
- 榜单是 **OI 式 RankList**：`Rank | User | Nick | Solved | Mark | A B C …`，每题一格，
  绿 = 通过（`ac`）、红 = 答错（`wa`）、灰 = 未作答（`none`），格子里写该题分值。
  格子状态取自**该选手最好的那一次提交**，所以每行绿格分值之和 == 该行 Mark（改这块时别破坏这个不变量）。
  每题状态由 `contest_submit` 写进 `items[].answered`，`contest_leaderboard()` 汇总成
  `rows[].problems[]` 与 `columns[]`；题目多于一屏时 `.oi-wrap` 横向滚动，`ct-cols-wide` 让榜单占满整行。
- 接口：`GET /api/contests`、`GET /api/contest/<id>[/leaderboard|/paper]`；
  `POST /api/contest/create`（admin）、`POST /api/contest/<id>/(publish|close|delete|update|invite|teams)`（admin）、
  `POST /api/contest/<id>/(join|submit)`（登录用户）。

## 5. 后端结构（`app/server.py`，约 3300 行）

顺序：常量（`COMP_META` 竞赛元数据、`ROUND_PATTERNS`、`DEFAULT_POINTS`）→ 认证 → 在线状态 →
friends/chat → PK → 班级 → 学校文档 → worksheet 解析 → 题目筛选（`is_eligible`、`round_allows_proofs`、
`points_for`）→ 题库加载（`bank_files`、`load_bank`、`list_banks`）→ `generate_test` → 统计 →
`class Handler(BaseHTTPRequestHandler)` 路由表。

主要路由：

```
GET  /api/me /api/tests /api/banks /api/taxonomy /api/questions /api/results /api/stats /api/mastery /api/announcements /api/friends
GET  /api/reports   (own problem reports)
GET  /api/generate/<slug>[/<round>]?v=<1|2>   GET /api/test/<id>   GET /figures/<file>
GET  /api/practice  /api/classes  /api/class/<code>/reports  /api/schools  /api/school/docs
GET  /api/pk  /api/pk/invites  /api/pk/<gid>  /api/chat/<user>  /api/worksheets
POST /api/register /api/login /api/logout /api/result /api/practice /api/report
POST /api/friends/(request|accept|decline|remove)  /api/chat/<user>
POST /api/class/create /api/class/join  /api/pk/(challenge|respond|start)
POST /api/school/join /api/school/leave /api/school/docs/upload  /api/worksheet/generate
GET  /api/contests /api/contest/<id>[/leaderboard|/paper]   (see §4.8)
GET  /api/admin/users /api/admin/build         (admin only, see §4.7)
POST /api/admin/users /api/admin/user/update /api/admin/users/delete /api/admin/users/reset
POST /api/admin/impersonate /api/admin/impersonate/back /api/admin/build/rebuild
POST /api/contest/create /api/contest/<id>/(publish|close|delete|update|invite|teams|join|submit)
```

一切非 `/api/`、非 `/figures/` 的 GET 交给 `_serve_web()`：先找 `app/web/dist`，找不到再回退 `app/static`。

## 6. 前端结构（`app/web/src/`）

```
main.tsx / App.tsx            路由与全局 provider（Auth → I18n → Theme）
routes/                       每个页面一个文件（Bank, MyTests, NewTest, TestRunner, Practice,
                              Worksheet, Classes, Friends, Pk, Games, Stats, Whiteboard, Login…）
routes/games/, routes/whiteboard/   游戏与白板的纯逻辑（engine.ts / data.ts / keys.ts）
components/Layout.tsx         侧栏 + 顶栏；components/icons.ts 是全站图标唯一来源
lib/api.ts                    唯一的 API 客户端，视图不要自己 fetch()
lib/i18n.ts                   en + zh 全部文案（一个对象里两份）；lib/i18n-provider.tsx 提供 t()
lib/theme.ts + theme-provider.tsx  light / dark / system，localStorage `mt_theme`
index.css                     全部样式 + 设计 token
```

## 7. 铁律（改之前先读这一段）

1. **图标只从 `components/icons.ts` 引。** 它 re-export react-feather + lucide-react（缺的补 lucide），
   并导出 `IconComponent` 类型。**绝不手写 `<svg>`，绝不用 unicode emoji 当图标。**
2. **文案不塞符号。** 装饰性符号一律由图标承担；i18n 里只留真正的数学符号（`− ∛ √ ↔ ≤` 等）。
   `whiteboard/keys.ts` 里的 `→ ∞ ∑` 是 LaTeX 输入快捷键，**不是图标，禁止替换**。
3. **颜色用 token，不写死。** `index.css` 顶部 `:root` 定义亮色，`[data-theme="dark"]` 覆盖；
   新样式一律引用 `var(--ink-2)` / `var(--success-border)` 这类变量，否则深色模式下会瞎。
   （历史遗留：`index.css` 靠后的 `.ws-*` / `.dr-*` 少量仍是写死的亮色值，改到那片时顺手 token 化。）
4. **文案要中英双份。** 新增 key 时 `i18n.ts` 的 en 和 zh 都要加，缺一边就会出现英文兜底或空串。
5. **仓库行尾是 CRLF、无 BOM。** `write` 类工具默认写 LF，
   写完必须转 CRLF：`[IO.File]::WriteAllText($p,$t,(New-Object System.Text.UTF8Encoding($false)))` 且
   `$t = $t -replace "\r\n","\n" -replace "\n","\r\n"`。`.bat` 还要保持纯 ASCII（BOM 会让 `@echo off` 失效）。
6. **脚本/命令行输出用 ASCII 英文。** 控制台是 GBK，Python 打印中文或 emoji 会
   `UnicodeEncodeError: 'gbk' codec can't encode character`。
7. **不要重构传输格式。** 试卷 JSON 同时是磁盘格式和 API 载荷，字段名沿用 snake_case 扁平结构。
8. **分类只写 `classification`，不要写 `subject`。** `subject` 是历史字段（自由字符串，全库只有 48 处，
   值全是 `Physics`）。tag id 必须来自 `taxonomy/amc-v1.json`，写错 id 校验器直接报 error。

## 8. 地雷清单（都真踩过）

- **`generate_test()` 会自己落盘。** 哪怕只是做一次进程内抽样验证，也会在 `tests/` 里留下文件。
  验完必须 `git clean -n tests/` 预览 → `git clean -f tests/` 清理**未跟踪**文件。
  **绝不能用通配删已跟踪文件**（曾误删 30 个受控试卷，靠 `git checkout -- tests/` 才救回来）。
- **`bank/` 的 glob 会双载。** `BANK.glob(f"{slug}_*.json")` 同时匹配 `amc8_A.json` 和 `amc8_A.v1.json`，
  `bank_files()` 里有 `if name.endswith(".v1.json"): continue` 守卫，**别删**。
- **"功能没生效" 先怀疑旧进程。** 端口上可能挂着一个改动前启动的 `server.py`。
  判断代码新旧的唯一办法：`/api/banks` 里有没有 `versions` 字段。先 `Stop-Process` 再重启。
- **沙箱挡子进程。** `vite`（dev / build）、`git fetch`(ssh)、`Stop-Process`/`tasklist`/`Get-NetTCPConnection`
  在 workspace-write 下会 `spawn EPERM` 或 Access denied，需要提权到 `danger-full-access` 才能跑。
- **5173 只绑 `::1`。** 连 `127.0.0.1:5173` 被拒是正常现象，用 `localhost:5173`。
- **`cmimc` 抽不出题是数据问题**：458 题全部 `type=proof` 且无 `answer`，
  `round_allows_proofs()` 直接判不合格 → `load_bank('cmimc')` 返回 0 条。
- **`generate_test` 的 type 兜底是错的**：题库里既无 `type` 又无 `choices` 的题会被标成
  `multiple_choice` + `choices: null`（约 962 道）。读 v1 题库可绕过，但兜底逻辑本身没改。

## 9. 交付前验证清单

```powershell
cd app/web; npx tsc -b                              # 必须 exit 0
cd app/web; npm run build                           # 需 danger-full-access
python scripts/validate_paper.py <改过的卷> --quiet  # 动过试卷格式时
python scripts/validate_paper.py <改过的卷> --coverage  # 动过 classification 时
python scripts/migrate_banks.py --check             # 动过 bank/*.v1.json 时
python scripts/apply_classification.py --check      # 动过 bank/v2 的标注时
python -m classifier.classify --bank <slug> --v2 --sample 5   # 动过 classifier/ 时先抽样跑
```

再起服务做一次冒烟：`GET /` 200 且 HTML 引用的 `assets/index-*.js` 与本次构建产物同名；
`GET /api/banks` 200。用完把进程和端口收干净。

## 10. Git 与 PR

- `origin` = `zengyuxiang0921/Mock-Test-Generator`（本人的 fork）
- `upstream` = `0proism0/Mock-Test-Generator`（**主仓库，不能直接 push**）
- 本地 `main` 跟踪 `upstream/main`。**曾经因为这样裸 `git push` 把提交直接推上了主仓库**，
  已经加了防呆 `git config branch.main.pushRemote origin`，别删。
- 工作分支形如 `feat/xxx`，推 `origin`，PR 用：
  `https://github.com/0proism0/Mock-Test-Generator/compare/main...zengyuxiang0921:<branch>?expand=1`
- 提 PR 前顺手看一眼 `git status`：`bank/*.v1.json` 有 12 MB+，别不小心把二进制/数据文件塞进去。

## 11. 截图放这里

用浏览器或测试脚本截的图一律丢进仓库根的 **`screenshots/`**，不要散落在项目各处：

```
screenshots/
  dark-mode-home.png
  v2-figure-question.png
```

- 该目录已被 `.gitignore` 忽略（只保留 `screenshots/README.md`），**不会被提交**。
- 命名：`<场景>-<简述>.png`，日期敏感的加 `YYYYMMDD`。
- 目录不存在时直接 `New-Item -ItemType Directory screenshots`。
- 注意 `.gitignore` 里有一条全局 `*.png`：**任何需要入库的 png 都会被忽略**，
  真要有图片资产入库请用 SVG（题库配图就是 `bank/v2/figures/*.svg`）。

## 12. 已知未完成 / 待决定

- `bank/*.v1.json`（39 个、12 MB）是否长期留在 git 里没定；原始 `.json` 都在，
  `scripts/migrate_banks.py` 可重跑。
- v1 题库迁移时按 `has_diagram` 预留了 **144 个 `figure` 占位**，等真正的图补上。
- **v2 已回写，v1 没做**：`bank/v2/*.json` 的 2632 题已带 `classification` + `difficulty`
  （`scripts/apply_classification.py`，`--check` 可复验）；`bank/*.json`（v1，9272 题中的主体）
  仍未标注 —— 用户已决定 v1 弃用，不再跑。下一步：人工抽检 + 组卷时按考点/难度筛。
- **逐题作答已采集**（2026-11 起）：`/api/result` 除整卷聚合外存 `items[]`（见 §4.5），
  Elo / IRT 难度（`classifier/SCHEMES.md` 方案 C/D）所需的数据已经在积累。
  但**历史试卷没有 items，补不回来** —— 老账号的掌握度只能从新做的卷子开始算。
- `scraper/` 断链：`download_manager.py` / `ingest_server.py` 写 `raw/aops_wiki/<slug>.jsonl`，
  但所有 `build_*_banks.py` 只读 `raw/wikitext_problems.jsonl`，新抓的赛事进不了 bank。
- `requirements.txt` 与实际不符（列了未使用的 Flask，缺 curl_cffi / pdfplumber / pypdf / playwright / pyyaml）。
- 图题口径不一致：`scrape_aops.py` 保留 `[asy]`，`build_wiki_banks.py` 一律丢图题，所以 v1 库里有图题 0 道。
- `competitions.yaml` 状态漂移：amc8/10/12/aime 标 `done`，其余约 40 个仍 `pending`。
