let calcTimer;

function debouncedRecalc() {
  clearTimeout(calcTimer);
  clearTimeout(window.contentRenderTimer);
  gradesRevealed = false; // any grade change re-hides the reveal
  calcTimer = setTimeout(() => Render.updateScores(), 80);
}

function showToast(msg, type) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const t = document.createElement('div');
  t.className = 'toast' + (type ? ' toast-' + type : '');
  t.textContent = msg;
  container.appendChild(t);
  requestAnimationFrame(() => t.classList.add('visible'));
  setTimeout(() => {
    t.classList.remove('visible');
    setTimeout(() => t.remove(), 200);
  }, 2000);
}

function showSaved() {
  const el = document.getElementById('save-indicator');
  if (el) { el.textContent = 'Saved'; el.className = 'save-indicator saved'; }
  clearTimeout(window._saveTimer);
  window._saveTimer = setTimeout(() => { if (el) el.className = 'save-indicator'; }, 3000);
}
function saveAndToast() {
  State.save();
  showToast('Saved', 'green');
  showSaved();
}

// ===== Eye reveal — pop overlay =====
// Needed finals score to hit a target: (target - midterm weighted) / finals weight.
function neededFinals(target, c) {
  const tw = c.termWeights || { midterm: 50, finals: 50 };
  const fw = tw.finals / 100;
  if (!(target >= 0) || fw <= 0) return null;
  const { midterm } = Calc.courseAverages(c);
  return (target - midterm * (tw.midterm / 100)) / fw;
}

function targetText(c) {
  const t = c.targetGrade;
  if (t === null || t === undefined || t === '') return '';
  const n = neededFinals(t, c);
  if (n === null) return '—';
  if (n > 100) return 'Unreachable';
  if (n < 0) return 'Reached';
  return 'Need ' + fmtPct(n) + '% on finals';
}

