window.__ModuleLoader__.load({
  id: "dsh-auto-archive",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
    let react = require("react");

    /**
     * dsh-auto-archive — Client 半（设置页）
     *
     * 状态读写走 Host 的 HTTP 端点：
     *   GET  /api/dsh-auto-archive/state   读配置 + 预设 + 最近一次运行
     *   POST /api/dsh-auto-archive/config  保存配置（写插件自管 settings.json）
     *   POST /api/dsh-auto-archive/run     立即跑一次（dryRun 可单独指定）
     */
    const inject = ["slots"];

    function insertCss() {
      if (typeof document === "undefined") return;
      if (document.getElementById("dsh-auto-archive-style") !== null) return;
      const tag = document.createElement("style");
      tag.id = "dsh-auto-archive-style";
      tag.textContent = ".aa-panel{display:flex;flex-direction:column;gap:14px;padding:4px 2px 20px}.aa-row{display:flex;align-items:center;justify-content:space-between;gap:8px}.aa-label{font-size:13px;color:var(--dsw-alias-label-primary,#ddd)}.aa-sub{font-size:11px;color:var(--dsw-alias-label-tertiary,#999);margin-top:2px;line-height:1.5}.aa-card{border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.25));border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}.aa-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.aa-card-title{font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,#ddd)}.aa-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.aa-field{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#bbb)}.aa-input{width:100%;box-sizing:border-box;font-size:12.5px;padding:6px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:transparent;color:var(--dsw-alias-label-primary,#ddd);outline:none}.aa-input:focus{border-color:var(--dsw-alias-state-success-primary,#2ecc71)}.aa-textarea{width:100%;box-sizing:border-box;min-height:64px;resize:vertical;font-size:12.5px;padding:6px 8px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:transparent;color:var(--dsw-alias-label-primary,#ddd);outline:none;font-family:inherit}.aa-btn{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));background:transparent;color:var(--dsw-alias-label-primary,#ddd);border-radius:8px;padding:5px 12px;font-size:12px;cursor:pointer}.aa-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}.aa-btn:disabled{opacity:.5;cursor:default}.aa-btn.is-saved{color:var(--dsw-alias-state-success-primary,#2ecc71);border-color:var(--dsw-alias-state-success-primary,#2ecc71)}.aa-btn.is-danger{color:var(--dsw-alias-state-error-primary,#e74c3c)}.aa-btn.is-on{color:var(--dsw-alias-state-success-primary,#2ecc71);border-color:var(--dsw-alias-state-success-primary,rgba(46,204,113,.5));background:var(--dsw-alias-state-success-tertiary,rgba(46,204,113,.08))}.aa-pill{font-size:11px;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l2,rgba(127,127,127,.3));color:var(--dsw-alias-label-tertiary,#999)}.aa-pill.is-warn{color:var(--dsw-alias-state-warn-primary,#f1c40f);border-color:var(--dsw-alias-state-warn-primary,rgba(241,196,15,.45))}.aa-ok{color:var(--dsw-alias-state-success-primary,#2ecc71);font-size:12px}.aa-err{color:var(--dsw-alias-state-error-primary,#e74c3c);font-size:12px}.aa-list{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--dsw-alias-label-secondary,#bbb)}.aa-item{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px dashed var(--dsw-alias-border-l2,rgba(127,127,127,.18))}.aa-item:last-child{border-bottom:none}.aa-muted{color:var(--dsw-alias-label-tertiary,#999)}";
      document.head.appendChild(tag);
    }

    function apiGet() {
      return fetch("/api/dsh-auto-archive/state").then((r) => r.json()).catch(() => null);
    }
    function apiPostConfig(config) {
      return fetch("/api/dsh-auto-archive/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      }).then((r) => r.json()).catch(() => null);
    }
    function apiRun(dryRun) {
      return fetch("/api/dsh-auto-archive/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun: dryRun }),
      }).then((r) => r.json()).catch(() => null);
    }

    function fmtMB(bytes) {
      const n = Number(bytes) || 0;
      if (n >= 1024 * 1024 * 1024) return (n / 1024 / 1024 / 1024).toFixed(1) + ' GB';
      if (n >= 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
      if (n >= 1024) return (n / 1024).toFixed(0) + ' KB';
      return n + ' B';
    }
    function fmtTime(ms) {
      if (typeof ms !== 'number' || ms <= 0) return '—';
      return new Date(ms).toLocaleString();
    }

    function nextRuleId(rules) {
      const used = new Set((rules || []).map((r) => r.id));
      let i = 1;
      while (used.has('rule-' + i)) i += 1;
      return 'rule-' + i;
    }

    const el = react.createElement;

    function Field(label, control, sub) {
      return el('div', { className: 'aa-field' },
        el('span', null, label),
        control,
        sub ? el('span', { className: 'aa-sub' }, sub) : null
      );
    }

    function Row(label, sub, control) {
      return el('div', { className: 'aa-row' },
        el('div', null,
          el('div', { className: 'aa-label' }, label),
          sub ? el('div', { className: 'aa-sub' }, sub) : null
        ),
        control
      );
    }

    function Toggle(on, onClick, textOn, textOff) {
      return el('button', {
        type: 'button',
        className: 'aa-btn' + (on ? ' is-on' : ''),
        onClick: onClick,
      }, on ? (textOn || '已开启') : (textOff || '已关闭'));
    }
    function SettingsPanel(props) {
      const [data, setData] = react.useState(null);
      const [form, setForm] = react.useState(null);
      const [msg, setMsg] = react.useState(null);
      const [saved, setSaved] = react.useState(false);
      const [busy, setBusy] = react.useState(false);

      const load = () => apiGet().then((d) => {
        if (!d || d.ok !== true) return;
        setData(d);
        setForm((prev) => prev === null ? d.config : prev);
      }).catch(() => {});

      react.useEffect(() => { load(); }, []);

      const update = (patch) => setForm((prev) => ({ ...prev, ...patch }));
      const updateRule = (id, patch) => setForm((prev) => ({
        ...prev,
        rules: prev.rules.map((rule) => rule.id === id ? { ...rule, ...patch } : rule),
      }));
      const addRule = () => setForm((prev) => ({
        ...prev,
        rules: [...prev.rules, { id: nextRuleId(prev.rules), name: '新规则', enabled: true, workspace: '', olderThanDays: 90, minSizeMB: 3, minEvents: 0, titleContains: '' }],
      }));
      const removeRule = (id) => setForm((prev) => ({ ...prev, rules: prev.rules.filter((rule) => rule.id !== id) }));

      const save = () => {
        if (form === null) return;
        setBusy(true);
        apiPostConfig(form).then((res) => {
          setBusy(false);
          if (res && res.ok === true) {
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
            setMsg({ kind: 'ok', text: '已保存，下一轮按新规则跑' });
            load();
          } else {
            setMsg({ kind: 'err', text: '保存失败：' + ((res && res.error) || '未知错误') });
          }
        });
      };

      const run = (dry) => {
        if (!dry && typeof window !== 'undefined' && typeof window.confirm === 'function') {
          if (form !== null && form.dryRun === true) {
            if (!window.confirm('当前是「试运行」模式，这次不会真的归档。要真归档请先关掉试运行并保存。仍要试运行吗？')) return;
          } else if (!window.confirm('现在真的归档一次？命中规则的会话会从侧栏收起（可撤销）。')) {
            return;
          }
        }
        setBusy(true);
        setMsg(null);
        apiRun(dry).then((res) => {
          setBusy(false);
          if (res && res.ok === true) {
            const r = res.result || {};
            setMsg({
              kind: 'ok',
              text: (r.dryRun ? '试运行完成：命中 ' : '执行完成：归档 ') +
                (r.dryRun ? (r.candidates ? r.candidates.length : 0) + ' 个' : (r.archived ? r.archived.length : 0) + ' 个'),
            });
            load();
          } else {
            setMsg({ kind: 'err', text: '运行失败：' + ((res && res.error) || '未知错误') });
          }
        });
      };

      const applyPreset = (id) => {
        const preset = ((data && data.presets) || []).find((item) => item.id === id);
        if (preset === undefined) return;
        update({ rules: preset.rules.map((rule) => ({ ...rule })) });
        setMsg({ kind: 'ok', text: '已套用预设「' + id + '」，记得点保存' });
      };
      const last = data && data.state ? data.state.lastResult : null;
      const presets = (data && data.presets) || [];
      const presetLabels = { conservative: '保守', standard: '标准', aggressive: '激进' };

      if (form === null) return el('div', { className: 'aa-panel' }, el('div', { className: 'aa-sub' }, '加载中…'));

      const ruleCard = (rule) => el('div', { className: 'aa-card', key: rule.id },
        el('div', { className: 'aa-card-head' },
          el('input', {
            className: 'aa-input',
            style: { maxWidth: 220 },
            value: rule.name,
            placeholder: '规则名',
            onChange: (e) => updateRule(rule.id, { name: e.target.value }),
          }),
          el('div', null,
            el('button', {
              type: 'button',
              className: 'aa-btn' + (rule.enabled ? ' is-on' : ''),
              onClick: () => updateRule(rule.id, { enabled: !rule.enabled }),
            }, rule.enabled ? '启用' : '停用'),
            el('button', {
              type: 'button',
              className: 'aa-btn is-danger',
              style: { marginLeft: 6 },
              onClick: () => removeRule(rule.id),
            }, '删除')
          )
        ),
        el('div', { className: 'aa-grid' },
          Field('工作区通配（空 = 全部）', el('input', {
            className: 'aa-input', value: rule.workspace, placeholder: '如 *guitar-tool*',
            onChange: (e) => updateRule(rule.id, { workspace: e.target.value }),
          }), '支持 * 和 ?，不区分大小写'),
          Field('标题包含（可选）', el('input', {
            className: 'aa-input', value: rule.titleContains, placeholder: '如 调研',
            onChange: (e) => updateRule(rule.id, { titleContains: e.target.value }),
          }), '只归档标题含该词的会话'),
          Field('超过 N 天没动', el('input', {
            className: 'aa-input', type: 'number', min: 1, max: 3650, value: rule.olderThanDays,
            onChange: (e) => updateRule(rule.id, { olderThanDays: Number(e.target.value) }),
          })),
          Field('至少多大（MB）', el('input', {
            className: 'aa-input', type: 'number', min: 0, step: 0.1, value: rule.minSizeMB,
            onChange: (e) => updateRule(rule.id, { minSizeMB: Number(e.target.value) }),
          }), '字节数来自会话日志体积')
        )
      );

      const listOf = (items, emptyText) => items.length === 0
        ? el('div', { className: 'aa-sub' }, emptyText)
        : el('div', { className: 'aa-list' }, ...items.map((item) => el('div', { className: 'aa-item', key: item.sessionId },
          el('span', null, (item.title || item.sessionId) + ' · ' + (item.ruleName || '')),
          el('span', { className: 'aa-muted' }, Math.round(item.ageDays) + ' 天前 · ' + fmtMB(item.sizeBytes))
        )));
      return el('div', { className: 'aa-panel' },
        props && props.inCard ? null : el('h3', { style: { margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' } }, '自动归档'),
        el('div', { className: 'aa-row' },
          el('div', null,
            el('div', { className: 'aa-label' }, '上次运行：' + fmtTime(data && data.state ? data.state.lastRunAt : null)),
            el('div', { className: 'aa-sub' }, last
              ? (last.dryRun ? '试运行' : '执行') + ' · 命中 ' + ((last.candidates || []).length) + ' 个 · 归档 ' + ((last.archived || []).length) + ' 个 · 失败 ' + ((last.failed || []).length) + ' 个'
              : '还没跑过，等定时器或点「立即试运行」')
          ),
          el('span', { className: 'aa-pill' + (form.dryRun ? ' is-warn' : '') }, form.dryRun ? '试运行模式' : '真归档模式')
        ),
        Row('启用自动归档', '关掉后定时器空转，不扫描、不归档', Toggle(form.enabled, () => update({ enabled: !form.enabled }))),
        Row('试运行（只出报告不动手）', '第一次建议开着跑一周，看报告再关', Toggle(form.dryRun, () => update({ dryRun: !form.dryRun }))),
        Row('启动后补跑一次', '宿主重启 90 秒后检查一次（避免关机期间错过）', Toggle(form.runOnStartup, () => update({ runOnStartup: !form.runOnStartup }))),
        el('div', { className: 'aa-grid' },
          Field('检查间隔（小时）', el('input', { className: 'aa-input', type: 'number', min: 1, max: 720, value: form.intervalHours, onChange: (e) => update({ intervalHours: Number(e.target.value) }) })),
          Field('单次最多归档（个）', el('input', { className: 'aa-input', type: 'number', min: 1, max: 200, value: form.maxPerRun, onChange: (e) => update({ maxPerRun: Number(e.target.value) }) })),
          Field('最近活动保护（天）', el('input', { className: 'aa-input', type: 'number', min: 1, max: 365, value: form.recentDays, onChange: (e) => update({ recentDays: Number(e.target.value) }) }), '最近 N 天动过的会话绝不归档'),
          Field('置顶保护', Toggle(form.keepPinned, () => update({ keepPinned: !form.keepPinned })), '置顶会话不归档')
        ),
        el('div', { className: 'aa-card' },
          el('div', { className: 'aa-card-head' },
            el('div', { className: 'aa-card-title' }, '预设规则'),
            el('div', { style: { display: 'flex', gap: 6 } }, ...presets.map((preset) => el('button', {
              type: 'button', key: preset.id, className: 'aa-btn', onClick: () => applyPreset(preset.id),
            }, presetLabels[preset.id] || preset.id)))
          ),
          el('div', { className: 'aa-sub' }, '套用预设会替换下方规则列表（保护项不动），记得点保存')
        ),
        el('div', { className: 'aa-card' },
          el('div', { className: 'aa-card-head' },
            el('div', { className: 'aa-card-title' }, '规则（从上到下，命中第一条生效）'),
            el('button', { type: 'button', className: 'aa-btn', onClick: addRule }, '+ 新增规则')
          ),
          ...form.rules.map((rule) => ruleCard(rule))
        ),
        el('div', { className: 'aa-card' },
          el('div', { className: 'aa-card-title' }, '保护名单'),
          Field('永不归档的工作区（每行一个通配）', el('textarea', {
            className: 'aa-textarea',
            value: (form.keepWorkspaces || []).join('\n'),
            placeholder: '*Documents/DSH/chat*\n*child*',
            onChange: (e) => update({ keepWorkspaces: e.target.value.split('\n').map((line) => line.trim()).filter((line) => line !== '') }),
          }), '匹配会话所在目录；* 表示任意'),
          Field('标题含这些词的永不归档（每行一个）', el('textarea', {
            className: 'aa-textarea',
            value: (form.keepTitleContains || []).join('\n'),
            placeholder: '求职\n简历\n育儿',
            onChange: (e) => update({ keepTitleContains: e.target.value.split('\n').map((line) => line.trim()).filter((line) => line !== '') }),
          }))
        ),
        el('div', { className: 'aa-row' },
          el('div', null,
            el('button', { type: 'button', className: 'aa-btn' + (saved ? ' is-saved' : ''), onClick: save, disabled: busy }, saved ? '✓ 已保存' : '保存'),
            el('button', { type: 'button', className: 'aa-btn', style: { marginLeft: 8 }, onClick: () => run(true), disabled: busy }, '立即试运行'),
            el('button', { type: 'button', className: 'aa-btn is-danger', style: { marginLeft: 8 }, onClick: () => run(false), disabled: busy }, '立即执行一次')
          ),
          msg ? el('span', { className: msg.kind === 'ok' ? 'aa-ok' : 'aa-err' }, msg.text) : null
        ),
        last ? el('div', { className: 'aa-card' },
          el('div', { className: 'aa-card-title' }, '最近一次结果' + (last.dryRun ? '（试运行，未执行）' : '')),
          listOf(last.candidates || [], '这次没有命中的会话'),
          ((last.failed || []).length > 0)
            ? el('div', null, el('div', { className: 'aa-sub' }, '失败（多为正在运行，被官方守卫拦下）：'),
                el('div', { className: 'aa-list' }, ...last.failed.map((item) => el('div', { className: 'aa-item', key: item.sessionId },
                  el('span', null, (item.title || item.sessionId)),
                  el('span', { className: 'aa-muted' }, item.error + ': ' + item.message)
                ))))
            : null
        ) : null
      );
    }
    function apply(ctx) {
      insertCss();
      const slots = ctx.get('slots');
      if (slots === undefined) return;
      slots.inject('settings.section', () => slots.register(
        { name: 'settings.section', id: 'dsh-auto-archive-settings', order: 26, label: '自动归档' },
        () => react.createElement(SettingsPanel, null)
      ));
      slots.inject('plugins.row.config', () => slots.register(
        { name: 'plugins.row.config', key: 'dsh-auto-archive#auto-archive', order: 30, label: '自动归档' },
        () => react.createElement(SettingsPanel, { inCard: true })
      ));
      slots.inject('plugins.bundle.config', () => slots.register(
        { name: 'plugins.bundle.config', key: 'dsh-auto-archive', order: 30, label: '自动归档' },
        () => react.createElement(SettingsPanel, { inCard: true })
      ));
    }

    exports.inject = inject;
    exports.apply = apply;
    return module.exports;
  }
});
