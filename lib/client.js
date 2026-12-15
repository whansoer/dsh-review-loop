// dsh-review-loop browser settings page.
//
// Registers into the Plugins page's `plugins.row.config` slot for the
// `dsh-review-loop#review-loop` row. The form reads and writes the row's
// settings namespace (`review-loop`) through DSH's `configForms` service.
//
// Plain JavaScript on purpose: the host serves this file as-is (package
// export `./client`); React is provided by the shell's module loader.
window.__ModuleLoader__.load({
  id: 'dsh-review-loop',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const NS = 'review-loop';
    const LOCALE_NS = 'settings.reviewLoop';
    const SLOT = 'plugins.row.config';
    const SLOT_KEY = 'dsh-review-loop#review-loop';

    const zh = {
      title: 'Review Loop',
      summary: '主模型干活，另一个模型在关键节点复核。',
      loading: '加载中…',
      unavailable: '该插件当前未加载，暂时无法配置。',
      readOnly: '本部署的设置为只读。',
      sectionReview: '审阅',
      enabled: '启用插件',
      mode: '审阅模式',
      modeTool: '仅工具（模型按需调用）',
      modeProactive: '自动审阅（每 N 步 + 轮次结束）',
      modeBoth: '两者都开',
      reviewEverySteps: '每 N 步审阅',
      sectionAdvisor: '顾问模型',
      provider: 'Provider',
      model: 'Model',
      catalogLoading: '正在读取模型目录…',
      catalogFailed: '模型目录不可用，可直接填写 provider 和 model id。',
      catalogEmpty: '没有读取到可用模型，可直接填写 provider 和 model id。',
      notInCatalog: '（不在目录中）',
      sectionBudget: '上下文与预算',
      maxInputChars: '单次记录上限（字符）',
      maxAdviceChars: '建议长度上限（字符）',
      timeoutMs: '单次超时（毫秒）',
      sectionPlan: '规划模式',
      planEnabled: '启用 mode=plan',
      planDir: '计划目录',
      planDirHint: '相对会话工作区',
      maxPlanChars: '计划长度上限（字符）',
      save: '保存',
      saving: '保存中…',
      discard: '放弃修改',
      saved: '已保存。配置由 DSH 重新加载。',
      saveFailed: '保存被拒绝：设置可能已被其他页面修改，请重试。',
      saveError: '保存失败：',
      invalidNumber: '请填写不小于 {min} 的整数。',
      invalidText: '此项不能为空。',
    };

    const en = {
      title: 'Review Loop',
      summary: 'The main model works; a second model checks it at key moments.',
      loading: 'Loading…',
      unavailable: 'This plugin is not loaded, so it cannot be configured right now.',
      readOnly: 'This deployment stores settings read-only.',
      sectionReview: 'Review',
      enabled: 'Enable plugin',
      mode: 'Review mode',
      modeTool: 'Tool only (on-demand calls)',
      modeProactive: 'Automatic (every N steps + end of turn)',
      modeBoth: 'Both',
      reviewEverySteps: 'Review every N steps',
      sectionAdvisor: 'Advisor model',
      provider: 'Provider',
      model: 'Model',
      catalogLoading: 'Loading the model catalog…',
      catalogFailed: 'The model catalog is unavailable; enter the provider and model id directly.',
      catalogEmpty: 'No models were returned; enter the provider and model id directly.',
      notInCatalog: ' (not in catalog)',
      sectionBudget: 'Context and budget',
      maxInputChars: 'Transcript limit (chars)',
      maxAdviceChars: 'Advice limit (chars)',
      timeoutMs: 'Timeout (ms)',
      sectionPlan: 'Plan mode',
      planEnabled: 'Enable mode=plan',
      planDir: 'Plan directory',
      planDirHint: 'Relative to the session workspace',
      maxPlanChars: 'Plan limit (chars)',
      save: 'Save',
      saving: 'Saving…',
      discard: 'Discard',
      saved: 'Saved. DSH reloads the configuration.',
      saveFailed: 'The save was refused: the settings may have changed elsewhere. Try again.',
      saveError: 'Save failed: ',
      invalidNumber: 'Enter an integer of at least {min}.',
      invalidText: 'This field cannot be empty.',
    };

    const styles = {
      card: {
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        borderRadius: 12,
        padding: '18px 20px',
        color: 'var(--dsw-alias-label-primary, inherit)',
        display: 'grid',
        gap: 18,
      },
      description: {
        margin: 0,
        color: 'var(--dsw-alias-label-secondary, #666)',
        fontSize: 13,
        lineHeight: 1.6,
      },
      section: {
        display: 'grid',
        gap: 10,
        paddingTop: 14,
        borderTop: '1px solid var(--dsw-alias-border-l1, #eee)',
      },
      sectionTitle: {
        margin: 0,
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: '.02em',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      row: {
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        minHeight: 30,
      },
      label: {
        flex: '0 0 200px',
        fontSize: 13,
        color: 'var(--dsw-alias-label-secondary, #666)',
      },
      control: {
        flex: '1 1 220px',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      },
      input: {
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 10px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        background: 'transparent',
        color: 'inherit',
        fontSize: 13,
        fontFamily: 'inherit',
      },
      select: {
        width: '100%',
        boxSizing: 'border-box',
        padding: '7px 10px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        background: 'transparent',
        color: 'inherit',
        fontSize: 13,
        fontFamily: 'inherit',
      },
      hint: {
        fontSize: 12,
        color: 'var(--dsw-alias-label-tertiary, #888)',
        lineHeight: 1.5,
      },
      actions: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        paddingTop: 4,
      },
      save: {
        padding: '8px 16px',
        borderRadius: 8,
        border: '1px solid #4f46e5',
        background: '#4f46e5',
        color: '#fff',
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: 600,
        fontFamily: 'inherit',
      },
      discard: {
        padding: '8px 14px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l2, #ddd)',
        background: 'transparent',
        color: 'inherit',
        cursor: 'pointer',
        fontSize: 13,
        fontFamily: 'inherit',
      },
      ok: { fontSize: 12.5, color: 'var(--dsw-alias-label-success, #15803d)' },
      error: { fontSize: 12.5, color: 'var(--dsw-alias-label-danger, #b42318)' },
    };

    const DEFAULT_DRAFT = {
      enabled: true,
      mode: 'both',
      reviewEverySteps: '10',
      provider: '',
      model: '',
      planEnabled: true,
      planDir: '.review-loop/plans',
      maxPlanChars: '8000',
      maxInputChars: '60000',
      maxAdviceChars: '6000',
      timeoutMs: '300000',
    };

    function toDraft(value) {
      const source = value && typeof value === 'object' ? value : {};
      const advisor = source.advisor && typeof source.advisor === 'object' ? source.advisor : {};
      const plan = source.plan && typeof source.plan === 'object' ? source.plan : {};
      const budget = source.budget && typeof source.budget === 'object' ? source.budget : {};
      return {
        enabled: source.enabled !== false,
        mode: source.mode === 'tool' || source.mode === 'proactive' || source.mode === 'both' ? source.mode : 'both',
        reviewEverySteps: String(source.reviewEverySteps ?? 10),
        provider: typeof advisor.provider === 'string' ? advisor.provider : '',
        model: typeof advisor.model === 'string' ? advisor.model : '',
        planEnabled: plan.enabled !== false,
        planDir: typeof plan.dir === 'string' ? plan.dir : '.review-loop/plans',
        maxPlanChars: String(plan.maxPlanChars ?? 8000),
        maxInputChars: String(budget.maxInputChars ?? 60000),
        maxAdviceChars: String(budget.maxAdviceChars ?? 6000),
        timeoutMs: String(budget.timeoutMs ?? 300000),
      };
    }

    function parseInteger(raw, min) {
      const text = String(raw ?? '').trim();
      if (!/^\d+$/.test(text)) return undefined;
      const number = Number(text);
      return Number.isSafeInteger(number) && number >= min ? number : undefined;
    }

    function validate(draft, t) {
      const checks = [
        ['reviewEverySteps', 1],
        ['maxPlanChars', 1],
        ['maxInputChars', 2000],
        ['maxAdviceChars', 200],
        ['timeoutMs', 1000],
      ];
      const values = {};
      for (const [field, min] of checks) {
        const number = parseInteger(draft[field], min);
        if (number === undefined) {
          return { ok: false, message: `${t(field)}：${t('invalidNumber', { min })}` };
        }
        values[field] = number;
      }
      for (const field of ['provider', 'model', 'planDir']) {
        if (String(draft[field] ?? '').trim() === '') {
          return { ok: false, message: `${t(field)}：${t('invalidText')}` };
        }
      }
      return {
        ok: true,
        operations: [
          { op: 'set', path: ['enabled'], value: draft.enabled },
          { op: 'set', path: ['mode'], value: draft.mode },
          { op: 'set', path: ['reviewEverySteps'], value: values.reviewEverySteps },
          { op: 'set', path: ['advisor', 'provider'], value: draft.provider.trim() },
          { op: 'set', path: ['advisor', 'model'], value: draft.model.trim() },
          { op: 'set', path: ['plan', 'enabled'], value: draft.planEnabled },
          { op: 'set', path: ['plan', 'dir'], value: draft.planDir.trim() },
          { op: 'set', path: ['plan', 'maxPlanChars'], value: values.maxPlanChars },
          { op: 'set', path: ['budget', 'maxInputChars'], value: values.maxInputChars },
          { op: 'set', path: ['budget', 'maxAdviceChars'], value: values.maxAdviceChars },
          { op: 'set', path: ['budget', 'timeoutMs'], value: values.timeoutMs },
        ],
      };
    }

    function fieldRow(label, control, hint) {
      return h(
        'div',
        { style: styles.row },
        h('span', { style: styles.label }, label),
        h(
          'span',
          { style: styles.control },
          control,
          hint ? h('span', { style: styles.hint }, hint) : null,
        ),
      );
    }

    function toggleRow(id, checked, disabled, onChange, label) {
      return h(
        'div',
        { style: styles.row },
        h('span', { style: styles.label }),
        h('span', { style: styles.control }, checkbox(id, checked, disabled, onChange, label)),
      );
    }

    function checkbox(id, checked, disabled, onChange, label) {
      return h(
        'label',
        { htmlFor: id, style: { display: 'inline-flex', alignItems: 'center', gap: 8, cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 13 } },
        h('input', { id, type: 'checkbox', checked, disabled, onChange: (event) => onChange(event.target.checked) }),
        h('span', null, label),
      );
    }

    function ReviewLoopPage(props) {
      const t = typeof props.t === 'function' ? props.t : (key) => key;
      const form = props.loopForm;
      const view = props.view;

      // Hooks must run unconditionally; the view is fixed per mount.
      const snapshot = React.useSyncExternalStore(
        React.useCallback((notify) => (form ? form.subscribe(notify) : () => {}), [form]),
        React.useCallback(() => (form ? form.getSnapshot() : { status: 'unavailable', value: undefined, writable: false, revision: undefined }), [form]),
      );
      const [draft, setDraft] = React.useState(null);
      const [saving, setSaving] = React.useState(false);
      const [feedback, setFeedback] = React.useState(null);
      const [catalog, setCatalog] = React.useState({ status: 'loading', groups: [] });

      React.useEffect(() => {
        if (view !== 'page' || typeof props.loadCatalog !== 'function') return undefined;
        let alive = true;
        props.loadCatalog().then((response) => {
          if (!alive) return;
          if (response && response.ok) {
            const value = response.value && typeof response.value === 'object' ? response.value : {};
            setCatalog({ status: 'ready', groups: Array.isArray(value.groups) ? value.groups : [] });
          } else {
            setCatalog({ status: 'failed', groups: [] });
          }
        }).catch(() => {
          if (alive) setCatalog({ status: 'failed', groups: [] });
        });
        return () => { alive = false; };
      }, [view, props.loadCatalog]);

      if (view === 'summary') return t('summary');

      if (!form) {
        return h('div', { style: styles.description }, t('unavailable'));
      }
      if (snapshot.status === 'loading') {
        return h('div', { style: styles.description }, t('loading'));
      }
      if (snapshot.status === 'unavailable') {
        return h('div', { style: styles.description }, t('unavailable'));
      }

      const accepted = toDraft(snapshot.value);
      const current = draft ?? accepted;
      const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(accepted);
      const disabled = !snapshot.writable || saving;

      const update = (patch) => {
        setFeedback(null);
        setDraft({ ...current, ...patch });
      };

      const groups = Array.isArray(catalog.groups) ? catalog.groups : [];
      const hasCatalog = catalog.status === 'ready' && groups.length > 0;
      const selectedGroup = groups.find((group) => group && group.id === current.provider);
      const models = selectedGroup && Array.isArray(selectedGroup.models) ? selectedGroup.models : [];
      const providerKnown = groups.some((group) => group && group.id === current.provider);
      const modelKnown = models.some((model) => model && model.id === current.model);

      const save = async () => {
        const checked = validate(current, t);
        if (!checked.ok) {
          setFeedback({ kind: 'error', text: checked.message });
          return;
        }
        setSaving(true);
        setFeedback(null);
        try {
          const acceptedWrite = await form.mutate(checked.operations, snapshot.revision);
          if (acceptedWrite) {
            setDraft(null);
            setFeedback({ kind: 'ok', text: t('saved') });
          } else {
            setFeedback({ kind: 'error', text: t('saveFailed') });
          }
        } catch (error) {
          setFeedback({ kind: 'error', text: t('saveError') + (error && error.message ? error.message : String(error)) });
        } finally {
          setSaving(false);
        }
      };

      const input = (field, options) => h('input', {
        id: `review-loop-${field}`,
        style: styles.input,
        value: current[field],
        disabled,
        onChange: (event) => update({ [field]: event.target.value }),
        ...options,
      });

      const advisorControls = catalog.status === 'loading'
        ? h('div', { style: styles.hint }, t('catalogLoading'))
        : hasCatalog
          ? h(
              'div',
              { style: { display: 'grid', gap: 8 } },
              fieldRow(
                t('provider'),
                h(
                  'select',
                  {
                    id: 'review-loop-provider',
                    style: styles.select,
                    value: current.provider,
                    disabled,
                    onChange: (event) => {
                      const nextProvider = event.target.value;
                      const nextGroup = groups.find((group) => group && group.id === nextProvider);
                      const nextModels = nextGroup && Array.isArray(nextGroup.models) ? nextGroup.models : [];
                      update({ provider: nextProvider, model: nextModels[0] && nextModels[0].id ? nextModels[0].id : '' });
                    },
                  },
                  !providerKnown && current.provider
                    ? h('option', { value: current.provider }, current.provider + t('notInCatalog'))
                    : null,
                  ...groups.map((group) => h('option', { key: group.id, value: group.id }, (group.name || group.id) + ' (' + group.id + ')')),
                ),
              ),
              fieldRow(
                t('model'),
                h(
                  'select',
                  {
                    id: 'review-loop-model',
                    style: styles.select,
                    value: current.model,
                    disabled,
                    onChange: (event) => update({ model: event.target.value }),
                  },
                  !modelKnown && current.model
                    ? h('option', { value: current.model }, current.model + t('notInCatalog'))
                    : null,
                  ...models.map((model) => h('option', { key: model.id, value: model.id }, (model.name || model.id) + ' (' + model.id + ')')),
                ),
              ),
            )
          : h(
              'div',
              { style: { display: 'grid', gap: 8 } },
              h('div', { style: styles.hint }, t(catalog.status === 'ready' ? 'catalogEmpty' : 'catalogFailed')),
              fieldRow(t('provider'), input('provider', { type: 'text', placeholder: 'provider' })),
              fieldRow(t('model'), input('model', { type: 'text', placeholder: 'model' })),
            );

      return h(
        'div',
        { style: styles.card },
        h('p', { style: styles.description }, t('summary')),
        !snapshot.writable ? h('div', { style: styles.hint }, t('readOnly')) : null,

        h(
          'div',
          { style: styles.section },
          h('h3', { style: styles.sectionTitle }, t('sectionReview')),
          toggleRow('review-loop-enabled', current.enabled, disabled, (checked) => update({ enabled: checked }), t('enabled')),
          fieldRow(
            t('mode'),
            h(
              'select',
              {
                id: 'review-loop-mode',
                style: styles.select,
                value: current.mode,
                disabled,
                onChange: (event) => update({ mode: event.target.value }),
              },
              h('option', { value: 'tool' }, t('modeTool')),
              h('option', { value: 'proactive' }, t('modeProactive')),
              h('option', { value: 'both' }, t('modeBoth')),
            ),
          ),
          fieldRow(t('reviewEverySteps'), input('reviewEverySteps', { type: 'number', min: 1, step: 1 })),
        ),

        h(
          'div',
          { style: styles.section },
          h('h3', { style: styles.sectionTitle }, t('sectionAdvisor')),
          advisorControls,
        ),

        h(
          'div',
          { style: styles.section },
          h('h3', { style: styles.sectionTitle }, t('sectionBudget')),
          fieldRow(t('maxInputChars'), input('maxInputChars', { type: 'number', min: 2000, step: 1000 })),
          fieldRow(t('maxAdviceChars'), input('maxAdviceChars', { type: 'number', min: 200, step: 100 })),
          fieldRow(t('timeoutMs'), input('timeoutMs', { type: 'number', min: 1000, step: 1000 })),
        ),

        h(
          'div',
          { style: styles.section },
          h('h3', { style: styles.sectionTitle }, t('sectionPlan')),
          toggleRow('review-loop-plan-enabled', current.planEnabled, disabled, (checked) => update({ planEnabled: checked }), t('planEnabled')),
          fieldRow(t('planDir'), input('planDir', { type: 'text' }), t('planDirHint')),
          fieldRow(t('maxPlanChars'), input('maxPlanChars', { type: 'number', min: 1, step: 100 })),
        ),

        h(
          'div',
          { style: styles.actions },
          h(
            'button',
            { type: 'button', style: { ...styles.save, opacity: disabled || !dirty ? 0.55 : 1, cursor: disabled || !dirty ? 'not-allowed' : 'pointer' }, disabled: disabled || !dirty, onClick: () => void save() },
            saving ? t('saving') : t('save'),
          ),
          h(
            'button',
            {
              type: 'button',
              style: styles.discard,
              disabled: saving || draft === null,
              onClick: () => { setDraft(null); setFeedback(null); },
            },
            t('discard'),
          ),
          feedback ? h('span', { style: feedback.kind === 'ok' ? styles.ok : styles.error }, feedback.text) : null,
        ),
      );
    }

    const inject = ['slots', 'locale', 'configForms', 'remote', 'remote.session'];

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'review-loop: locale dictionaries');
      const form = ctx.configForms.get(NS);
      let catalogPromise;
      const loadCatalog = () => {
        if (catalogPromise === undefined) {
          catalogPromise = ctx.remote.session.modelCatalog().catch((error) => {
            catalogPromise = undefined;
            throw error;
          });
        }
        return catalogPromise;
      };
      ctx.effect(
        () => ctx.configForms.whileServed([NS], () => ctx.slots.inject(SLOT, () => ctx.slots.register(
          {
            name: SLOT,
            key: SLOT_KEY,
            locale: LOCALE_NS,
            inject: () => ({ loopForm: form, loadCatalog }),
          },
          ReviewLoopPage,
        ))),
        'review-loop: settings page',
      );
    }

    return { name: 'review-loop-settings', inject, apply };
  },
});
