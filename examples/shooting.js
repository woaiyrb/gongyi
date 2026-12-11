(() => {
  'use strict';
  const guide = globalThis.ShootingGuide;
  const key = 'weiguang-shooting-current-v2';
  const legacyKey = 'weiguang-shooting-v1';
  const modelPreferenceKey = 'weiguang-model-v1';
  let legacyTrainingDraft = null;
  const $ = id => document.getElementById(id);
  const enums = {
    audience: ['student', 'elder', 'disability', 'general'], ageGroup: ['unknown', 'minor', 'adult'], stage: ['unknown', 'primary', 'middle', 'high'],
    temperament: ['unknown', 'quiet', 'outgoing'], interest: ['unknown', 'daily', 'drawing', 'sport', 'craft', 'music', 'other'],
    mobility: ['unknown', 'free', 'home', 'seated'], resources: ['unknown', 'basic', 'paper'], history: ['none', 'available'],
  };
  const fields = [...Object.keys(enums), 'province', 'background', 'reference', 'conditions', 'interestText', 'projectName'];
  let step = 1;
  let activityId = '';
  let completed = new Set();
  let shotNotes = {};
  let reviewed = false;
  let dirty = false;
  let currentPlan = null;
  let documentSource = null;
  function renderDocumentSource() {
    $('shoot-document-source').hidden=!documentSource;
    $('shoot-document-evidence').replaceChildren();
    if(!documentSource)return;
    const title=document.createElement('p');title.textContent=documentSource.name+(documentSource.edited?' · 带入文字已编辑，请对照原文':' · 原文段落');
    $('shoot-document-evidence').append(title);
    for(const item of documentSource.evidence){const line=document.createElement('p');line.textContent=item.location+'：'+item.quote;$('shoot-document-evidence').append(line);}
  }
  let hasStored = false;
  let generation = { mode: 'local' };
  let service = { mode: 'checking', token: '', model: '', models: [] };
  let pending = null;
  let writingBusy = false;
  let disabledBeforeRequest = [];
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const profile = () => Object.fromEntries(fields.map(field => [field, $(`shoot-${field}`).value.trim()]));
  const list = values => `<ul>${values.map(value => `<li>${escape(value)}</li>`).join('')}</ul>`;
  const planKey = () => {
    const input = profile();
    // Keep earlier saved AI plans compatible when no custom conditions were added.
    if (!input.conditions) delete input.conditions;
    if (!input.interestText) delete input.interestText;
    if (!input.projectName) delete input.projectName;
    if (input.ageGroup === 'unknown') delete input.ageGroup;
    return JSON.stringify({ profile: input, activityId });
  };

  function updateGenerateButton() {
    $('model-select').disabled = service.mode !== 'ai' || !!pending || writingBusy;
    $('shoot-build').disabled = !!pending || !activityId || service.mode === 'checking';
    $('shoot-build').textContent = pending ? '正在生成…' : service.mode === 'ai' ? '生成 AI 拍摄清单' : '生成本地规则清单';
    $('shoot-local').hidden = service.mode !== 'ai' || !!pending;
  }

  function renderModelSettings(message) {
    const select = $('model-select');
    select.replaceChildren();
    if (service.mode === 'ai') {
      for (const model of service.models) select.add(new Option(model, model));
      select.value = service.model;
      select.disabled = !!pending;
    } else {
      select.add(new Option('本地规则清单', ''));
      select.disabled = true;
    }
    $('model-status').textContent = message;
  }

  async function connectService() {
    if (globalThis.WeiguangOffline === true) {
      service.mode = 'local';
      $('generation-service').textContent = '离线版';
      renderModelSettings('离线版使用本地规则，不连接大模型。');
      updateGenerateButton();
      return;
    }
    if (!['http:', 'https:'].includes(location.protocol)) {
      service.mode = 'local';
      $('generation-service').textContent = '本地模式';
      renderModelSettings('当前直接打开本地文件。启动本机服务并从服务地址打开后，可选择大模型。');
      updateGenerateButton();
      return;
    }
    try {
      const response = await fetch('/api/health', { signal: AbortSignal.timeout(5000), cache: 'no-store' });
      if (!response.ok) throw new Error('Unavailable');
      const data = await response.json();
      if (data.modelConfigured === true && typeof data.csrfToken === 'string' && typeof data.model === 'string') {
        const models = [...new Set([data.model, ...(Array.isArray(data.models) ? data.models.filter(model => typeof model === 'string' && model.trim()) : [])])];
        let preferred = '';
        try { preferred = localStorage.getItem(modelPreferenceKey) || ''; } catch { /* The current session can still choose a model. */ }
        const model = models.includes(preferred) ? preferred : data.model;
        service = {mode:'ai', token:data.csrfToken, model, models};
        $('shoot-privacy-label').textContent = '资料已脱敏，同意用于 AI 生成';
        $('generation-service').textContent = `AI · ${model}`;
        renderModelSettings(preferred && !models.includes(preferred) ? `之前所选模型已不在列表中，已改用 ${model}。` : `当前使用 ${model}。选择后将在下一次生成时生效。`);
      } else {
        service.mode = 'local';
        $('generation-service').textContent = '本地模式 · AI 未配置';
        renderModelSettings('AI 尚未配置，当前使用本地规则。可展开下方说明配置接口和模型。');
      }
    } catch {
      service.mode = 'local';
      $('generation-service').textContent = '本地模式 · 未连接服务';
      renderModelSettings('未连接本机模型服务。请启动服务后刷新；当前可生成本地规则清单。');
    }
    updateGenerateButton();
  }

  function setBusy(busy) {
    if (busy) {
      disabledBeforeRequest = [...document.querySelectorAll('#shooting-form input,#shooting-form select,#shooting-form textarea,#shooting-form button,#shoot-example-student,#shoot-example-elder,#model-select')].map(el => [el, el.disabled]);
      disabledBeforeRequest.forEach(([el]) => { el.disabled = true; });
      $('shoot-cancel').disabled = false;
    } else {
      disabledBeforeRequest.forEach(([el, disabled]) => { el.disabled = disabled; });
      disabledBeforeRequest = [];
    }
    $('shoot-generating').hidden = !busy;
    $('shoot-cancel').hidden = !busy;
    $('shooting-form').setAttribute('aria-busy', String(busy));
    updateGenerateButton();
  }

  function localPlan() {
    if (!validate()) return;
    generation = {mode:'local'};
    renderPlan(guide.buildPlan(profile(), activityId));
    setStep(3);
    dirty = true;
    $('shoot-status').textContent = '已生成本地规则清单，未调用模型；尚未保存。';
  }

  async function requestPlan() {
    if (pending || !validate()) return;
    if (service.mode !== 'ai') { localPlan(); return; }
    const inputKey = planKey();
    const controller = new AbortController();
    pending = controller;
    $('shoot-api-error').textContent = '';
    setBusy(true);
    try {
      const response = await fetch('/api/plans', {
        method:'POST', headers:{'Content-Type':'application/json', 'X-Workbench-Token':service.token},
        body:JSON.stringify({profile:profile(), activityId, privacyConfirmed:reviewed, model:service.model}),
        signal:AbortSignal.any([controller.signal, AbortSignal.timeout(185000)]),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.error?.message === 'string' ? data.error.message : '生成失败，请稍后重试。');
      if (!globalThis.ShootingPlanSchema.validPlan(data.plan, activityId, true) || data.generation?.mode !== 'ai' || typeof data.generation.model !== 'string') throw new Error('服务返回的清单不完整，请重新生成。');
      if (controller.signal.aborted || inputKey !== planKey()) return;
      completed.clear();
      shotNotes = {};
      generation = {mode:'ai', model:data.generation.model, generatedAt:data.generation.generatedAt};
      renderPlan(data.plan);
      setStep(3);
      dirty = true;
      $('shoot-status').textContent = 'AI 清单已生成，请人工核对；尚未保存。';
    } catch (error) {
      $('shoot-api-error').textContent = controller.signal.aborted ? '已取消生成，资料仍保留。' : error.name === 'TimeoutError' ? '等待超时，资料仍保留；请重试或使用本地规则清单。' : error instanceof TypeError ? '无法连接生成服务，资料仍保留；请确认后端正在运行。' : error.message;
    } finally {
      pending = null;
      setBusy(false);
    }
  }

  function setStep(next, focus = true) {
    step = next;
    ['shoot-profile', 'shoot-interactions', 'shoot-plan'].forEach((id, index) => { $(id).hidden = index + 1 !== next; });
    document.querySelectorAll('[data-shoot-step]').forEach((el, index) => {
      if (index + 1 === next) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
      el.classList.toggle('is-done', index + 1 < next);
    });
    if (focus) $(['profile-title', 'interactions-title', 'plan-title'][next - 1]).focus();
    updateContext();
  }

  function updateContext() {
    const p = profile();
    const context = guide.interestContext(p);
    $('shoot-interest-status').textContent = guide.interestSummary(context);
    $('shoot-topic-summary').textContent = guide.interestSummary(context);
    $('stage-field').hidden = p.audience !== 'student';
    $('project-name-field').hidden = p.audience !== 'general';
    $('shoot-context').textContent = `${p.projectName || guide.labels.audience[p.audience]} · ${$('shoot-temperament').selectedOptions[0].textContent} · ${$('shoot-mobility').selectedOptions[0].textContent}${activityId && currentPlan ? ` · ${currentPlan.activity.title}` : ''}`;
  }

  function invalidate() {
    $('shoot-restored').hidden = true;
    pending?.abort();
    reviewed = false;
    $('shoot-privacy').checked = false;
    activityId = '';
    currentPlan = null;
    generation = {mode:'local'};
    completed.clear();
    shotNotes = {};
    $('field-guide').replaceChildren();
    $('shoot-choices').replaceChildren();
    dirty = true;
    $('shoot-status').textContent = '资料有修改，请重新核对脱敏并匹配；尚未保存。';
    $('shoot-error').textContent = '';
    $('shoot-api-error').textContent = '';
    updateContext();
  }

  function validate() {
    const p = profile();
    const issues = [];
    if (!p.background) issues.push('请写下已知兴趣或生活条件，不清楚的写“待确认”。');
    if (p.interest === 'other' && !p.interestText) issues.push('选择其他兴趣后，请填写具体兴趣；也可选“按背景原文”直接使用背景。');
    if (p.audience === 'student' && p.ageGroup === 'adult') issues.push('当前助学项目面向中小学生，请核对年龄选项。');
    if (!$('shoot-privacy').checked) issues.push('请先人工核对资料脱敏，再勾选确认。');
    $('shoot-background').setAttribute('aria-invalid', String(!p.background));
    $('shoot-error').textContent = issues.join(' ');
    if (issues.length) {
      setStep(1, false);
      (!p.background ? $('shoot-background') : p.interest === 'other' && !p.interestText ? $('shoot-interestText') : p.audience === 'student' && p.ageGroup === 'adult' ? $('shoot-ageGroup') : $('shoot-privacy')).focus();
      return false;
    }
    reviewed = true;
    return true;
  }

  function renderChoices() {
    const options = guide.recommend(profile());
    if (!options.some(item => item.id === activityId)) activityId = options[0]?.id || '';
    updateGenerateButton();
    $('shoot-choices').innerHTML = options.map((item, index) => `<label class="interaction-card">
      <input type="radio" name="shoot-activity" value="${escape(item.id)}" ${item.id === activityId ? 'checked' : ''}>
      <span><span class="interaction-heading">${escape(item.title)} <small>${index === 0 ? '优先试试' : '也可以'}</small></span>
      <span class="interaction-reason">${escape(item.reason)}</span>
      <span class="interaction-preview">开口可以这样说：${escape(item.prompt)}</span>
      <span class="interaction-preview">${escape(item.duration)} · 不适合时：${escape(item.fallback)}</span></span></label>`).join('');
  }

  function renderPlan(plan = guide.buildPlan(profile(), activityId)) {
    currentPlan = plan;
    const p = currentPlan;
    const a = p.activity;
    const selected = guide.recommend(profile()).find(item => item.id === a.id);
    const shotIds = new Set(p.shots.map(shot => shot.id));
    completed = new Set([...completed].filter(id => shotIds.has(id)));
    $('field-guide').innerHTML = `<div class="guide-heading"><p class="eyebrow">现场执行单 · ${generation.mode === 'ai' ? `AI 建议 / ${escape(generation.model)}` : '本地规则建议'}</p><h4>${escape(p.title)}</h4><p class="chosen-interaction">选择的互动方式：${escape(selected?.title || a.title)}</p><p>${escape(p.summary)}</p></div>
      ${p.materials ? `<div class="guide-section"><h4>要带什么、还缺什么</h4>${list(p.materials)}</div>` : ''}
      <div class="guide-section"><h4>拍前还要问清楚</h4>${list(p.preflight)}</div>
      ${profile().reference ? `<div class="guide-section"><h4>人工记录的参考方法 · 待核验</h4><p>${escape(profile().reference)}</p><p>只借鉴组织互动的方法，现场是否适用另行判断；不套用参考视频中的人物经历或台词。</p></div>` : ''}
      <div class="guide-section"><h4>这次互动：${escape(a.title)}</h4><p class="guide-quote">${escape(a.prompt)}</p>${list(a.steps)}<p><strong>不顺利时：</strong>${escape(a.fallback)}</p></div>
      <div class="guide-section"><h4>顺着回应聊，不急着问完</h4>${list(a.questions || [])}<p>只跟进本人愿意展开的内容；这些是话题邀请，不是必须念完的采访题。</p></div>
      <div class="guide-section"><h4>镜头清单 · 拍到后勾选</h4><p>建议先横/竖屏统一，再按成片渠道确定构图。下列时长是起步建议，允许按人物节奏调整。</p>
      ${p.shots.map((shot, index) => `<article class="shot-card"><label class="shot-check"><input type="checkbox" name="shoot-shot" value="${escape(shot.id)}" ${completed.has(shot.id) ? 'checked' : ''}><strong>${String(index + 1).padStart(2, '0')} / ${escape(shot.title)}</strong></label><p class="shot-meta">${escape(shot.framing)} · ${escape(shot.duration)}</p><p><strong>怎么拍：</strong>${escape(shot.action)}</p><p><strong>怎么问：</strong>${escape(shot.prompt)}</p>${shot.quality ? `<p><strong>现场检查：</strong>${escape(shot.quality)}</p>` : ''}<p class="shot-source">依据：${escape(shot.source)}</p><label class="profile-field">现场备注 · ${String(index + 1).padStart(2, '0')}<textarea data-shot-note="${escape(shot.id)}" maxlength="300" rows="2" placeholder="文件名、原声时间点、声音问题，或未拍到的原因。请继续使用脱敏信息。">${escape(shotNotes[shot.id] || '')}</textarea></label></article>`).join('')}</div>
      <div class="guide-section"><h4>离场前，回放检查</h4>${list(p.qualityChecks || ['人物原声是否清楚，有无风噪或背景音乐盖住说话声。', '同一行动是否有环境、中景、细节，画面是否稳定、对焦清楚。', '每段首尾留出几秒，避免话未说完就切断；不用为了补镜头要求重演情绪。', '回放确认没有门牌、校牌、联系方式、证件等可识别信息。'])}</div>
      <div class="guide-section guide-gaps"><h4>待确认与补拍</h4>${list(p.gaps)}<p>未拍到、未确认的内容留空，交给剪辑师时写清楚原因。</p></div>
      <div class="guide-section"><h4>交给剪辑师</h4>${list(p.handoff || ['按“案例代号_镜头编号_序号”命名文件，不用真实姓名；保留原始文件。', '标出原声可用的时间点、现场已拍项和未拍原因；可用与否仍需剪辑师回放判断。', '剪辑顺序可从人物自己的行动进入，接原声和生活细节，最后落到已核实的需求；避免补造对白。'])}</div>
      <div class="guide-section"><h4>后续回访</h4><p>${escape(p.followup)}</p></div>`;
    updateCount();
    syncPrintNotes();
    updateContext();
  }

  function syncPrintNotes() {
    $('field-guide').querySelectorAll('[data-shot-note]').forEach(input => {
      let printed = input.nextElementSibling;
      if (!printed || !printed.classList.contains('print-note')) {
        printed = document.createElement('span');
        printed.className = 'print-note';
        input.after(printed);
      }
      printed.textContent = shotNotes[input.dataset.shotNote] || '未记录';
    });
  }

  function updateCount() {
    $('shoot-count').textContent = currentPlan ? `现场已拍 ${completed.size} / ${currentPlan.shots.length} 项 · 勾选不等于授权或审核通过` : '';
  }

  function save() {
    const payload = { version: 1, profile: profile(), documentSource, reviewed, activityId, completed: [...completed], shotNotes, step, generatedPlan:currentPlan, generation, planKey:currentPlan ? planKey() : null };
    try {
      localStorage.setItem(key, JSON.stringify(payload));
      hasStored = true;
      dirty = false;
      $('shoot-status').textContent = '拍摄草稿已保存到本机，同一浏览器和地址可继续。';
      return true;
    } catch {
      $('shoot-status').textContent = '保存失败。请保留页面，可下载已生成的清单。';
      return false;
    }
  }

  function applyProfile(value) {
    documentSource=null; renderDocumentSource();
    for (const field of fields) {
      const input = $(`shoot-${field}`);
      const entry = value[field];
      input.value = enums[field] ? (enums[field].includes(entry) ? entry : enums[field][0]) : (typeof entry === 'string' ? entry.slice(0, input.maxLength) : '');
    }
    updateContext();
  }

  function restore() {
    try {
      const current = localStorage.getItem(key);
      const previous = localStorage.getItem(legacyKey);
      if (previous) {
        try {
          const old = JSON.parse(previous);
          if (old?.caseSnapshot) {
            legacyTrainingDraft = previous;
            $('training-draft-notice').hidden = false;
          }
        } catch { /* Preserve unreadable legacy data without importing it. */ }
      }
      const raw = current || (legacyTrainingDraft ? null : previous);
      hasStored = !!raw;
      const data = JSON.parse(raw || 'null');
      if (!data) {
        if (legacyTrainingDraft) $('shoot-status').textContent = '已保留旧训练案例草稿，请填写本次拍摄对象的资料。';
        return;
      }
      if (data.version !== 1 || !data.profile || typeof data.profile !== 'object') throw new Error('Invalid draft');
      applyProfile(data.profile);
      if(data.documentSource && typeof data.documentSource.name==='string' && Array.isArray(data.documentSource.evidence)) {
        documentSource={name:data.documentSource.name.slice(0,240),edited:!!data.documentSource.edited,evidence:data.documentSource.evidence.filter(item=>typeof item?.quote==='string'&&typeof item?.location==='string').map(item=>({quote:item.quote.slice(0,48000),location:item.location.slice(0,80)}))};
        renderDocumentSource();
      }
      updateContext();
      reviewed = data.reviewed === true && !!profile().background;
      $('shoot-privacy').checked = reviewed;
      const requestedStep = [1, 2, 3].includes(data.step) ? data.step : 1;
      activityId = typeof data.activityId === 'string' ? data.activityId : '';
      completed = new Set(Array.isArray(data.completed) ? data.completed.filter(id => typeof id === 'string') : []);
      shotNotes = Object.fromEntries(Object.entries(data.shotNotes && typeof data.shotNotes === 'object' ? data.shotNotes : {}).filter(([id, value]) => /^[a-z-]+$/.test(id) && typeof value === 'string').map(([id, value]) => [id, value.slice(0, 300)]));
      if (reviewed && requestedStep > 1) {
        const validActivity = guide.recommend(profile()).some(item => item.id === activityId);
        renderChoices();
        if (!validActivity) { completed.clear(); shotNotes = {}; }
        if (requestedStep === 3) {
          if (data.planKey === planKey() && globalThis.ShootingPlanSchema.validPlan(data.generatedPlan, activityId)) {
            generation = data.generation?.mode === 'ai' && typeof data.generation.model === 'string' ? {mode:'ai',model:data.generation.model,generatedAt:data.generation.generatedAt} : {mode:'local'};
            renderPlan(data.generatedPlan);
            setStep(3, false);
          } else if (data.generation?.mode === 'ai') {
            completed.clear(); shotNotes = {};
            setStep(2, false);
            $('shoot-api-error').textContent = '已恢复输入，但保存的 AI 清单不完整，请重新生成。';
          } else { renderPlan(); setStep(3, false); }
        } else setStep(requestedStep, false);
      }
      $('shoot-status').textContent = '已恢复本机拍摄草稿；资料变化后需重新核对。';
      $('shoot-restored').textContent = '已恢复上次保存的拍摄草稿，可以继续。';
      $('shoot-restored').hidden = false;
    } catch {
      $('shoot-status').textContent = '本机草稿无法读取，原存档未删除。可重新填写并保存。';
    }
  }

  function loadExample(audience) {
    if ((dirty || hasStored || profile().background) && !window.confirm('用虚构示例替换当前页面的拍摄资料？已保存的草稿要在再次保存后才会被覆盖。')) return;
    applyProfile(audience === 'student' ? {
      audience, stage: 'primary', temperament: 'quiet', interest: 'drawing', mobility: 'home', resources: 'paper', history: 'none', province: '云南',
      background: '虚构示例：小学阶段，慢热，喜欢画身边的植物；家中有纸笔，愿意先画再聊。希望了解学习用品方面的实际需要，细节待机构核实。', reference: '',
    } : {
      audience, stage: 'primary', temperament: 'outgoing', interest: 'craft', mobility: 'seated', resources: 'basic', history: 'none', province: '河北',
      background: '虚构示例：独居老人，愿意聊过去的手艺，坐着交流更舒适。可让本人挑选身边一件愿意展示的物品；具体帮扶需要待确认。', reference: '',
    });
    invalidate();
    setStep(1);
    $('shoot-status').textContent = '已载入虚构示例；请先核对资料，再匹配互动。';
  }

  function exportText() {
    if (!currentPlan) return '';
    const p = profile();
    const lines = ['北京杨帆基金会 · 现场拍摄清单', '这是待执行建议，已拍标记不代表授权或审核通过。', '', `项目：${p.projectName || guide.labels.audience[p.audience]}`, `省份：${p.province || '未填写'}`, `兴趣记录：${guide.interestSummary(guide.interestContext(p))}`, `资料摘要（待核实）：${p.background}`, `现场自定义条件（待核实）：${p.conditions || '未填写'}`, `参考方法（人工输入待核验）：${p.reference || '未填写'}`, ''];
    const clone = $('field-guide').cloneNode(true);
    clone.querySelectorAll('.print-note').forEach(el => el.remove());
    clone.querySelectorAll('input[name="shoot-shot"]').forEach(input => input.replaceWith(document.createTextNode(completed.has(input.value) ? '[已拍] ' : '[待拍] ')));
    clone.querySelectorAll('[data-shot-note]').forEach(input => input.replaceWith(document.createTextNode(shotNotes[input.dataset.shotNote] || '未记录')));
    // Text comes from the same rendered guide so the carried copy matches the page.
    clone.querySelectorAll('h4,p,li,label').forEach(el => { lines.push(el.textContent.trim()); });
    lines.push('', $('shoot-count').textContent, '最终事实、素材使用范围和成片由机构审核。');
    return lines.join('\n\n');
  }

  $('model-select').addEventListener('change', () => {
    const model = $('model-select').value;
    if (pending || writingBusy || service.mode !== 'ai' || !service.models.includes(model)) return;
    service.model = model;
    $('generation-service').textContent = `AI · ${model}`;
    try {
      localStorage.setItem(modelPreferenceKey, model);
      $('model-status').textContent = `已选择 ${model} 并保存在此浏览器，下次生成时生效。`;
    } catch {
      $('model-status').textContent = `本次将使用 ${model}，但浏览器无法保存偏好；刷新后需重新选择。`;
    }
  });
  fields.forEach(field => $(`shoot-${field}`).addEventListener('input', invalidate));
  window.addEventListener('weiguang:document-applied',event=>{documentSource=event.detail;renderDocumentSource();dirty=true;});
  $('shoot-background').addEventListener('input',()=>{if(documentSource){documentSource.edited=true;renderDocumentSource();}});
  $('shoot-privacy').addEventListener('change', () => { reviewed = $('shoot-privacy').checked; dirty = true; $('shoot-status').textContent = '核对状态有修改，尚未保存。'; });
  $('shooting-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!validate()) return;
    renderChoices();
    setStep(2);
    dirty = true;
    $('shoot-status').textContent = `已匹配 ${$('shoot-choices').children.length} 种互动；可保存当前拍摄草稿。`;
  });
  $('shoot-choices').addEventListener('change', event => {
    if (!event.target.matches('[name="shoot-activity"]')) return;
    activityId = event.target.value;
    completed.clear();
    shotNotes = {};
    currentPlan = null;
    dirty = true;
    $('shoot-status').textContent = '互动已调整，现场完成状态已清空；请重新生成清单。';
  });
  $('shoot-build').addEventListener('click', requestPlan);
  $('shoot-local').addEventListener('click', localPlan);
  $('shoot-cancel').addEventListener('click', () => pending?.abort());
  $('field-guide').addEventListener('change', event => {
    if (!event.target.matches('[name="shoot-shot"]')) return;
    if (event.target.checked) completed.add(event.target.value); else completed.delete(event.target.value);
    dirty = true;
    updateCount();
    $('shoot-status').textContent = '现场进度有修改，点击保存后可续写。';
  });
  $('field-guide').addEventListener('input', event => {
    if (!event.target.matches('[data-shot-note]')) return;
    shotNotes[event.target.dataset.shotNote] = event.target.value;
    syncPrintNotes();
    dirty = true;
    $('shoot-status').textContent = '现场备注已修改，保存后与清单一起恢复。';
  });
  $('shoot-back-profile').addEventListener('click', () => { setStep(1); dirty = true; });
  $('shoot-back-interactions').addEventListener('click', () => { setStep(2); dirty = true; });
  $('shoot-save').addEventListener('click', save);
  globalThis.WorkbenchShooting = {
    getContext: () => ({background:profile().background,plan:currentPlan ? JSON.parse(JSON.stringify(currentPlan)) : null,completed:[...completed],shotNotes:{...shotNotes},generation:{...generation}}),
    setWritingBusy: busy => { writingBusy=busy; updateGenerateButton(); },
  };
  $('shoot-write')?.addEventListener('click', () => globalThis.WorkbenchWriting?.importCurrent());
  $('shoot-example-student').addEventListener('click', () => loadExample('student'));
  $('shoot-example-elder').addEventListener('click', () => loadExample('elder'));
  $('download-training-draft').addEventListener('click', () => {
    if (!legacyTrainingDraft) return;
    if (globalThis.AndroidOffline?.exportText) {
      AndroidOffline.exportText('旧训练案例草稿-仅供核对.json', legacyTrainingDraft);
      return;
    }
    const url = URL.createObjectURL(new Blob([legacyTrainingDraft], { type: 'application/json;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '旧训练案例草稿-仅供核对.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  $('shoot-download').addEventListener('click', () => {
    if (globalThis.AndroidOffline?.exportText) {
      AndroidOffline.exportText('北京杨帆基金会-现场拍摄清单.txt', exportText());
      $('shoot-status').textContent = '请选择清单保存位置，完成后会显示结果。';
      return;
    }
    const blob = new Blob(['\uFEFF', exportText()], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = '北京杨帆基金会-现场拍摄清单.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('shoot-status').textContent = '已准备下载现场清单；请在浏览器下载中查看。草稿保存状态未改变。';
  });
  $('shoot-print').addEventListener('click', () => {
    document.body.classList.add('printing-guide');
    if (globalThis.AndroidOffline?.printGuide) AndroidOffline.printGuide();
    else window.print();
  });
  window.addEventListener('weiguang:export', event => { $('shoot-status').textContent = event.detail; });
  window.addEventListener('weiguang:save', () => { if (dirty) save(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing-guide'));
  $('shoot-clear').addEventListener('click', () => {
    if (!window.confirm('清除本机拍摄草稿？旧文稿草稿和已下载文件不受影响。当前输入也将清空。')) return;
    try {
      // A blank current draft prevents automatic re-import of an older draft; the old archive stays intact.
      localStorage.setItem(key, 'null');
    } catch { $('shoot-status').textContent = '清除失败，草稿仍保留；请检查浏览器存储设置。'; return; }
    $('shooting-form').reset();
    documentSource=null;renderDocumentSource();
    invalidate();
    hasStored = false;
    dirty = false;
    setStep(1);
    $('shoot-status').textContent = '已清除本机拍摄草稿。';
  });
  window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  updateContext();
  restore();
  connectService();
})();