function revealGrades() {
  UI.echoEye();
  UI.playFahh();
  const btn = document.getElementById('eye-btn');
  const val = document.getElementById('final-grade-val');
  if (!btn || !val) return;

  if (gradesRevealed) {
    gradesRevealed = false;
    btn.innerHTML = ICONS.eyeOff;
    val.textContent = '•••';
    clearTimeout(window.contentRenderTimer);
    Render.updateScores();
    return;
  }

  const c = State.course;
  if (!c) return;
  const { midterm, finals } = Calc.courseAverages(c);
  const fg = Calc.roundWhole(Calc.finalGrade(midterm, finals, c.termWeights));

  val.textContent = fg + '%';
  gradesRevealed = true;
  btn.innerHTML = ICONS.eye;

  const overlay = document.createElement('div');
  overlay.className = 'grade-overlay';
  overlay.innerHTML = '<span class="grade-overlay-pct">' + fg + '</span>';
  document.body.appendChild(overlay);
  const pct = overlay.querySelector('.grade-overlay-pct');
  overlay.animate([
    { opacity: 0 },
    { opacity: 1, offset: 0.08 },
    { opacity: 0.9, offset: 0.3 },
    { opacity: 0 }
  ], { duration: 1600, easing: 'ease', fill: 'forwards' });
  pct.animate([
    { transform: 'scale(0.15)', opacity: 1 },
    { transform: 'scale(4.5)', opacity: 0.7, offset: 0.5 },
    { transform: 'scale(8)', opacity: 0 }
  ], { duration: 1500, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => overlay.remove(), 1700);
}

// ===== Rename Modal =====
function openRenameModal(index, currentName) {
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Rename Course</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="field">
        <label for="rename-input">Course Name</label>
        <input type="text" id="rename-input" value="${esc(currentName)}">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline modal-close">Cancel</button>
      <button class="btn btn-primary" id="rename-confirm">Rename</button>
    </div>
  `;
  Modal.open('rename-modal', html);
  const inp = document.getElementById('rename-input');
  if (inp) { inp.focus(); inp.select(); }
  document.getElementById('rename-confirm')?.addEventListener('click', () => {
    const name = document.getElementById('rename-input')?.value.trim();
    if (name) { State.renameCourse(index, name); saveAndToast(); Render.all(); }
    Modal.closeTop();
  });
}

function openRemoveModal(index) {
  const name = State.courses[index].name;
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Remove Course</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <p>Remove <strong>${esc(name)}</strong>? This cannot be undone.</p>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline modal-close">Cancel</button>
      <button class="btn btn-red" id="remove-confirm">Remove</button>
    </div>
  `;
  Modal.open('remove-modal', html);
  document.getElementById('remove-confirm')?.addEventListener('click', () => {
    State.removeCourse(index);
    saveAndToast();
    Render.all();
    Modal.closeTop();
  });
}

// ===== Click Handler =====
function handleClick(e) {
  const t = e.target;

  // Tab rename/remove (before tab switch so buttons inside .tab don't trigger switch)
  const renameBtn = t.closest('.tab-rename');
  if (renameBtn) { openRenameModal(parseInt(renameBtn.dataset.index), State.courses[parseInt(renameBtn.dataset.index)].name); return; }
  const removeBtn = t.closest('.tab-remove');
  if (removeBtn) { openRemoveModal(parseInt(removeBtn.dataset.index)); return; }

  // Tab switch
  const tab = t.closest('.tab:not(.tab-add)');
  if (tab && tab.dataset.index !== undefined) {
    State.activeIndex = parseInt(tab.dataset.index);
    State.save();
    Render.all();
    return;
  }
  if (t.closest('#tab-add')) { State.addCourse(); saveAndToast(); Render.all(); return; }

  // Header
  if (t.closest('#presets-btn')) { openPresetModal(); return; }
  if (t.closest('#formula-btn')) { openFormulaModal(); return; }
  if (t.closest('#whatif-btn')) { openWhatIfModal(); return; }
  if (t.closest('#pdf-btn')) { openPDFModal(); return; }
  if (t.closest('#export-btn')) { Export.json(); return; }
  if (t.closest('[for="import-file"]')) { document.getElementById('import-file')?.click(); return; }

  // System choice cards
  const sysOpt = t.closest('.system-option');
  if (sysOpt) {
    const sys = sysOpt.dataset.system;
    if (sys) {
      State.updateCourse(c => { c.system = sys; });
      saveAndToast();
      Render.courseContent();
    }
    return;
  }

  // Eye reveal
  if (t.closest('#eye-btn')) { revealGrades(); return; }

  // Calc section toggle
  if (t.closest('#calc-toggle, .calc-header')) {
    const sect = document.getElementById('calc-section');
    if (sect) {
      const expanded = sect.getAttribute('aria-expanded') !== 'false';
      sect.setAttribute('aria-expanded', String(!expanded));
      const c = State.course;
      if (c) { c._calcExpanded = !expanded; State.save(); }
    }
    return;
  }

  // Delete component
  const compRm = t.closest('.comp-remove');
  if (compRm) {
    const term = compRm.dataset.term;
    const ci = parseInt(compRm.dataset.ci);
    const c = State.course;
    if (!c) return;
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj || !termObj.components[ci]) return;
    const comp = termObj.components[ci];
    if (comp.type === 'major') { showToast('Cannot remove major exam', '', 2000); return; }
    if (comp.type === 'quiz') {
      if (comp.items.length <= 1) { showToast('Course requires at least 1 quiz', '', 2000); return; }
      comp.items.pop();
      saveAndToast();
      Render.courseContent();
      debouncedRecalc();
      return;
    }
    termObj.components.splice(ci, 1);
    saveAndToast();
    Render.courseContent();
    debouncedRecalc();
    return;
  }

  // Add item in component
  const addItem = t.closest('.add-item-btn');
  if (addItem) {
    const term = addItem.dataset.term;
    const ci = parseInt(addItem.dataset.ci);
    const c = State.course;
    if (!c) { return; }
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj || !termObj.components[ci]) { return; }
    const comp = termObj.components[ci];
    const nextNum = comp.items.length + 1;
    const newItem = {
      label: comp.type === 'quiz' ? `Quiz ${nextNum}` : '',
      earned: '', max: '100', passing: '50'
    };
    comp.items.push(newItem);
    comp._expanded = true;
    saveAndToast();
    Render.courseContent();
    debouncedRecalc();
    return;
  }

  // Add other component (grouped section)
  const addOther = t.closest('.add-other-btn');
  if (addOther) {
    const term = addOther.dataset.term;
    const c = State.course;
    if (!c) return;
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj) return;
    const nth = termObj.components.filter(g => g.type === 'other').length + 1;
    const comp = { type: 'other', label: `Other ${nth}`, items: [{ label: `Other ${nth}`, earned: '', max: '100', weight: 10 }] };
    termObj.components.push(comp);
    distributeOtherWeights(termObj);
    saveAndToast();
    Render.courseContent();
    debouncedRecalc();
    return;
  }

  // Remove last other component
  const rmOther = t.closest('.remove-other-btn');
  if (rmOther) {
    const term = rmOther.dataset.term;
    const c = State.course;
    if (!c) return;
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj) return;
    const otherIndices = termObj.components.map((comp, i) => comp.type === 'other' ? i : -1).filter(i => i >= 0);
    if (otherIndices.length === 0) return;
    termObj.components.splice(otherIndices[otherIndices.length - 1], 1);
    distributeOtherWeights(termObj);
    saveAndToast();
    Render.courseContent();
    debouncedRecalc();
    return;
  }

  // Collapse/expand
  const chevron = t.closest('.comp-chevron, .comp-header');
  if (chevron) {
    const section = chevron.closest('.comp-group');
    if (section) {
      const expanded = section.getAttribute('aria-expanded') !== 'true';
      section.setAttribute('aria-expanded', String(expanded));
      const c = State.course;
      if (!c) return;
      const term = section.dataset.term;
      const ci = section.dataset.ci;
      if (ci !== undefined && term) {
        const termObj = term === 'midterm' ? c.midterm : c.finals;
        if (termObj?.components[ci]) {
          termObj.components[ci]._expanded = expanded;
          State.save();
        }
      }
      if (section.classList.contains('comp-group-other')) {
        const termObj = term === 'midterm' ? c.midterm : c.finals;
        if (termObj) { termObj._otherExpanded = expanded; State.save(); }
      }
    }
    return;
  }

  // Add component to term
  const addComp = t.closest('.term-add-comp');
  if (addComp) {
    const term = addComp.dataset.term;
    const type = addComp.dataset.type;
    const c = State.course;
    if (!c) { return; }
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj) { return; }
    const labels = { quiz: 'Quizzes', major: 'Exam', other: 'Other Components' };
    if (type === 'other') {
      const nth = termObj.components.filter(g => g.type === 'other').length + 1;
      comp = { type, label: `Other ${nth}`, items: [{ label: `Other ${nth}`, earned: '', max: '100', weight: 10 }] };
      termObj.components.push(comp);
      distributeOtherWeights(termObj);
    } else {
      let comp = termObj.components.find(g => g.type === type);
      if (!comp) {
        comp = { type, label: labels[type] || type, items: [] };
        termObj.components.push(comp);
      }
      const nextNum = comp.items.length + 1;
      const newItem = {
        label: type === 'quiz' ? `Quiz ${nextNum}` : '',
        earned: '', max: '100'
      };
      if (type !== 'major') newItem.passing = '50';
      comp.items.push(newItem);
    }
    comp._expanded = true;
    saveAndToast();
    Render.courseContent();
    debouncedRecalc();
    return;
  }

  // Remove item
  const rmBtn = t.closest('.remove-btn');
  if (rmBtn) {
    const term = rmBtn.dataset.term;
    const ci = parseInt(rmBtn.dataset.ci);
    const ii = parseInt(rmBtn.dataset.ii);
    const c = State.course;
    if (!c) { return; }
    const termObj = term === 'midterm' ? c.midterm : c.finals;
    if (!termObj || !termObj.components[ci]) { return; }
    if (termObj.components[ci].items.length <= 1) {
      termObj.components.splice(ci, 1);
      saveAndToast();
      Render.courseContent();
      debouncedRecalc();
      return;
    }
    const row = rmBtn.closest('.comp-row');
    if (row) row.classList.add('row-exit');
    setTimeout(() => {
      termObj.components[ci].items.splice(ii, 1);
      saveAndToast();
      Render.courseContent();
      debouncedRecalc();
    }, 200);
    return;
  }

  // Modal close
  if (t.closest('.modal-close') || t.classList.contains('modal-backdrop')) {
    Modal.close(t.closest('.modal-backdrop'));
    return;
  }
}

