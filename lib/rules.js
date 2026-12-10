/**
 * dsh-auto-archive — 规则引擎（纯函数）
 *
 * 这一层不碰任何宿主 API：输入是「会话快照数组 + 配置」，输出是「归档计划」。
 * 好处是规则可以单测（test/rules.test.js），宿主侧只负责喂数据、执行归档。
 *
 * 体量指标说明：DSH 的持久化层只稳定提供「字节数」，不保证提供事件数，
 * 所以规则主用 minSizeMB；minEvents 是可选加强项（宿主给了事件数才生效）。
 */

/** 预设三档：界面「套用预设」按钮会把 rules 换成这里的模板（保护项不随之改变）。 */
export const PRESETS = {
  conservative: {
    labelKey: 'preset.conservative',
    rules: [
      { id: 'old-large', name: '老大会话', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 3, minEvents: 0, titleContains: '' },
    ],
  },
  standard: {
    labelKey: 'preset.standard',
    rules: [
      { id: 'old-large', name: '老大会话', enabled: true, workspace: '', olderThanDays: 60, minSizeMB: 6, minEvents: 0, titleContains: '' },
      { id: 'old-any', name: '长期未动', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 2, minEvents: 0, titleContains: '' },
    ],
  },
  aggressive: {
    labelKey: 'preset.aggressive',
    rules: [
      { id: 'stale', name: '30 天未动', enabled: true, workspace: '', olderThanDays: 30, minSizeMB: 0.3, minEvents: 0, titleContains: '' },
    ],
  },
};

/** 把用户写的通配串（只认 * 和 ?）编译成正则；匹配不区分大小写（路径在 macOS 上也不区分）。 */
export function globToRegExp(pattern) {
  const source = String(pattern)
    .replace(/[.+^$()|[\]\\{}]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');
  return new RegExp('^' + source + '$', 'i');
}

/** 空 pattern = 全部匹配；否则按通配匹配。 */
export function matchesGlob(value, pattern) {
  if (pattern === undefined || pattern === null || pattern === '') return true;
  if (value === undefined || value === null || value === '') return false;
  try {
    return globToRegExp(pattern).test(String(value));
  } catch {
    return false;
  }
}

/** 字符串包含匹配，空 needle = 命中。 */
export function containsNeedle(value, needle) {
  if (needle === undefined || needle === null || needle === '') return true;
  if (value === undefined || value === null) return false;
  return String(value).toLowerCase().includes(String(needle).toLowerCase());
}

/** 年龄（天），负值归零。 */
export function ageDays(ms, now) {
  const n = Number(ms);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, (now - n) / 86400000);
}

/** 单条规则是否命中一个会话。 */
export function ruleMatches(rule, entry, now) {
  if (!rule || rule.enabled === false) return false;
  if (!matchesGlob(entry.cwd, rule.workspace)) return false;
  if (!containsNeedle(entry.title, rule.titleContains)) return false;
  if (ageDays(entry.mtimeMs, now) < Number(rule.olderThanDays ?? 0)) return false;
  if (Number(entry.sizeBytes ?? 0) < Number(rule.minSizeMB ?? 0) * 1048576) return false;
  if (Number(rule.minEvents ?? 0) > 0 && Number(entry.events ?? 0) < Number(rule.minEvents)) return false;
  return true;
}

/**
 * 计算一次归档计划。
 * @param entries 会话快照：{ sessionId, cwd, title, origin, pinned, archived, mtimeMs, events, sizeBytes }
 * @param config  { rules, keepWorkspaces, keepTitleContains, keepPinned, recentDays, maxPerRun }
 * @param now    当前时间戳（ms）
 * @returns {{ candidates: object[], skipped: object[], stats: object }}
 */
export function evaluate(entries, config = {}, now = Date.now()) {
  const rules = Array.isArray(config.rules) ? config.rules : [];
  const keepWorkspaces = Array.isArray(config.keepWorkspaces) ? config.keepWorkspaces : [];
  const keepTitleContains = Array.isArray(config.keepTitleContains) ? config.keepTitleContains : [];
  const keepPinned = config.keepPinned !== false;
  const recentDays = Number(config.recentDays ?? 7);
  const maxPerRun = Math.max(1, Number(config.maxPerRun ?? 10));

  const candidates = [];
  const skipped = [];
  const stats = { total: 0, matched: 0, skipped: {} };

  const skip = (entry, reason) => {
    skipped.push({ sessionId: entry.sessionId, title: entry.title ?? null, reason });
    stats.skipped[reason] = (stats.skipped[reason] ?? 0) + 1;
  };

  for (const entry of entries) {
    stats.total += 1;
    if (entry.archived === true) { skip(entry, 'archived'); continue; }
    if (entry.origin === 'subagent') { skip(entry, 'subagent'); continue; }
    if (!Number.isFinite(Number(entry.sizeBytes)) || Number(entry.sizeBytes) <= 0) { skip(entry, 'blank'); continue; }
    if (keepPinned && entry.pinned === true) { skip(entry, 'pinned'); continue; }
    if (ageDays(entry.mtimeMs, now) < recentDays) { skip(entry, 'recent'); continue; }
    if (keepWorkspaces.some((pattern) => matchesGlob(entry.cwd, pattern))) { skip(entry, 'keep-workspace'); continue; }
    if (keepTitleContains.some((needle) => containsNeedle(entry.title, needle))) { skip(entry, 'keep-title'); continue; }

    const rule = rules.find((candidate) => ruleMatches(candidate, entry, now));
    if (rule === undefined) { skip(entry, 'no-rule'); continue; }

    stats.matched += 1;
    candidates.push({
      sessionId: entry.sessionId,
      title: entry.title ?? null,
      cwd: entry.cwd ?? null,
      ruleId: rule.id ?? rule.name ?? 'rule',
      ruleName: rule.name ?? rule.id ?? 'rule',
      ageDays: Number(ageDays(entry.mtimeMs, now).toFixed(1)),
      events: Number(entry.events ?? 0),
      sizeBytes: Number(entry.sizeBytes ?? 0),
    });
  }

  candidates.sort((left, right) => right.ageDays - left.ageDays);
  return { candidates: candidates.slice(0, maxPerRun), skipped, stats };
}

/** 给界面用的预设列表（不依赖宿主）。 */
export function presetList() {
  return Object.entries(PRESETS).map(([id, preset]) => ({
    id,
    labelKey: preset.labelKey,
    rules: preset.rules.map((rule) => ({ ...rule })),
  }));
}

/** 生成一个稳定的规则 id（界面新增规则时用）。 */
export function nextRuleId(rules = []) {
  const used = new Set(rules.map((rule) => rule.id));
  let index = 1;
  while (used.has('rule-' + index)) index += 1;
  return 'rule-' + index;
}
