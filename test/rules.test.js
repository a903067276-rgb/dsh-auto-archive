import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluate, matchesGlob, ruleMatches, ageDays, presetList, nextRuleId,
} from '../lib/rules.js';

const DAY = 86400000;
const NOW = Date.UTC(2026, 11, 10);
const MB = 1048576;

function entry(overrides = {}) {
  return {
    sessionId: 'session-a',
    cwd: '/Users/me/Documents/DSH/chat',
    title: '示例会话',
    origin: 'main',
    pinned: false,
    archived: false,
    mtimeMs: NOW - 100 * DAY,
    events: 0,
    sizeBytes: 5 * MB,
    ...overrides,
  };
}

const baseConfig = {
  rules: [{ id: 'r1', name: '老大会话', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 3, minEvents: 0, titleContains: '' }],
  keepWorkspaces: [],
  keepTitleContains: [],
  keepPinned: true,
  recentDays: 7,
  maxPerRun: 10,
};

test('matchesGlob: 空模式匹配全部，通配不区分大小写', () => {
  assert.equal(matchesGlob('/a/b', ''), true);
  assert.equal(matchesGlob('/a/b', undefined), true);
  assert.equal(matchesGlob('/Users/me/Guitar-Tool', '*guitar-tool*'), true);
  assert.equal(matchesGlob('/Users/me/other', '*guitar-tool*'), false);
  assert.equal(matchesGlob('/a/b/c', '/a/*/c'), true);
  assert.equal(matchesGlob('/a/b/c', '/a/?/c'), true);
  assert.equal(matchesGlob('/a/bb/c', '/a/?/c'), false);
  assert.equal(matchesGlob('a+b', 'a+b'), true);
});

test('ageDays: 负值归零、非法值归零', () => {
  assert.equal(ageDays(NOW + DAY, NOW), 0);
  assert.equal(ageDays('not-a-number', NOW), 0);
  assert.equal(ageDays(NOW - DAY, NOW), 1);
});

test('ruleMatches: 工作区/天数/体量/标题四个条件', () => {
  const rule = { enabled: true, workspace: '*guitar*', olderThanDays: 30, minSizeMB: 2, minEvents: 0, titleContains: '调研' };
  assert.equal(ruleMatches(rule, entry({ cwd: '/x/guitar-tool', title: '和弦调研', mtimeMs: NOW - 60 * DAY, sizeBytes: 4 * MB }), NOW), true);
  assert.equal(ruleMatches(rule, entry({ cwd: '/x/other', title: '和弦调研', mtimeMs: NOW - 60 * DAY, sizeBytes: 4 * MB }), NOW), false);
  assert.equal(ruleMatches(rule, entry({ cwd: '/x/guitar-tool', title: '和弦调研', mtimeMs: NOW - 10 * DAY, sizeBytes: 4 * MB }), NOW), false);
  assert.equal(ruleMatches(rule, entry({ cwd: '/x/guitar-tool', title: '和弦调研', mtimeMs: NOW - 60 * DAY, sizeBytes: 1 * MB }), NOW), false);
  assert.equal(ruleMatches({ ...rule, enabled: false }, entry({ cwd: '/x/guitar-tool', title: '和弦调研', mtimeMs: NOW - 60 * DAY, sizeBytes: 4 * MB }), NOW), false);
});

test('evaluate: 命中规则进入候选，按年龄降序', () => {
  const result = evaluate([
    entry({ sessionId: 's1', mtimeMs: NOW - 100 * DAY }),
    entry({ sessionId: 's2', mtimeMs: NOW - 200 * DAY }),
    entry({ sessionId: 's3', mtimeMs: NOW - 120 * DAY, sizeBytes: 9 * MB }),
  ], baseConfig, NOW);
  assert.equal(result.candidates.length, 3);
  assert.deepEqual(result.candidates.map((c) => c.sessionId), ['s2', 's3', 's1']);
  assert.equal(result.candidates[0].ruleName, '老大会话');
});

test('evaluate: 保护项逐条跳过', () => {
  const entries = [
    entry({ sessionId: 'archived', archived: true }),
    entry({ sessionId: 'sub', origin: 'subagent' }),
    entry({ sessionId: 'blank', sizeBytes: 0 }),
    entry({ sessionId: 'pinned', pinned: true }),
    entry({ sessionId: 'recent', mtimeMs: NOW - 2 * DAY }),
    entry({ sessionId: 'keep-ws', cwd: '/Users/me/Documents/DSH/chat' }),
    entry({ sessionId: 'keep-title', title: '求职复盘' }),
    entry({ sessionId: 'no-rule', cwd: '/Users/me/other', sizeBytes: 0.5 * MB }),
  ];
  const result = evaluate(entries, {
    ...baseConfig,
    keepWorkspaces: ['*DSH/chat*'],
    keepTitleContains: ['求职'],
  }, NOW);
  assert.equal(result.candidates.length, 0);
  const reasons = Object.fromEntries(result.skipped.map((s) => [s.sessionId, s.reason]));
  assert.equal(reasons.archived, 'archived');
  assert.equal(reasons.sub, 'subagent');
  assert.equal(reasons.blank, 'blank');
  assert.equal(reasons.pinned, 'pinned');
  assert.equal(reasons.recent, 'recent');
  assert.equal(reasons['keep-ws'], 'keep-workspace');
  assert.equal(reasons['no-rule'], 'no-rule');
  // keep-ws 先于 keep-title 检查，所以这条被工作区白名单拦下
  assert.equal(reasons['keep-title'], 'keep-workspace');
});

test('evaluate: maxPerRun 截断且优先收最老的', () => {
  const entries = Array.from({ length: 15 }, (_, i) => entry({
    sessionId: 's' + i,
    mtimeMs: NOW - (90 + i * 10) * DAY,
  }));
  const result = evaluate(entries, { ...baseConfig, maxPerRun: 5 }, NOW);
  assert.equal(result.candidates.length, 5);
  assert.deepEqual(result.candidates.map((c) => c.sessionId), ['s14', 's13', 's12', 's11', 's10']);
  assert.equal(result.stats.matched, 15);
});

test('evaluate: 多条规则取第一条命中', () => {
  const config = {
    ...baseConfig,
    rules: [
      { id: 'guitar', name: '吉他项目', enabled: true, workspace: '*guitar*', olderThanDays: 30, minSizeMB: 0, minEvents: 0, titleContains: '' },
      { id: 'old', name: '老大会话', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 3, minEvents: 0, titleContains: '' },
    ],
  };
  const result = evaluate([entry({ sessionId: 'g', cwd: '/x/guitar-tool', mtimeMs: NOW - 100 * DAY })], config, NOW);
  assert.equal(result.candidates[0].ruleId, 'guitar');
});

test('presetList/nextRuleId: 预设可列举，id 不冲突', () => {
  const presets = presetList();
  assert.deepEqual(presets.map((p) => p.id), ['conservative', 'standard', 'aggressive']);
  assert.equal(presets[0].rules.length, 1);
  assert.equal(presets[2].rules[0].olderThanDays, 30);
  assert.equal(nextRuleId([{ id: 'rule-1' }, { id: 'rule-2' }]), 'rule-3');
});