// ===== Input Handler =====
function handleInput(e) {
  const input = e.target.closest('input, select');
  if (!input) { return; }


  // System selector
  if (input.id === 'system-select') {
    State.updateCourse(c => { c.system = input.value; });
    saveAndToast();
    gradesRevealed = false;
    Render.courseContent();
    return;
  }

  // Passing target
  if (input.id === 'passing-target') {
    const v = parseFloat(input.value);
    if (!isNaN(v) && v >= 0 && v <= 100) {
      State.updateCourse(c => { c.passingTarget = v; });
      debouncedRecalc();
    }
    return;
  }

  // Target grade: live "need X% on finals" readout under the final grade.
  if (input.id === 'target-grade') {
    const v = input.value === '' ? null : parseFloat(input.value);
    State.updateCourse(c => { c.targetGrade = v !== null && !isNaN(v) ? v : null; });
    const res = document.getElementById('target-result');
    if (res) res.textContent = targetText(State.course);
    return;
  }

  // Shared component weight (quiz, major)
  if (input.classList.contains('comp-weight-input')) {
    const type = input.dataset.weight;
    const v = parseFloat(input.value);
    if (type && !isNaN(v) && v >= 0 && v <= 100) {
      State.updateCourse(c => {
        if (!c.compWeights) c.compWeights = {};
        c.compWeights[type] = v;
      });
      const c = State.course;
      if (c?.midterm) distributeOtherWeights(c.midterm);
      if (c?.finals) distributeOtherWeights(c.finals);
      clearTimeout(window._weightTimer);
      window._weightTimer = setTimeout(() => {
        Render.courseContent();
        debouncedRecalc();
      }, 200);
    }
    return;
  }

  // Term weight (midterm, finals)
  if (input.classList.contains('term-weight-input')) {
    const termKey = input.dataset.termweight;
    const v = parseFloat(input.value);
    if (termKey && !isNaN(v) && v >= 0 && v <= 100) {
      State.updateCourse(c => {
        if (!c.termWeights) c.termWeights = { midterm: 50, finals: 50 };
        c.termWeights[termKey] = v;
      });
      clearTimeout(window._weightTimer);
      window._weightTimer = setTimeout(() => {
        Render.courseContent();
        debouncedRecalc();
      }, 200);
    }
    return;
  }

  // Item weight (for other type items)
  if (input.classList.contains('item-weight-input')) {
    const v = parseFloat(input.value);
    const val = input.dataset.val;
    if (val === 'weight' && !isNaN(v) && v >= 0) {
      const term = input.dataset.term;
      const ci = parseInt(input.dataset.ci);
      const ii = parseInt(input.dataset.ii);
      const c = State.course;
      const termObj = term === 'midterm' ? c?.midterm : c?.finals;
      if (termObj && termObj.components[ci] && termObj.components[ci].items[ii]) {
        termObj.components[ci].items[ii].weight = v;
        State.save();
        debouncedRecalc();
      }
    }
    return;
  }

  const term = input.dataset.term;
  const ci = input.dataset.ci;
  const ii = input.dataset.ii;
  const val = input.dataset.val;
  const uid = input.dataset.uid;
  if (term && ci !== undefined && ii !== undefined && val) {
    const c = State.course;
    const termObj = term === 'midterm' ? c?.midterm : c?.finals;
    if (!termObj || !termObj.components[ci] || !termObj.components[ci].items[ii]) return;
    const item = termObj.components[ci].items[ii];
    item[val] = input.value;
    if (val === 'earned' && termObj.components[ci].type !== 'other') {
      UI.startBg(); // background music begins with the first score keystroke
      cueScore(input, item.earned, false, parseFloat(item.max) || 100);
    }

    clearTimeout(input._valTimer);
    // Live validation after a typing pause; the score cue lives in handleChange (on commit).
    input._valTimer = setTimeout(() => {
      Validator.reset();
      Validator.score(item.earned, item.max, item.passing, uid);
      if (val === 'earned' || val === 'max' || val === 'passing') Validator.clearField(uid, val);
      Validator.show();
    }, 400);

    State.save();
    debouncedRecalc();
  }
}

