# dsh-auto-archive

按规则定期把「很久没动的大对话」收进 DSH 的归档集合，让侧栏保持干净。**只归档、不删除**——会话日志原样留在磁盘，随时可在「全部对话（显示已归档）」恢复。

## 它解决什么

- 会话越积越多，侧栏展开一屏都放不下；
- 偶尔手滑点进一个几个月前的大会话，等半天才加载出来；
- 想「按项目/按时间」定期收拾，但不想每次都手动一个个点归档。

## 安全设计（重要）

1. **不会强停任何工作**：归档只调官方 `workspaceRegistry.archiveSession()`。正在跑回合、后台任务、子智能体、定时任务的会话会被官方活动守卫拒绝，插件捕获后跳过，绝不调用 `stopActivity`。
2. **默认试运行**：首次装好默认 `dryRun: true`，只出报告不动手。看几天报告觉得规则没问题，再在设置页关掉。
3. **多层保护**：白名单工作区、标题关键词、置顶会话、最近 N 天动过的，全部在规则之前判定。
4. **单次上限**：每次最多归档 N 个（默认 10），规则写错也不会一口气清空。
5. **可撤销**：归档后左下角有「撤销」；恢复走侧栏筛选「全部对话（显示已归档）」→ 取消归档。

## 规则怎么定

设置页（侧栏「设置 → 自动归档」或插件卡片）里可视化编辑，字段：

| 字段 | 说明 |
|---|---|
| 工作区通配 | 匹配会话所在目录，支持 `*` 和 `?`，不区分大小写；空 = 全部 |
| 标题包含 | 只归档标题含该词的会话；空 = 不限 |
| 超过 N 天没动 | 会话日志最后写入时间距今超过 N 天 |
| 至少多大（MB） | 会话日志体积下限，用来锁定「打开慢」的大会话 |

规则从上到下匹配，**命中第一条生效**。

预设三档（设置页一键套用，套用后仍可改）：

- **保守**：90 天没动且 ≥3 MB；
- **标准**：60 天没动且 ≥6 MB，或 90 天没动且 ≥2 MB；
- **激进**：30 天没动且 ≥0.3 MB。

## 安装

```bash
dsh plugin --profile <profile 名> add "github:a903067276-rgb/dsh-auto-archive#main"
```

装完在设置页确认「试运行」是开着的，等一次定时检查（或点「立即试运行」）看报告。

## 配置项（cordis.patch.yml）

```yaml
- id: auto-archive
  name: 'dsh-auto-archive'
  config:
    enabled: true
    dryRun: true
    intervalHours: 24
    runOnStartup: true
    maxPerRun: 10
    recentDays: 7
    keepPinned: true
    keepWorkspaces:
      - '*Documents/DSH/chat*'
      - '*child*'
    keepTitleContains:
      - '求职'
      - '育儿'
    rules:
      - id: old-large
        name: '老大会话'
        enabled: true
        workspace: ''
        olderThanDays: 90
        minSizeMB: 3
        minEvents: 0
        titleContains: ''
```

设置页里改过的配置保存在 `~/.dsh/storages/auto-archive/settings.json`，优先于 profile 里的默认值；想回到默认删掉这个文件即可。

## 常见问题

**归档会删掉历史吗？** 不会。归档只是把会话从侧栏列表收起来，日志文件、搜索索引、记忆都不动。

**为什么有会话被跳过？** 正在运行的会被官方守卫拒绝（报告里标为失败/跳过）；置顶、白名单、最近活动、子智能体会话也都会跳过。

**能只归档某个项目吗？** 把「工作区通配」设成 `*guitar-tool*` 这种即可；也可以加一条规则只匹配那个目录。

## 开发

```bash
npm test        # 规则引擎单测（纯函数，不需要宿主）
```

## 兼容性

真机验证版本见 `package.json` 的 `dsh.compatibility.dshReleases`。

## License

MIT