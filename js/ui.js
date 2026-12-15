// UI helpers: first-boot volume notice, eye echo, reveal sounds, undo toast.
const UI = {
  init() {
    setTimeout(() => this.firstBootNotice(), 0);
    this.watchRemovals();
  },

  // Persisted in gc_settings so the notice shows once per device.
  _settings() { return State._read(STORE.SETTINGS) || {}; },

  firstBootNotice() {
    if (this._settings().volumeAck) return;
    const ack = () => State._write(STORE.SETTINGS, { ...this._settings(), volumeAck: true });
    Modal.open('volume-modal', `
      <div class="modal-header"><h2 class="modal-title" id="volume-modal-title">Volume Check</h2></div>
      <div class="modal-body"><p>Set volume near 50% before sound effects play.</p></div>
      <div class="modal-footer"><button class="btn btn-primary modal-close" id="volume-ack">Got It</button></div>
    `, { onClose: ack }); // onClose also covers Escape and backdrop tap
  },

  // Echo: two expanding rings from the eye + a fade-in on the value (CSS, see mobile.css).
  echoEye() {
    const row = document.getElementById('final-grade-row');
    if (!row) return;
    row.classList.remove('echo');
    void row.offsetWidth;
    row.classList.add('echo');
    clearTimeout(this._echoTimer);
    this._echoTimer = setTimeout(() => row.classList.remove('echo'), 900);
  },

  // Eye button: same fahh every time, open or close.
  playFahh() {
    this._play(SFX.eye);
  },

  // Item score cue: below 50 -> womp, exactly 50 -> ting, above -> vine boom.
  playScoreCue(score) {
    this._play(score < 50 ? SFX.below50 : score === 50 ? SFX.exactly50 : SFX.above50);
  },

  // Random path from the band's list. Empty list = no sound, no error.
  _play(list) {
    if (!list || !list.length) return;
    const src = list[Math.floor(Math.random() * list.length)];
    try { new Audio(src).play().catch(() => {}); } catch {}
  },

  // Resolves once every listed asset answered, or a slow asset / slow network gives up.
  preload() {
    const paths = [].concat(
      ART.above50, ART.below50, ART.exactly50,
      SFX.above50, SFX.below50, SFX.exactly50, SFX.eye
    );
    if (!paths.length) return Promise.resolve();
    const one = (src) => new Promise((done) => {
      const timer = setTimeout(done, 3000); // one dead file must not hold the whole app
      const finish = () => { clearTimeout(timer); done(); };
      if (/\.(jpe?g|png|gif|webp)$/i.test(src)) {
        const img = new Image();
        img.onload = img.onerror = finish;
        img.src = src;
      } else {
        const a = new Audio();
        a.onloadeddata = a.onerror = finish;
        a.preload = 'auto';
        a.src = src;
      }
    });
    const cap = new Promise(r => setTimeout(r, 12000)); // hard stop, show the app anyway
    return Promise.race([Promise.allSettled(paths.map(one)), cap]);
  },

  // Snapshot the course before a row/group removal; offer Undo afterwards.
  watchRemovals() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.comp-remove, .remove-other-btn, .remove-btn')) return;
      const before = JSON.stringify(State.course);
      const index = State.activeIndex;
      let shown = false;
      const check = () => {
        if (shown || JSON.stringify(State.course) === before) return;
        shown = true;
        this.undoToast(() => {
          State.courses[index] = JSON.parse(before);
          State.activeIndex = index;
          State.save();
          Render.all();
        });
      };
      check();
      setTimeout(check, 250); // item rows mutate only after the 200ms exit animation
    }, true);
  },

  undoToast(onUndo) {
    const box = document.getElementById('toast-container');
    if (!box) return;
    const t = document.createElement('div');
    t.className = 'toast toast-undo';
    t.innerHTML = '<span>Removed.</span><button type="button" class="toast-undo-btn">Undo</button>';
    box.appendChild(t);
    requestAnimationFrame(() => t.classList.add('visible'));
    const done = () => { t.classList.remove('visible'); setTimeout(() => t.remove(), 200); };
    t.querySelector('button').addEventListener('click', () => { onUndo(); done(); });
    setTimeout(done, 6000);
  }
};
window.UI = UI;