// Band popup: random asset, random spot, random tilt, same shake-in for every band.
// Fresh <img> each call so a gif starts from frame 0 every time.
function showBandPopup(band, width, hold) {
  const list = ART[band];
  if (!list || !list.length) { log('popup skip: ART.' + band + ' is empty'); return; }
  try {
    const src = list[Math.floor(Math.random() * list.length)];
    log('popup ' + band + ' -> ' + src);

    const el = document.createElement('div');
    el.className = 'eyebrow-popup';
    el.style.left = 5 + Math.random() * 65 + 'vw';
    el.style.top = 5 + Math.random() * 40 + 'vh';
    el.style.width = width + 'px';
    el.style.transform = 'rotate(' + (Math.random() - 0.5) * 90 + 'deg)';
    el.innerHTML = '<img src="' + src + '" alt="">';
    document.body.appendChild(el);

    el.querySelector('img').animate([
      { opacity: 0, transform: 'scale(0.55)' },
      { opacity: 1, transform: 'scale(1)' }
    ], { duration: 280, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });

    setTimeout(() => {
      el.animate([
        { opacity: 1 },
        { opacity: 0 }
      ], { duration: 400, easing: 'ease', fill: 'forwards' });
      setTimeout(() => el.remove(), 450);
    }, hold);
  } catch (e) { }
}

