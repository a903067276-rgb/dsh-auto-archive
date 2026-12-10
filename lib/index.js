/**
 * dsh-auto-archive — Host 半
 *
 * 目标：按用户规则定期把「很久没动的大对话」收进 DSH 的归档集合，让侧栏保持干净。
 * 只归档、不删除：会话日志原样留在磁盘，随时可在「全部对话（显示已归档）」恢复。
 *
 * 安全设计（逐条对应 DSH 官方语义）：
 * 1. 归档动作只调官方 ctx.workspaceRegistry.archiveSession(id)；正在跑回合 / 后台任务 /
 *    子智能体 / 定时任务的会话会被官方活动守卫拒绝（WorkspaceActiveSessionError），
 *    本插件捕获后跳过，绝不调用 stopActivity 强停。
 * 2. 默认 dryRun=true：第一次只出计划不动手，用户看完报告再关。
 * 3. 保护项（白名单工作区 / 标题关键词 / 置顶 / 最近 N 天）在规则之前判定。
 * 4. 单次上限 maxPerRun，防止规则写错一口气清空。
 * 5. 归档状态由官方维护（workspace.json），本插件只写自己的运行记录。
 */
import { z } from 'zod'
import { promises as fsp } from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { evaluate, presetList } from './rules.js'

export const name = 'dsh-auto-archive'
export const inject = ['workspaceRegistry', 'sessionPersistence']

const Rule = z.object({
  id: z.string().default('rule'),
  name: z.string().default(''),
  enabled: z.boolean().default(true),
  workspace: z.string().default(''),
  olderThanDays: z.number().min(1).max(3650).default(90),
  minSizeMB: z.number().min(0).max(102400).default(0),
  minEvents: z.number().min(0).default(0),
  titleContains: z.string().default(''),
})

export const Config = z.object({
  enabled: z.boolean().default(true),
  dryRun: z.boolean().default(true),
  intervalHours: z.number().min(1).max(720).default(24),
  runOnStartup: z.boolean().default(true),
  maxPerRun: z.number().min(1).max(200).default(10),
  recentDays: z.number().min(1).max(365).default(7),
  keepPinned: z.boolean().default(true),
  keepWorkspaces: z.array(z.string()).default([]),
  keepTitleContains: z.array(z.string()).default([]),
  rules: z.array(Rule).default([
    { id: 'old-large', name: '老大会话', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 3, minEvents: 0, titleContains: '' },
  ]),
})

/** 插件自管目录：运行记录 + 界面里改过的配置（不写 profile 的 cordis.patch.yml）。 */
function storageDir() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME !== '' ? process.env.DSH_HOME : path.join(os.homedir(), '.dsh')
  return path.join(home, 'storages', 'auto-archive')
}

/** 读 volatile 引用（新宿主给 { get() }）。 */
function refValue(ref) {
  try {
    if (ref !== null && typeof ref === 'object' && typeof ref.get === 'function') return ref.get()
    return ref
  } catch {
    return undefined
  }
}

/** 原子写 JSON：临时文件 + rename，避免半截文件。 */
async function writeJsonAtomic(file, value) {
  await fsp.mkdir(path.dirname(file), { recursive: true })
  const tmp = file + '.tmp-' + process.pid
  await fsp.writeFile(tmp, JSON.stringify(value, null, 2), 'utf8')
  await fsp.rename(tmp, file)
}

async function readJson(file) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'))
  } catch {
    return undefined
  }
}

/** 从投影缓存里取标题（拿不到就返回 null，规则里的 titleContains 自然不命中）。 */
function titleOf(cache, header) {
  try {
    const snapshot = cache?.cachedSnapshot?.(header)
    const value = snapshot?.values?.title
    if (typeof value === 'string') return value
    if (value !== null && typeof value === 'object' && typeof value.val === 'string') return value.val
    return null
  } catch {
    return null
  }
}

/** 只看本机发来的请求（插件路由不受宿主鉴权覆盖，必须自己挡）。 */
function localRequest(req) {
  const address = String(req?.socket?.remoteAddress ?? '')
  const host = String(req?.headers?.host ?? '').split(':')[0]
  const addressOk = address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1' || address.startsWith('127.')
  const hostOk = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]'
  return addressOk && hostOk
}

function sendJson(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(body))
}

async function readBody(req, limit = 256 * 1024) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > limit) throw new Error('request body too large')
  }
  return text
}

