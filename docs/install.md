# 安装

## 方式一：命令行（推荐）

```bash
dsh plugin --profile <profile 名> add "github:a903067276-rgb/dsh-auto-archive#main"
```

装完重启对应宿主（web 用脚本重启；桌面端 Cmd+Q 再开）。

## 方式二：界面「插件」页

设置 → 插件 → 安装 → 填 `github:a903067276-rgb/dsh-auto-archive#main`，装完即时生效（0.2.x 桌面端无需重启）。

## 安装后

1. 打开 设置 → 自动归档，确认「试运行」开着；
2. 点「立即试运行」，看报告里命中的会话是不是你想收的；
3. 规则没问题后关掉「试运行」，等定时器执行（默认 24 小时一次，启动后 90 秒补跑一次）。

## 配置存储

- 默认值：本插件 `cordis.patch.yml` 的 config；
- 界面保存的值：`~/.dsh/storages/auto-archive/settings.json`（优先）；
- 运行记录：`~/.dsh/storages/auto-archive/state.json`。

想回到默认：删掉 `~/.dsh/storages/auto-archive/settings.json`。