// Score popup by band; width scales with how far past 50 the score sits.
function cuePopup(s) {
  if (s > 50) showBandPopup('above50', 80 + (s - 50) * 7, 1200);
  else if (s === 50) showBandPopup('exactly50', 260, 2500); // gif needs longer to play
  else showBandPopup('below50', 260, 2500);
}

function handleChange(e) {
  if (e.target.id === 'import-file') {
    if (e.target.files[0]) Export.importJson(e.target.files[0]);
    e.target.value = '';
    return;
  }

  // Score cue: one sound per finished entry, as early as the number is unambiguous.
  const input = e.target.closest('input');
  const { term, ci, ii, val } = input?.dataset || {};
  if (val !== 'earned' || !term || ci === undefined || ii === undefined) return;
  const comp = (term === 'midterm' ? State.course?.midterm : State.course?.finals)?.components?.[ci];
  if (!comp || comp.type === 'other') return;
  const item = comp.items[ii];
  cueScore(input, item?.earned, true, parseFloat(item?.max) || 100);
}

// One cue per finished entry, as early as the number is unambiguous. "8" can still become
// "80" and "10" can still become "100", so a value only cues once every number its digits
// could still turn into sits in the same band (<50 / =50 / >50); anything still able to
// cross 50 waits for blur, where we always cue.
let lastCue = { input: null, value: '', band: '' };

function cueBand(x) { return x < 50 ? 'lo' : x === 50 ? 'eq' : 'hi'; }

// Highest value the typed digits can still reach: a fraction ("45" -> 45.999) or extra
// digits ("8" -> 89), clamped to the item's max (default 100).
function cueCeiling(n, typed, cap) {
  const dot = typed.indexOf('.');
  const d = dot < 0 ? 0 : typed.length - dot - 1;
  let max = Math.min(n + Math.pow(10, -d) - 1e-9, cap);
  if (dot < 0) for (let pow = 10; n > 0 && n * pow <= cap; pow *= 10) max = Math.max(max, Math.min((n + 1) * pow - 1, cap));
  return max;
}

function cueScore(input, raw, isCommit, cap) {
  const v = (raw || '').trim();
  if (v === '') { lastCue = { input: null, value: '', band: '' }; return; }
  if (lastCue.input === input && !v.startsWith(lastCue.value)) lastCue = { input: null, value: '', band: '' };
  const s = parseFloat(v);
  if (isNaN(s)) return;
  cap = cap > 0 ? cap : 100;
  const ceiling = cueCeiling(s, v, cap);
  // "50" is already a complete entry: another digit would exceed 100, and a fraction
  // needs a deliberate ".", so cue it now instead of waiting for blur.
  const done50 = v === '50' && s === 50;
  if (!isCommit && !done50 && cueBand(s) !== cueBand(ceiling)) {
    log('cue skip "' + v + '" band=' + cueBand(s) + ' ceiling=' + ceiling + ' (' + cueBand(ceiling) + ')');
    return;
  }
  if (lastCue.input === input && v.startsWith(lastCue.value) && (v === lastCue.value || cueBand(s) === lastCue.band)) {
    log('cue dup "' + v + '"');
    return;
  }
  log('cue fire "' + v + '" band=' + cueBand(s) + (isCommit ? ' [blur]' : ' [type]'));
  lastCue = { input, value: v, band: cueBand(s) };
  UI.playScoreCue(s);
  cuePopup(s);
}

