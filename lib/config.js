/**
 * dsh-auto-archive — 配置默认值与归一化（零依赖，方便单测 / 本地 link 安装）
 *
 * profile 的 cordis.patch.yml 和设置页保存的 settings.json 都走这里：
 * 缺字段补默认、类型不对回落默认、数值夹到安全范围。
 */

export const DEFAULT_RULE = Object.freeze({
  id: 'old-large',
  name: '老大会话',
  enabled: true,
  workspace: '',
  olderThanDays: 90,
  minSizeMB: 3,
  minEvents: 0,
  titleContains: '',
});

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  dryRun: true,
  intervalHours: 24,
  runOnStartup: true,
  maxPerRun: 10,
  recentDays: 7,
  keepPinned: true,
  keepWorkspaces: [],
  keepTitleContains: [],
  rules: [DEFAULT_RULE],
});

function bool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

function num(value, fallback, min, max) {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function str(value, fallback) {
  return typeof value === 'string' ? value : fallback;
}

function strList(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === 'string' && item.trim() !== '').map((item) => item.trim());
}

export function normalizeRule(raw, index = 0) {
  const source = raw !== null && typeof raw === 'object' ? raw : {};
  return {
    id: str(source.id, 'rule-' + (index + 1)) || 'rule-' + (index + 1),
    name: str(source.name, '规则 ' + (index + 1)),
    enabled: bool(source.enabled, true),
    workspace: str(source.workspace, ''),
    olderThanDays: num(source.olderThanDays, 90, 1, 3650),
    minSizeMB: num(source.minSizeMB, 0, 0, 102400),
    minEvents: num(source.minEvents, 0, 0, 100000000),
    titleContains: str(source.titleContains, ''),
  };
}

export function normalizeConfig(raw) {
  const source = raw !== null && typeof raw === 'object' ? raw : {};
  const rules = Array.isArray(source.rules) && source.rules.length > 0
    ? source.rules.map((rule, index) => normalizeRule(rule, index))
    : [normalizeRule(DEFAULT_RULE, 0)];
  return {
    enabled: bool(source.enabled, DEFAULT_CONFIG.enabled),
    dryRun: bool(source.dryRun, DEFAULT_CONFIG.dryRun),
    intervalHours: num(source.intervalHours, DEFAULT_CONFIG.intervalHours, 1, 720),
    runOnStartup: bool(source.runOnStartup, DEFAULT_CONFIG.runOnStartup),
    maxPerRun: num(source.maxPerRun, DEFAULT_CONFIG.maxPerRun, 1, 200),
    recentDays: num(source.recentDays, DEFAULT_CONFIG.recentDays, 1, 365),
    keepPinned: bool(source.keepPinned, DEFAULT_CONFIG.keepPinned),
    keepWorkspaces: strList(source.keepWorkspaces),
    keepTitleContains: strList(source.keepTitleContains),
    rules,
  };
}