export function apply(ctx, rawConfig) {
  const base = Config.parse(refValue(rawConfig) ?? {})
  const settingsFile = path.join(storageDir(), 'settings.json')
  const stateFile = path.join(storageDir(), 'state.json')

  let saved = undefined
  let state = { version: 1, lastRunAt: null, lastResult: null, history: [] }
  let running = false

  async function loadSaved() {
    if (saved !== undefined) return saved
    const raw = await readJson(settingsFile)
    if (raw === undefined) {
      saved = null
    } else {
      try {
        saved = Config.parse(raw)
      } catch (error) {
        ctx.logger?.warn?.('[dsh-auto-archive] 本地配置无效，已忽略：%s', String(error?.message ?? error))
        saved = null
      }
    }
    return saved
  }

  function currentConfig() {
    return saved ?? base
  }

  async function loadState() {
    const raw = await readJson(stateFile)
    if (raw !== undefined && typeof raw === 'object' && raw !== null) {
      state = {
        version: 1,
        lastRunAt: typeof raw.lastRunAt === 'number' ? raw.lastRunAt : null,
        lastResult: raw.lastResult ?? null,
        history: Array.isArray(raw.history) ? raw.history.slice(0, 20) : [],
      }
    }
  }

  let readyResolve
  const ready = new Promise((resolve) => { readyResolve = resolve })
  void (async () => {
    try {
      await loadSaved()
      await loadState()
    } finally {
      readyResolve()
    }
  })()

  /** 收集全部持久化会话的轻量快照（不解日志）。 */
  async function collectEntries() {
    const snapshots = await ctx.sessionPersistence.list()
    const registry = ctx.workspaceRegistry
    const archived = new Set(registry.archivedSessionIds ?? [])
    const pinned = new Set(registry.pinnedSessionIds ?? [])
    const cache = ctx.get('sessionProjectionCache')
    const entries = []
    for (const snapshot of snapshots) {
      const header = snapshot.header
      const sessionId = header.id
      let mtimeMs = typeof header.createdAt === 'number' ? header.createdAt : 0
      const filePath = snapshot.location?.path
      if (typeof filePath === 'string' && filePath !== '') {
        try {
          mtimeMs = (await fsp.stat(filePath)).mtimeMs
        } catch {
          /* 文件不在就当创建时间 */
        }
      }
      entries.push({
        sessionId,
        cwd: typeof header.cwd === 'string' ? header.cwd : '',
        origin: header.origin === 'subagent' ? 'subagent' : 'main',
        archived: archived.has(sessionId),
        pinned: pinned.has(sessionId),
        mtimeMs,
        events: Number(snapshot.eventCount ?? 0),
        sizeBytes: Number(snapshot.sizeBytes ?? 0),
        title: titleOf(cache, header),
      })
    }
    return entries
  }

  /** 只算计划，不执行（界面预览 / dry-run 共用）。 */
  async function plan() {
    await ready
    const cfg = currentConfig()
    const entries = await collectEntries()
    const result = evaluate(entries, cfg)
    return { config: cfg, plan: result }
  }

  /** 执行一次：dryRun 只记录，否则逐个归档并记录失败原因。 */
  async function runOnce(options = {}) {
    if (running) return { ok: false, error: 'busy' }
    running = true
    try {
      await ready
      const cfg = currentConfig()
      if (!cfg.enabled) return { ok: false, error: 'disabled' }
      const dryRun = options.dryRun ?? cfg.dryRun
      const { plan: result } = await plan()
      const archived = []
      const failed = []
      if (!dryRun) {
        for (const candidate of result.candidates) {
          try {
            await ctx.workspaceRegistry.archiveSession(candidate.sessionId)
            archived.push({ sessionId: candidate.sessionId, title: candidate.title })
          } catch (error) {
            const name = String(error?.name ?? 'Error')
            failed.push({
              sessionId: candidate.sessionId,
              title: candidate.title,
              error: name,
              message: String(error?.message ?? error),
            })
            // 活动中的会话（正在跑回合/后台任务）——跳过即可，不重试、不强停
            if (name !== 'WorkspaceActiveSessionError') {
              ctx.logger?.warn?.('[dsh-auto-archive] 归档失败 %s：%s', candidate.sessionId, String(error?.message ?? error))
            }
          }
        }
      }
      const record = {
        at: Date.now(),
        dryRun,
        candidates: result.candidates,
        archived,
        failed,
        skipped: result.skipped.slice(0, 100),
        stats: result.stats,
      }
      state = {
        ...state,
        lastRunAt: record.at,
        lastResult: record,
        history: [{ at: record.at, dryRun, matched: result.stats.matched, archived: archived.length, failed: failed.length }, ...state.history].slice(0, 20),
      }
      await writeJsonAtomic(stateFile, state)
      const summary = dryRun
        ? '试运行：命中 ' + result.candidates.length + ' 个，未执行归档'
        : '归档 ' + archived.length + ' 个，失败 ' + failed.length + ' 个'
      ctx.logger?.info?.('[dsh-auto-archive] %s（扫描 %d 个会话）', summary, result.stats.total)
      return { ok: true, dryRun, result: record }
    } catch (error) {
      ctx.logger?.warn?.('[dsh-auto-archive] 运行失败：%s', String(error?.message ?? error))
      return { ok: false, error: String(error?.message ?? error) }
    } finally {
      running = false
    }
  }

  // 定时器：递归 setTimeout，每次 tick 重新读配置，界面改了间隔下一轮就生效
  ctx.effect(() => {
    let stopped = false
    let timer
    const schedule = () => {
      if (stopped) return
      const hours = Math.max(1, Number(currentConfig().intervalHours) || 24)
      timer = setTimeout(async () => {
        await ready
        if (!stopped) void runOnce()
        schedule()
      }, hours * 3600_000)
      timer.unref?.()
    }
    void ready.then(schedule)
    return () => {
      stopped = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, 'dsh-auto-archive.interval')

  if (base.runOnStartup) {
    ctx.effect(() => {
      const timer = setTimeout(async () => {
        await ready
        void runOnce()
      }, 90_000)
      timer.unref?.()
      return () => clearTimeout(timer)
    }, 'dsh-auto-archive.startup')
  }

  // 给界面用的本机 HTTP 路由（无 webServer 的宿主整块跳过）
  ctx.inject(['webServer'], (serverCtx) => {
    const webServer = serverCtx.webServer ?? (typeof serverCtx.get === 'function' ? serverCtx.get('webServer') : undefined)
    if (webServer === undefined || typeof webServer.register !== 'function') return
    ctx.effect(() => webServer.register({
      kind: 'prefix',
      path: '/api/dsh-auto-archive',
      handler: async (req, res) => {
        try {
          if (!localRequest(req)) {
            sendJson(res, 403, { ok: false, error: 'forbidden' })
            return
          }
          await ready
          const url = new URL(req.url ?? '/', 'http://dsh.local')
          const pathname = url.pathname.replace(/\/+$/, '')
          const method = req.method ?? 'GET'

          if (pathname === '/api/dsh-auto-archive/state' && (method === 'GET' || method === 'HEAD')) {
            sendJson(res, 200, { ok: true, config: currentConfig(), base, presets: presetList(), state })
            return
          }

          if (pathname === '/api/dsh-auto-archive/plan' && (method === 'GET' || method === 'HEAD')) {
            const result = await plan()
            sendJson(res, 200, { ok: true, config: result.config, plan: result.plan })
            return
          }

          if (pathname === '/api/dsh-auto-archive/run' && method === 'POST') {
            let body = {}
            try {
              body = JSON.parse((await readBody(req)) || '{}')
            } catch {
              sendJson(res, 400, { ok: false, error: 'invalid json' })
              return
            }
            const outcome = await runOnce({ dryRun: body.dryRun === true ? true : undefined })
            sendJson(res, outcome.ok ? 200 : 409, outcome)
            return
          }

          if (pathname === '/api/dsh-auto-archive/config' && method === 'POST') {
            let body
            try {
              body = JSON.parse((await readBody(req)) || '{}')
            } catch {
              sendJson(res, 400, { ok: false, error: 'invalid json' })
              return
            }
            let next
            try {
              next = Config.parse(body)
            } catch (error) {
              sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
              return
            }
            saved = next
            await writeJsonAtomic(settingsFile, next)
            sendJson(res, 200, { ok: true, config: next })
            return
          }

          sendJson(res, 404, { ok: false, error: 'not found' })
        } catch (error) {
          sendJson(res, 500, { ok: false, error: String(error?.message ?? error) })
        }
      },
    }), 'dsh-auto-archive.routes')
  })
}