function handleKeydown(e) {
  if (e.key === 'Escape') { Modal.closeTop(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const input = e.target.closest('input');
    if (input) {
      const row = input.closest('.comp-row');
      if (row) {
        const inputs = row.querySelectorAll('input:not([readonly])');
        const idx = Array.from(inputs).indexOf(input);
        if (idx < inputs.length - 1) { inputs[idx + 1].focus(); return; }
        const section = row.closest('.comp-group');
        if (section) {
          const addBtn = section.querySelector('.add-item-btn, .add-other-btn');
          if (addBtn) { addBtn.click(); return; }
        }
      }
    }
  }
  if (e.key === 'Enter' && document.getElementById('rename-input')) {
    document.getElementById('rename-confirm')?.click(); return;
  }
}

// ===== Modals =====
function openPresetModal() {
  const presets = State.presets;
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Syllabus Presets</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <p style="font-size:13px;margin-bottom:14px;color:var(--text-secondary);">Save or load a grading setup.</p>
      <div style="display:flex;gap:8px;margin-bottom:16px;">
        <input type="text" id="preset-name" placeholder="e.g. Engineering Syllabus" style="flex:1;background:var(--paper);border:1px solid var(--border);padding:8px 12px;border-radius:var(--radius-sm);font-size:13px;">
        <button class="btn btn-primary" id="preset-save">${ICONS.save} Save</button>
      </div>
      <ul class="preset-list">
        ${presets.length === 0 ? '<li style="color:var(--text-tertiary);padding:12px;text-align:center;">No saved presets yet.</li>' : ''}
        ${presets.map(p => `
          <li class="preset-item">
            <span class="preset-item-name">${esc(p.name)}</span>
            <span class="preset-item-actions">
              <button class="btn btn-sm btn-ghost preset-load" data-id="${p.id}">Load</button>
              <button class="btn btn-sm btn-ghost preset-rename" data-id="${p.id}">${ICONS.edit}</button>
              <button class="btn btn-sm btn-ghost preset-delete" data-id="${p.id}" style="color:var(--red);">${ICONS.trash}</button>
            </span>
          </li>
        `).join('')}
      </ul>
    </div>
  `;
  Modal.open('preset-modal', html);
  document.getElementById('preset-save')?.addEventListener('click', () => {
    const name = document.getElementById('preset-name')?.value.trim();
    if (name && State.course) { State.addPreset(name); showToast('Saved', 'green'); openPresetModal(); }
  });
  document.querySelectorAll('.preset-load').forEach(b => {
    b.addEventListener('click', () => { State.applyPreset(b.dataset.id); showToast('Loaded', 'green'); Modal.closeTop(); Render.all(); });
  });
  document.querySelectorAll('.preset-rename').forEach(b => {
    b.addEventListener('click', () => {
      const name = prompt('Rename preset:');
      if (name && name.trim()) { State.renamePreset(b.dataset.id, name.trim()); showToast('Renamed', 'green'); openPresetModal(); }
    });
  });
  document.querySelectorAll('.preset-delete').forEach(b => {
    b.addEventListener('click', () => {
      if (confirm('Delete this preset?')) { State.removePreset(b.dataset.id); openPresetModal(); }
    });
  });
}

function openFormulaModal() {
  const c = State.course;
  if (!c) return;
  let stepsHtml = '';
  const cw = c.compWeights || {};
  const showFormula = c.system !== 'zero';
  const pt = (c.passingTarget || 50) / 100;
  const r1 = (pt * 100).toFixed(0);
  const r2 = ((1 - pt) * 100).toFixed(0);
  const allComps = [...(c.midterm?.components || []), ...(c.finals?.components || [])];

  const formulaLatex = showFormula
    ? `\\text{Grade} = \\left[\\frac{\\text{Score}}{\\text{Max}}\\right] \\times ${r1} + ${r2}`
    : `\\text{Grade} = \\frac{\\text{Score}}{\\text{Max}} \\times 100`;

  allComps.forEach(comp => {
    if (!comp.items) return;
    comp.items.forEach((item, idx) => {
      if (item.earned === '' || item.max === '') return;
      const e = parseFloat(item.earned) || 0;
      const m = parseFloat(item.max) || 1;
      const ratio = e / m;
      const pct = (ratio * 100).toFixed(2);
      let label, result;
      if (comp.type === 'other') {
        const iw = parseFloat(item.weight) || 0;
        result = (ratio * iw).toFixed(2);
        label = `${esc(comp.label)} — ${item.label || `Item ${idx + 1}`}: ${e} / ${m} (weight: ${iw}%)`;
        stepsHtml += `
          <div class="step-row">
            <div class="step-label">${label}</div>
            <div class="katex-render">${pct}\\% \\times ${iw} = ${result}\\;\\text{pts}</div>
          </div>
        `;
      } else {
        const w = cw[comp.type] || 0;
        const wDec = (w / 100).toFixed(2);
        if (showFormula) {
          const inner = ratio * pt + (1 - pt);
          const iPct = (inner * 100).toFixed(2);
          result = (inner * w).toFixed(2);
          label = `${esc(comp.label)} — ${item.label || `Item ${idx + 1}`}: ${e} / ${m}`;
          stepsHtml += `
            <div class="step-row">
              <div class="step-label">${label}</div>
              <div class="katex-render">${pct}\\% \\rightarrow \\left[${pct}\\%\\right] \\times ${r1} + ${r2} = ${iPct}\\%</div>
              <div class="katex-render">${iPct}\\% \\times ${wDec} = ${result}\\;\\text{pts}</div>
            </div>
          `;
        } else {
          result = (ratio * w).toFixed(2);
          label = `${esc(comp.label)} — ${item.label || `Item ${idx + 1}`}: ${e} / ${m}`;
          stepsHtml += `
            <div class="step-row">
              <div class="step-label">${label}</div>
              <div class="katex-render">${pct}\\% \\times ${wDec} = ${result}\\;\\text{pts}</div>
            </div>
          `;
        }
      }
    });
  });
  if (!stepsHtml) stepsHtml = '<p style="color:var(--text-tertiary);text-align:center;padding:20px 0;">Enter scores to see the formula.</p>';

  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Formula Breakdown</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <div class="step-row">
        <div class="step-label">Formula</div>
        <div class="katex-render" style="font-size:16px;">${formulaLatex}</div>
      </div>
      ${stepsHtml}
    </div>
  `;
  Modal.open('formula-modal', html);
  document.getElementById('formula-modal')?.classList.add('modal-wide');
  renderKatex();
}

function openWhatIfModal() {
  const c = State.course;
  if (!c) return;
  const { midterm, finals } = Calc.courseAverages(c);
  const tw = c.termWeights || { midterm: 50, finals: 50 };
  const mw = tw.midterm / 100;
  const fw = tw.finals / 100;

  let html = `
    <div class="modal-header">
      <h2 class="modal-title" id="whatif-modal-title">Target Grade</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">
        Current midterm: <strong style="color:var(--text)">${typeof fmtPct === 'function' ? fmtPct(midterm) : midterm.toFixed(2)}%</strong> &nbsp;|&nbsp;
        Current finals: <strong style="color:var(--text)">${typeof fmtPct === 'function' ? fmtPct(finals) : finals.toFixed(2)}%</strong>
      </p>
      <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px;">
        Weights: midterm <strong>${tw.midterm}%</strong> + finals <strong>${tw.finals}%</strong>
      </p>
      <div class="field" style="margin-bottom:16px;">
        <label for="whatif-target">Target Grade (%)</label>
        <input type="number" id="whatif-target" min="0" max="100" step="0.1" value="75" style="width:120px;">
      </div>
      <div id="whatif-result" style="padding:14px;background:var(--paper);border-radius:var(--radius-sm);border:1px solid var(--border-light);font-size:13px;min-height:40px;">Enter a target.</div>
    </div>
  `;
  Modal.open('whatif-modal', html);
  document.getElementById('whatif-target')?.addEventListener('input', function () {
    const target = parseFloat(this.value);
    const res = document.getElementById('whatif-result');
    if (isNaN(target) || target < 0 || target > 100) {
      res.innerHTML = '<span style="color:var(--text-tertiary);">Enter 0–100.</span>';
      return;
    }
    const needed = (target - midterm * mw) / fw;
    const fm = typeof fmtPct === 'function' ? fmtPct : v => v.toFixed(2);
    if (needed > 100) {
      res.innerHTML = `
        <span style="color:var(--red);font-weight:600;">Unreachable.</span><br>
        <span style="color:var(--text-secondary);">Needed Score: ${fm(needed)}% on finals. Over 100%.</span>
      `;
    } else if (needed < 0) {
      res.innerHTML = `
        <span style="color:var(--green);font-weight:600;">Already reached.</span><br>
        <span style="color:var(--text-secondary);">Midterm alone (${fm(midterm)}%) reaches ${target}%.</span>
      `;
    } else {
      const colorClass = needed >= 75 ? 'score-green' : needed >= 50 ? 'score-yellow' : 'score-red';
      const effective = midterm * mw + needed * fw;
      res.innerHTML = `
        <div style="margin-bottom:8px;">
          <span style="font-weight:600;">Needed Score: <span class="${colorClass}" style="font-size:18px;">${fm(needed)}%</span> on finals</span>
        </div>
        <div style="color:var(--text-secondary);font-size:12px;">
          ${fm(midterm)}% × ${tw.midterm}% + ${fm(needed)}% × ${tw.finals}% = ${fm(effective)}%
        </div>
      `;
    }
  });
}

function renderKatex() {
  if (typeof katex === 'undefined') { setTimeout(renderKatex, 300); return; }
  document.querySelectorAll('.katex-render').forEach(el => {
    const display = el.dataset.display !== 'false';
    let src = el.textContent.replace(/[\u00a0\u2000-\u200f\u202f\u2060\ufeff]/g, ' ').trim();
    try { katex.render(src, el, { displayMode: display, throwOnError: false }); }
    catch (err) { el.textContent = 'Render error'; }
  });
}

function openPDFModal() {
  const html = `
    <div class="modal-header">
      <h2 class="modal-title">Generate PDF Report</h2>
      <button class="modal-close" aria-label="Close">${ICONS.x}</button>
    </div>
    <div class="modal-body">
      <p style="margin-bottom:16px;color:var(--text-secondary);">Report for <strong style="color:var(--text)">${esc(State.course?.name || 'current course')}</strong></p>
    </div>
    <div class="modal-footer">
      <button class="btn btn-outline modal-close">Cancel</button>
      <button class="btn btn-green" id="pdf-generate">${ICONS.download} Generate PDF</button>
    </div>
  `;
  Modal.open('pdf-modal', html);
  document.getElementById('pdf-generate')?.addEventListener('click', () => {
    Export.pdf(); Modal.closeTop(); showToast('PDF generated', 'green');
  });
}

// ===== Auto-label empty quiz items =====
document.addEventListener('focusout', (e) => {
  const input = e.target.closest('input[data-val="label"]');
  if (!input || input.value.trim()) return;
  const term = input.dataset.term;
  const ci = parseInt(input.dataset.ci);
  const ii = parseInt(input.dataset.ii);
  const c = State.course;
  if (!c) return;
  const termObj = term === 'midterm' ? c.midterm : c.finals;
  const comp = termObj?.components[ci];
  if (!comp || comp.type !== 'quiz') return;
  const label = `Quiz ${ii + 1}`;
  input.value = label;
  comp.items[ii].label = label;
  State.save();
  showSaved();
});

// ===== Tab Context Menu =====
function handleContextMenu(e) {
  const tab = e.target.closest('.tab:not(.tab-add)');
  if (!tab) return;
  e.preventDefault();
  const idx = parseInt(tab.dataset.index);
  const existing = document.querySelector('.tab-context-menu');
  if (existing) existing.remove();
  const menu = document.createElement('div');
  menu.className = 'tab-context-menu';
  menu.style.left = Math.min(e.clientX, window.innerWidth - 140) + 'px';
  menu.style.top = e.clientY + 'px';
  menu.innerHTML = '<button data-action="rename">Rename</button><button data-action="remove">Remove</button>';
  menu.querySelector('[data-action="rename"]').onclick = () => { menu.remove(); openRenameModal(idx, State.courses[idx].name); };
  menu.querySelector('[data-action="remove"]').onclick = () => { menu.remove(); openRemoveModal(idx); };
  document.body.appendChild(menu);
  setTimeout(() => document.addEventListener('click', () => menu.remove(), { once: true }), 0);
}

// ===== Console Helpers =====
Object.defineProperty(window, 'autocomplete', {
  get() {
    console.log('[AUTO] Filling all scores with random values...');
    const c = State.course;
    if (!c) { console.log('[AUTO] No course'); return; }
    ['midterm', 'finals'].forEach(tk => {
      (c[tk]?.components || []).forEach(comp => {
        (comp.items || []).forEach(item => {
          const max = parseFloat(item.max) || 100;
          const min = Math.max(1, Math.round(max * 0.5));
          item.earned = Math.floor(Math.random() * (max - min + 1) + min);
        });
      });
    });
    State.save();
    Render.courseContent();
    debouncedRecalc();
    console.log('[AUTO] Done');
  },
  configurable: true
});

// ===== Init =====
document.addEventListener('DOMContentLoaded', () => {
  // Overlay is already painted; tell the user why it is taking long.
  const slowNote = setTimeout(() => document.getElementById('boot-note')?.classList.add('is-slow'), 2000);
  UI.preload().then(() => {
    clearTimeout(slowNote);
    const boot = document.getElementById('boot');
    log('assets ready, showing app');
    if (boot) {
      boot.classList.add('is-done');
      setTimeout(() => boot.remove(), 450);
    }
    UI.init();
    UI.warmBg();
    State.load();
    Render.all();
    document.addEventListener('click', handleClick);
    document.addEventListener('input', handleInput);
    document.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeydown);
    document.addEventListener('contextmenu', handleContextMenu);
  });
});

