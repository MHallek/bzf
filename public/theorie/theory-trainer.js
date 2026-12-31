/* Shared UI for the Angular view and the offline HTML entry point. */
/* BZF UI: quick feedback and toast */
/* BZF UI: navigation and catalog pages */
(() => {
  'use strict';
  const C = globalThis.BzfTheoryCore;
  const bank = globalThis.BzfTheoryCatalog;
  const byId = new Map(bank.map((q) => [q.id, q]));
  const topics = [...new Set(bank.map((q) => q.topic))];
  const base = document.currentScript.src;
  const asset = (path) => new URL(path, base).href;
  const key = 'bzf.theory.2024.v1';
  const grades = ['','Nochmal','Schwer','Gut','Leicht'];
  const modes = { new: 'Neue Frage', review: 'Fällige Wiederholung', retry: 'Kurzzeit-Wiederholung', focus: 'Gezielte Übung' };
  const letters = 'ABCD';
  const POOL_PAGE_SIZE = 20;
  const navIcon = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
  const homeIcon = navIcon('M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10');
  const backIcon = navIcon('M19 12H5m7 7-7-7 7-7');
  const pdfIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M5 2.5h9l5 5v14H5zM14 2.5v5h5"/><text x="12" y="16.5" text-anchor="middle" fill="currentColor" stroke="none" font-family="Arial,sans-serif" font-size="6.5" font-weight="700">PDF</text></svg>';
  const iconButton = (action, label, icon) => btn(action, icon, 'quiet theory-nav-icon', `aria-label="${label}" title="${label}"`);
  const contrasts = [
    { title: 'QNH ↔ QFE', ids: [25, 26, 27, 28], cue: 'Was zeigt der Höhenmesser am Flugplatz mit QNH? Was zeigt er am QFE-Bezugspunkt?', rule: 'QNH: Flugplatzhöhe über dem Meeresspiegel. QFE: am zugehörigen Bezugspunkt null.' },
    { title: 'QDM ↔ QDR', ids: [29, 30, 31, 32, 247, 253, 255, 256], cue: 'Welcher Begriff bedeutet „zur Station“, welcher „von der Station“?', rule: 'QDM: missweisender Kurs zur Station. QDR: missweisende Peilung von der Station.' },
    { title: 'VERSTANDEN ↔ WILCO', ids: [68, 74], cue: 'Bei welcher Sprechgruppe sagst du zusätzlich zu, entsprechend zu handeln?', rule: 'VERSTANDEN bestätigt den vollständigen Empfang. WILCO heißt: verstanden, ich werde entsprechend handeln.' },
    { title: 'Allgemeiner Anruf ↔ Mehrfachanruf', ids: [13, 84, 85, 86, 87], cue: 'Wer wird gerufen und wer bestätigt in welcher Reihenfolge?', rule: 'Allgemein: an alle Hörbereiten, keine Bestätigung. Mehrfach: bestimmte Rufzeichen; Antworten in der genannten Reihenfolge.' },
    { title: 'Pflichtmeldepunkt ↔ Bedarfsmeldepunkt', ids: [117, 118], cue: 'Was bedeuten das ausgefüllte und das nur umrandete Dreieck?', rule: 'Ausgefüllt: Pflichtmeldepunkt. Nur umrandet: Meldepunkt auf Anforderung.' },
    { title: 'SCATTERED ↔ BROKEN', ids: [122, 123, 124, 125, 126, 127], cue: 'Ordne 1–2, 3–4, 5–7 und 8 Achtel den vier Begriffen zu.', rule: '1–2 FEW · 3–4 SCATTERED · 5–7 BROKEN · 8 OVERCAST.' },
    { title: 'MAYDAY ↔ PAN PAN', ids: [137, 139, 140, 141, 142], cue: 'Wann ist sofortige Hilfe nötig? Welches Signal gehört dann zur Meldung?', rule: 'MAYDAY: schwere und/oder unmittelbare Gefahr, sofortige Hilfe erforderlich. PAN PAN: Dringlichkeitsmeldung.' },
    { title: '7700 ↔ 7600', ids: [143, 144, 148, 149], cue: 'Welcher Code steht für Notlage, welcher für Funkausfall?', rule: '7700: Notlage. 7600: Funkausfall.' },
    { title: 'Grün: Dauerlicht ↔ Blinklicht', ids: [189, 191, 195, 197], cue: 'Unterscheide zuerst: im Flug oder am Boden? Dann: Dauerlicht oder Blinklicht?', rule: 'Im Flug: grün dauerhaft = Landung frei; grün blinkend = zur Landung zurückkehren. Am Boden: grün dauerhaft = Start frei; grün blinkend = Rollerlaubnis.' },
  ];
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const dateText = (day) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${C.iso(day)}T00:00:00Z`));
  const formatTime = (ms) => {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
  };
  const btn = (action, label, css = '', attrs = '') => `<button type="button" class="${css}" data-action="${action}" ${attrs}>${label}</button>`;
  let inMemory = null;
  function load() {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { state: inMemory || C.empty(), error: '' };
      const s = JSON.parse(raw);
      if (s?.v !== 1 || !s.cards || !s.settings || !s.practice || !Array.isArray(s.practice.pending)
          || !Array.isArray(s.practice.focusSeen) || !Array.isArray(s.results)) throw new Error('Lernstand');
      s.settings = C.settingsOf(s.settings);
      s.notes ||= {};
      s.marked ||= {};
      if (s.draft && !byId.has(s.draft.id)) s.draft = null;
      if (s.draft?.stage === 'options' && Number.isInteger(s.draft.selected)
          && s.draft.order?.includes(s.draft.selected) && s.draft.selected !== s.draft.eliminated) s.draft.stage = 'feedback';
      if (s.exam && (!Array.isArray(s.exam.items) || !s.exam.items.length
          || s.exam.items.some((i) => !byId.has(i.id)) || !Number.isFinite(s.exam.deadline))) s.exam = null;
      return { state: s, error: '' };
    } catch {
      return { state: inMemory || C.empty(), error: 'Der lokale Lernstand konnte nicht geladen werden.' };
    }
  }
  function figure(q) {
    return q.image ? `<figure><img src="${escape(asset(q.image))}" alt="${escape(q.alt)}" width="92" height="86"></figure>` : '';
  }
  const pdfUrl = (page) => escape(asset('fragenkatalog-bundesnetzagentur-2024.pdf' + (page ? `#page=${page}` : '')));
  function source(page) {
    return `<a href="${pdfUrl(page)}" target="_blank" rel="noopener">${page ? `Original-PDF · Seite ${page}` : 'Amtlicher Fragenkatalog (PDF)'}</a>`;
  }
  function poolPdfButton() {
    return `<a class="theory-nav-icon theory-pdf-button" href="${pdfUrl()}" target="_blank" rel="noopener" aria-label="Amtlicher Fragenkatalog (PDF, öffnet in einem neuen Tab)" title="Amtlicher Fragenkatalog (PDF)">${pdfIcon}</a>`;
  }
  function stats(s) {
    const p = C.plan(s, bank, s.practice.day);
    return { p, known: bank.length - p.unseen.length,
      solid: bank.filter((q) => s.cards[q.id]?.grade >= 3 && s.cards[q.id].interval >= 3 && s.cards[q.id].due > s.practice.day && !C.isWeak(s, q.id)).length,
      weak: bank.filter((q) => C.isWeak(s, q.id)).length };
  }

  class TheoryTrainer extends HTMLElement {
    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      const skin = document.createElement('link');
      skin.rel = 'stylesheet';
      skin.href = asset('theory.css');
      this.root = document.createElement('div');
      this.root.className = 'trainer';
      this.toastNode = document.createElement('div');
      this.toastNode.className = 'theory-toast';
      this.toastNode.setAttribute('role', 'status');
      this.toastNode.setAttribute('aria-atomic', 'true');
      shadow.append(skin, this.root, this.toastNode);
      const { state, error } = load();
      this.state = state;
      this.message = error;
      this.storageIssue = false;
      this.view = 'home';
      this.opts = {};
      this.reviewId = null;
      this.poolLimit = POOL_PAGE_SIZE;
      this.examGrid = false;
      this.resultFilter = 'practice';
      this.root.addEventListener('click', (e) => this.handleClick(e));
      this.root.addEventListener('submit', (e) => this.handleSubmit(e));
      this.root.addEventListener('change', (e) => this.handleChange(e));
      this.root.addEventListener('input', (e) => this.handleInput(e));
    }
    connectedCallback() {
      this.tick();
      this.render(this.hasAttribute('autofocus-on-mount') ? 'heading' : '');
      this.timer = setInterval(() => this.tick(), 500);
      this.onVisibility = () => { if (!document.hidden) this.tick(); };
      this.onStorage = (e) => {
        if (e.key !== key || !e.newValue) return;
        this.state = load().state;
        this.view = 'home';
        this.message = '';
        this.render('heading');
        this.notify('Lernstand aus anderem Tab übernommen.');
      };
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('storage', this.onStorage);
    }
    disconnectedCallback() {
      clearInterval(this.timer);
      clearTimeout(this.toastTimer);
      this.toastNode.textContent = '';
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('storage', this.onStorage);
    }
    notify(text) {
      clearTimeout(this.toastTimer);
      this.toastNode.textContent = text;
      this.toastTimer = setTimeout(() => { this.toastNode.textContent = ''; }, 2000);
    }
    save() {
      inMemory = this.state;
      try { localStorage.setItem(key, JSON.stringify(this.state)); this.storageIssue = false; }
      catch { this.storageIssue = true; }
      const warning = this.root.querySelector('[data-storage]');
      if (warning) warning.hidden = !this.storageIssue;
    }
    tick() {
      const newDay = C.rollDay(this.state, C.dateInt());
      // Merely opening the app must not overwrite another tab's state with an empty deck.
      if (this.state.exam && this.state.exam.deadline <= Date.now()) {
        const wasExam = this.view === 'exam';
        this.finishExam(wasExam);
        return;
      }
      if (newDay && this.view !== 'exam') this.render(this.view === 'learn' ? 'heading' : '');
      const timer = this.root.querySelector('[data-timer]');
      if (timer && this.state.exam) {
        const ms = this.state.exam.deadline - Date.now();
        const text = formatTime(ms);
        if (timer.textContent !== text) timer.textContent = text;
        timer.classList.toggle('urgent', ms < 300000);
      }
    }
    changeView(view) { this.message = ''; this.view = view; this.render('heading'); }
    setDraft(pick) {
      if (pick) this.state.draft = C.newDraft(pick, this.opts, this.state.practice.day);
      else this.state.draft = null;
      this.save();
    }
    advance(early = false) {
      const day = C.dateInt();
      C.rollDay(this.state, day);
      this.setDraft(C.next(this.state, bank, day, { ...this.opts, early }));
      this.render('heading');
    }
    startLearn(options, resume = false) {
      C.rollDay(this.state, C.dateInt());
      const existing = this.state.draft;
      const matched = resume || (existing && existing.mode === options.mode && existing.topic === (options.topic || ''));
      this.opts = matched && existing ? { mode: existing.mode, topic: existing.topic, extra: options.extra || existing.extra } : options;
      this.message = '';
      this.view = 'learn';
      if (matched && existing) { existing.extra = Boolean(this.opts.extra); this.render('heading'); }
      else this.advance();
    }
    finishExam(show = true) {
      if (!this.state.exam) return;
      const result = C.gradeExam(this.state.exam, byId);
      this.state.results.unshift(result);
      this.state.results = this.state.results.slice(0, 30);
      this.state.exam = null;
      this.resultIndex = 0;
      this.resultFilter = 'practice';
      this.save();
      if (show) this.changeView('result');
      else { this.render(); this.notify('Zeit für den Probelauf abgelaufen.'); }
    }
    mark(q) {
      if (this.state.marked[q.id]) delete this.state.marked[q.id];
      else this.state.marked[q.id] = true;
      this.save();
    }
    handleClick(e) {
      const target = e.target.closest('button[data-action]');
      if (!target || target.disabled) return;
      const action = target.dataset.action;
      const v = Number(target.dataset.value);
      const s = this.state;
      const d = s.draft;
      const q = d && byId.get(d.id);
      const item = s.exam?.items[s.exam.index];
      if (this.view === 'exam' && s.exam?.deadline <= Date.now()) { this.finishExam(); return; }
      switch (action) {
        case 'home': this.changeView('home'); return;
        case 'daily': this.startLearn({ mode: 'daily' }, true); return;
        case 'extra': this.startLearn({ mode: 'daily', extra: true }); return;
        case 'focus': this.startLearn({ mode: 'focus', topic: target.dataset.topic || '' }); return;
        case 'progress': case 'settings': case 'contrast': case 'exam-ready': this.changeView(action); return;
        case 'pool':
          if (this.view === 'exam') return;
          this.reviewId = null;
          this.searchValue = '';
          this.poolLimit = POOL_PAGE_SIZE;
          this.changeView('pool'); return;
        case 'pool-back': {
          if (this.view !== 'pool' || !this.reviewId) return;
          const returnId = this.reviewId;
          this.reviewId = null;
          this.render(`pool-question-${returnId}`);
          return;
        }
        case 'pool-more':
          if (this.view === 'pool' && !this.reviewId) this.showMorePool();
          return;
        case 'early': this.advance(true); return;
        case 'hint': {
          if (this.view !== 'learn' || !d || !q || d.stage === 'feedback' || d.hint) return;
          const distractors = d.order.filter((i) => i !== q.correct && i !== d.selected);
          d.stage = 'options';
          d.hint = true;
          d.eliminated = distractors[Math.floor(Math.random() * distractors.length)];
          this.save(); this.render('options-label'); return;
        }
        case 'solution':
          if (this.view !== 'learn' || !d || d.stage === 'feedback') return;
          d.selected = null; d.stage = 'feedback'; this.save(); this.render('learn-next'); return;
        case 'learn-next':
        case 'set-grade': {
          if (this.view !== 'learn' || d?.stage !== 'feedback' || !q) return;
          if (action === 'set-grade') {
            if (d.hint || d.selected !== q.correct || ![1, 2, 3, 4].includes(v)) return;
            d.uiGrade = v;
            this.save();
            this.render('learn-next');
            return;
          }
          const day = C.dateInt();
          C.rollDay(s, day);
          if (!s.draft) { this.advance(); return; }
          C.record(s, q, d, this.learnGrade(q, d), day);
          this.advance(); return;
        }
        case 'mark': {
          const marked = byId.get(v);
          if (marked) {
            this.mark(marked);
            const active = Boolean(s.marked[v]);
            target.setAttribute('aria-pressed', String(active));
            target.textContent = active ? 'Auf Merkliste' : 'Auf Merkliste setzen';
          }
          return;
        }
        case 'start-exam':
          if (!s.exam) s.exam = C.makeExam(bank);
          this.examGrid = false;
          this.confirmFinish = false;
          this.save(); this.changeView('exam'); return;
        case 'exam-jump':
          if (s.exam?.items[v]) {
            s.exam.index = v; this.confirmFinish = false; this.save(); this.render('heading');
          }
          return;
        case 'exam-clear':
          if (item) { item.selected = null; item.guessed = false; this.save(); this.render('heading'); }
          return;
        case 'exam-end':
          if (!s.exam) return;
          if (s.exam.items.some((i) => i.selected === null)) { this.confirmFinish = true; this.render('confirm-heading'); }
          else this.finishExam();
          return;
        case 'exam-confirm': this.confirmFinish = false; this.finishExam(); return;
        case 'exam-continue': this.confirmFinish = false; this.render('heading'); return;
        case 'result':
          if (s.results[v]) { this.resultIndex = v; this.resultFilter = 'practice'; this.changeView('result'); }
          return;
        case 'result-mark': {
          const result = s.results[this.resultIndex || 0];
          if (!result) return;
          const items = result.items.filter((i) => !i.right || i.guessed);
          const count = items.filter((i) => !s.marked[i.id]).length;
          for (const i of items) s.marked[i.id] = true;
          this.save(); this.notify(`${plural(count, 'Frage ergänzt', 'Fragen ergänzt')}.`); return;
        }
        case 'show-question':
          if (byId.has(v)) {
            if (this.view !== 'pool') { this.searchValue = ''; this.poolLimit = POOL_PAGE_SIZE; }
            this.reviewId = v;
            this.changeView('pool');
          }
          return;
      }
    }
    handleSubmit(e) {
      e.preventDefault();
      if (e.target.id !== 'settings-form') return;
      const data = new FormData(e.target);
      C.setSettings(this.state, { examDate: data.get('examDate'), newLimit: Number(data.get('newLimit')), reviewLimit: Number(data.get('reviewLimit')) }, bank, C.dateInt());
      this.save();
      this.view = 'home';
      this.message = '';
      this.render('heading');
      if (!this.storageIssue) this.notify('Dein Lernplan wurde gespeichert.');
    }
    handleChange(e) {
      const t = e.target;
      const s = this.state;
      if (this.view === 'exam' && s.exam?.deadline <= Date.now()) { this.finishExam(); return; }
      if (t.name === 'answer') {
        const index = Number(t.value);
        if (this.view === 'learn' && s.draft && s.draft.stage !== 'feedback' && s.draft.order.includes(index) && index !== s.draft.eliminated) {
          s.draft.stage = 'feedback';
          s.draft.selected = index;
          this.save();
          this.render('learn-next');
        }
        if (this.view === 'exam' && s.exam?.items[s.exam.index]) {
          s.exam.items[s.exam.index].selected = index; this.refreshExamControls(); this.save();
        }
      } else if (t.id === 'guessed' && s.exam?.items[s.exam.index]) {
        s.exam.items[s.exam.index].guessed = t.checked; this.refreshExamControls(); this.save();
      } else if (t.id === 'result-filter') {
        this.resultFilter = t.value; this.render('result-filter');
      }
    }
    handleInput(e) {
      const t = e.target;
      if (t.id === 'mnemonic') {
        const id = this.view === 'pool' ? this.reviewId : this.state.draft?.id;
        if (byId.has(id)) {
          if (t.value.trim()) this.state.notes[id] = t.value.slice(0, 320);
          else delete this.state.notes[id];
          this.save();
        }
      } else if (t.id === 'pool-search') {
        this.searchValue = t.value;
        this.poolLimit = POOL_PAGE_SIZE;
        const questions = this.poolQuestions();
        this.root.querySelector('#pool-matches').innerHTML = this.poolMatches(questions);
        this.updatePoolStatus(questions.length);
      }
    }
    refreshExamControls() {
      const ex = this.state.exam;
      const current = ex.items[ex.index];
      this.root.querySelector('[data-answered]').textContent = `${ex.items.filter((i) => i.selected !== null).length} / ${ex.items.length} beantwortet`;
      this.root.querySelector('[data-action="exam-clear"]').disabled = current.selected === null;
      this.root.querySelector('#guessed').disabled = current.selected === null;
      const jump = this.root.querySelector(`[data-action="exam-jump"][data-value="${ex.index}"][aria-current]`);
      if (jump) {
        jump.classList.toggle('selected', current.selected !== null);
        jump.setAttribute('aria-label', `Frage ${ex.index + 1}, ${current.selected === null ? 'offen' : current.guessed ? 'geraten' : 'beantwortet'}`);
      }
    }
    top(title, subtitle = '', back = true, meta = '', icon = '') {
      const heading = `<h2 id="heading" tabindex="-1">${title}</h2>`;
      const overview = icon || (back ? iconButton('home', 'Zur Theorieübersicht', homeIcon) : '');
      if (meta) return `<div class="head question-head"><p class="meta">${meta}</p>${overview}${heading}</div>`;
      return `<div class="head"><div>${heading}${subtitle ? `<p class="muted lead">${subtitle}</p>` : ''}</div>${overview}</div>`;
    }
    home() {
      const s = this.state;
      const { p, known, solid, weak } = stats(s);
      const pending = s.practice.pending.length;
      let deadline = '';
      if (p.daysLeft !== null && p.daysLeft < 0) deadline = 'Prüfungstermin vorbei';
      else if (p.daysLeft === 0) deadline = 'Heute ist Prüfungstag';
      else if (p.daysLeft > 0) deadline = `Prüfung in ${plural(p.daysLeft, 'Tag', 'Tagen')}`;
      const gear = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 3h4l.7 2.5 1.5.9 2.5-.7 2 3.5-1.8 1.8v2l1.8 1.8-2 3.5-2.5-.7-1.5.9L14 21h-4l-.7-2.5-1.5-.9-2.5.7-2-3.5L5 13v-2L3.3 9.2l2-3.5 2.5.7 1.5-.9L10 3Z"/><circle cx="12" cy="12" r="3"/></svg>';
      const nextDate = bank.reduce((min, q) => {
        const c = s.cards[q.id]; return c && c.due > s.practice.day ? Math.min(c.due, min) : min;
      }, Infinity);
      return `<div class="head theory-home-head"><h2 id="heading" tabindex="-1">Theorie lernen</h2>
        <div class="theory-head-tools">${deadline ? `<span class="muted theory-deadline">${deadline}</span>` : ''}${btn('settings', gear, 'quiet theory-gear', 'aria-label="Einstellungen" title="Einstellungen"')}</div></div>
        <div class="stats" aria-label="Lernstand">
          <div><strong>${known}<small> / ${bank.length}</small></strong><span>Bearbeitet</span></div>
          <div><strong>${p.due.length}</strong><span>Heute fällig</span></div>
          <div><strong>${solid}</strong><span>Aktuell sicher</span></div>
          <div><strong>${weak}</strong><span>Zur Vertiefung</span></div>
        </div>
        <section class="panel plan"><div class="theory-plan-head"><h3>Dein Tagesplan</h3>${p.canNew ? `<span class="muted">Bis zu ${plural(p.canNew, 'neue Frage', 'neue Fragen')} heute</span>` : ''}</div>
          <p>${s.practice.newDone} neu gelernt · ${s.practice.reviewDone} wiederholt${pending ? ` · ${pending} im Kurzpuffer` : ''}</p>
          ${!p.canNew && !p.due.length && Number.isFinite(nextDate) ? `<p class="muted">Nächste Wiederholung: ${dateText(nextDate)}</p>` : ''}
          <div class="actions">${btn('daily', s.draft ? 'Lernfrage fortsetzen' : 'Tagestraining starten', 'primary')}${p.due.length || p.unseen.length ? btn('extra', 'Extrarunde', 'quiet') : ''}</div>
        </section>
        <div class="tiles">
          <section class="panel"><h3>Wackelkandidaten</h3><div class="actions theory-weak-actions">${btn('focus', 'Merkliste üben', 'quiet', weak || pending ? '' : 'disabled')}${btn('contrast', 'Verwechslungs<wbr>paare', 'quiet', 'aria-label="Verwechslungspaare"')}</div></section>
          <section class="panel"><h3>Prüfungssimulation</h3><p class="muted">${C.EXAM_SIZE} Fragen · 60 Minuten</p><div class="actions">${btn('exam-ready', s.exam ? 'Simulation fortsetzen' : 'Simulation öffnen', 'quiet')}${s.results.length ? btn('result', 'Letztes Ergebnis', 'quiet', 'data-value="0"') : ''}</div></section>
        </div>
        <div class="actions secondary">${btn('progress', 'Fortschritt nach Thema', 'quiet')}${btn('pool', 'Fragenkatalog durchsuchen', 'quiet')}</div>`;
    }
    learn() {
      const s = this.state, d = s.draft;
      if (!d) return this.emptyLearn();
      const q = byId.get(d.id);
      const retry = s.practice.pending.find((r) => r.id === d.id);
      const meta = `${modes[d.kind]} · Frage ${q.id} · ${escape(q.topic)}${retry && retry.after.length < retry.gap ? ' · vorgezogen' : ''}`;
      return `${this.top(escape(q.stem), '', true, meta)}${figure(q)}${d.stage === 'feedback'
        ? this.feedback(q, d)
        : `${this.options(q, d)}<div class="actions learn-actions">
          <div class="learn-tools">${!d.hint ? btn('hint', 'Tipp nutzen', 'quiet') : ''}${btn('solution', 'Lösung ohne Auswahl', 'quiet')}</div></div>`}`;
    }
    options(q, item, resolved = false) {
      const learn = this.view === 'learn';
      return `<fieldset class="answers${resolved ? ' resolved' : ''}" ${learn && !resolved ? 'id="options-label" tabindex="-1"' : ''} ${resolved ? 'disabled' : ''}><legend class="sr-only">${resolved ? 'Antwortmöglichkeiten mit Lösung' : 'Eine Antwort auswählen'}</legend>
        ${item.order.map((i, j) => {
          const eliminated = item.eliminated === i;
          const right = resolved && i === q.correct;
          const wrongChoice = resolved && i === item.selected && !right;
          const status = right || wrongChoice ? `<span class="sr-only">${right ? ' – richtige Antwort' : ' – deine Antwort ist falsch'}</span>`
            : eliminated && !resolved ? '<span class="option-status">gestrichen</span>' : '';
          return `<label class="answer${eliminated && !resolved ? ' eliminated' : ''}${right ? ' right-answer' : wrongChoice ? ' wrong-answer' : ''}">
            <input type="radio" name="answer" value="${i}" ${item.selected === i ? 'checked' : ''} ${eliminated ? 'disabled' : ''}>
            <span class="letter" aria-hidden="true">${letters[j]}</span><span class="answer-copy">${escape(q.answers[i])}${status}</span></label>`;
        }).join('')}</fieldset>`;
    }
    learnGrade(q, d) {
      if (d.hint || d.selected !== q.correct) return 1;
      return [1, 2, 3, 4].includes(d.uiGrade) ? d.uiGrade : 3;
    }
    feedback(q, d) {
      const locked = d.selected !== q.correct || d.hint;
      const grade = this.learnGrade(q, d);
      const status = d.selected === null ? 'Lösung angezeigt' : d.selected !== q.correct ? 'Antwort falsch'
        : d.hint ? 'Antwort richtig mit Tipp' : 'Antwort richtig';
      return `${this.options(q, d, true)}
        <div class="actions learn-feedback-actions">${btn('learn-next', 'Weiter', 'primary', `id="learn-next" aria-describedby="answer-status"`)}
          <span id="answer-status" class="sr-only">${status}</span>
          ${!locked ? `<details class="theory-self-grade"><summary>Bewertung: ${grades[grade]}</summary>
            <div class="grades" role="group" aria-label="Antwort bewerten">${grades.slice(1).map((label, i) => btn('set-grade', label, 'quiet', `data-value="${i + 1}" aria-pressed="${grade === i + 1}"`)).join('')}</div></details>` : ''}
        </div>${this.studyNote(q)}`;
    }
    studyNote(q) {
      const s = this.state;
      const pair = contrasts.find((p) => p.ids.includes(q.id));
      return `<div class="study"><div class="line"><div>${s.cards[q.id]?.leech ? 'Wackelkandidat' : ''}</div>${btn('mark', s.marked[q.id] ? 'Auf Merkliste' : 'Auf Merkliste setzen', 'quiet small', `data-value="${q.id}" aria-pressed="${Boolean(s.marked[q.id])}"`)}</div>
        ${pair ? `<details><summary>Verwechslungspaar: ${escape(pair.title)}</summary><p>${escape(pair.cue)}</p><p class="muted">${escape(pair.rule)}</p></details>` : ''}
        <details><summary>Merksatz</summary><label class="sr-only" for="mnemonic">Mein Merksatz</label>
        <textarea id="mnemonic" maxlength="320" rows="2">${escape(s.notes[q.id])}</textarea><p class="fine">${source(q.page)}</p></details></div>`;
    }
    emptyLearn() {
      const s = this.state;
      const isFocus = this.opts.mode === 'focus';
      const pending = s.practice.pending.filter((r) => !isFocus || !this.opts.topic || byId.get(r.id)?.topic === this.opts.topic);
      const remaining = pending.length ? Math.min(...pending.map((r) => r.gap - r.after.length)) : 0;
      const p = C.plan(s, bank, s.practice.day);
      return `${this.top(isFocus ? 'Fokusrunde beendet' : 'Tagesrunde beendet', '', false)}
        ${!isFocus && p.due.length ? `<p>Tagesbudget erreicht · noch ${plural(p.due.length, 'fällige Frage', 'fällige Fragen')}</p>` : ''}
        ${pending.length ? `<p class="callout">${pending.length} im Kurzpuffer · noch ${plural(remaining, 'andere Frage', 'andere Fragen')} bis zur nächsten Wiederholung</p>` : ''}
        <div class="actions">${btn('home', 'Übersicht', 'primary')}${pending.length ? btn('early', 'Pufferfrage vorziehen', 'quiet') : ''}${!isFocus && !this.opts.extra && (p.due.length || p.unseen.length) ? btn('extra', 'Extrarunde starten', 'quiet') : ''}</div>`;
    }
    settings() {
      const s = this.state.settings;
      return `${this.top('Lernplan einstellen')}
        <form id="settings-form" class="form-grid">
          <label>Prüfungstermin <span class="fine">(optional)</span><input name="examDate" type="date" min="2000-01-01" max="2099-12-31" value="${escape(s.examDate)}"></label>
          <label>Neue Fragen pro Tag<input name="newLimit" type="number" min="5" max="80" required value="${s.newLimit}" aria-describedby="new-help"><span class="fine" id="new-help">Standard: 30. Je nach Prüfungstermin kann das Ziel steigen.</span></label>
          <label>Tagesbudget für neue &amp; fällige Fragen<input name="reviewLimit" type="number" min="10" max="261" required value="${s.reviewLimit}" aria-describedby="budget-help"><span class="fine" id="budget-help">Standard: 70. Kurze Nachtests zählen separat.</span></label>
          <button type="submit" class="primary">Lernplan speichern</button>
        </form>`;
    }
    progress() {
      const s = this.state;
      const when = s.practice.day;
      return `${this.top('Fortschritt nach Thema', 'Themen sind Lernhilfen, keine amtliche Einteilung.')}
        <div class="topic-list">${topics.map((t) => {
          const qs = bank.filter((q) => q.topic === t);
          const seen = qs.filter((q) => Boolean(s.cards[q.id])).length;
          const due = qs.filter((q) => s.cards[q.id]?.due <= when).length;
          const weak = qs.filter((q) => C.isWeak(s, q.id)).length;
          return `<article class="line topic"><div><strong>${escape(t)}</strong><p class="fine">${seen}/${qs.length} bearbeitet · ${due} fällig · ${weak} zur Vertiefung</p></div>
              ${btn('focus', 'Üben', 'quiet small', `data-topic="${escape(t)}" aria-label="${escape(t)} üben"`)}</article>`;
        }).join('')}</div>
        ${s.results.length ? `<h3>Letzte Probeläufe</h3><ul class="result-history">${s.results.slice(0, 10).map((r, i) => `<li class="line"><span>${dateText(r.day)}</span>${btn('result', `${r.right} / ${r.items.length} richtig ansehen`, 'quiet small', `data-value="${i}"`)}</li>`).join('')}</ul>` : ''}`;
    }
    contrast() {
      return `${this.top('Verwechslungspaare', 'Nenne zuerst den entscheidenden Unterschied. Deck danach die Erklärung auf.')}
        <div class="topic-list">${contrasts.map((p) => `<article class="panel"><h3>${escape(p.title)}</h3><p>${escape(p.cue)}</p>
          ${p.ids[0] === 117 ? `<div class="symbols">${figure(byId.get(117))}${figure(byId.get(118))}</div>` : ''}
          <details><summary>Unterschied aufdecken</summary><p>${escape(p.rule)}</p><div class="actions">${p.ids.slice(0, 4).map((id) => btn('show-question', `Frage ${id}`, 'quiet small', `data-value="${id}"`)).join('')}</div></details></article>`).join('')}</div>`;
    }
    poolQuestions() {
      const term = (this.searchValue || '').trim().toLocaleLowerCase('de-DE');
      return !term ? bank : /^#?\d{1,3}$/.test(term) ? bank.filter((q) => q.id === Number(term.replace('#', ''))) : bank.filter((q) => `${q.stem} ${q.topic} ${q.answers[q.correct]}`.toLocaleLowerCase('de-DE').includes(term));
    }
    poolRows(questions) {
      return questions.map((q) => `<li>${btn('show-question', `<strong>${q.id}</strong> ${escape(q.stem)}`, 'quiet', `data-value="${q.id}" id="pool-question-${q.id}"`)}</li>`).join('');
    }
    poolMatches(questions) {
      if (!questions.length) return '<p class="muted theory-no-results">Keine Fragen gefunden.</p>';
      return `<ul class="match-list">${this.poolRows(questions.slice(0, this.poolLimit))}</ul>
        ${questions.length > this.poolLimit ? `<div class="actions theory-pool-more">${btn('pool-more', 'Mehr anzeigen', 'quiet', 'aria-controls="pool-matches"')}</div>` : ''}`;
    }
    updatePoolStatus(total) {
      this.root.querySelector('#pool-status').textContent = total ? `${Math.min(total, this.poolLimit)} von ${total} passenden Fragen angezeigt.` : 'Keine Fragen gefunden.';
    }
    showMorePool() {
      const list = this.root.querySelector('.match-list');
      if (!list) return;
      const questions = this.poolQuestions();
      const start = this.poolLimit;
      const batch = questions.slice(start, start + POOL_PAGE_SIZE);
      if (!batch.length) return;
      this.poolLimit = start + batch.length;
      list.insertAdjacentHTML('beforeend', this.poolRows(batch));
      this.updatePoolStatus(questions.length);
      this.root.querySelector(`#pool-question-${batch[0].id}`)?.focus();
      if (this.poolLimit >= questions.length) this.root.querySelector('.theory-pool-more')?.remove();
    }
    pool() {
      if (this.reviewId) {
        const q = byId.get(this.reviewId);
        return `${this.top(escape(q.stem), '', false, `Frage ${q.id} · ${escape(q.topic)}`, iconButton('pool-back', 'Zurück zum Fragenkatalog', backIcon))}${figure(q)}
          <details class="panel"><summary>Amtliche Lösung anzeigen</summary><p><strong>${escape(q.answers[q.correct])}</strong></p></details>
          ${this.studyNote(q)}`;
      }
      return `<div class="head theory-pool-head">
          <div class="theory-pool-title"><h2 id="heading" tabindex="-1">Fragenkatalog durchsuchen</h2><span class="theory-pool-count">${bank.length} Fragen</span></div>
          <div class="theory-pool-tools">${iconButton('home', 'Zurück zur Theorieübersicht', backIcon)}${poolPdfButton()}</div>
        </div>
        <label for="pool-search">Nummer oder Suchbegriff</label><input type="search" id="pool-search" placeholder="z. B. 117 oder QNH" value="${escape(this.searchValue)}" aria-controls="pool-matches">
        <span class="sr-only" id="pool-status" role="status" aria-atomic="true"></span>
        <div id="pool-matches">${this.poolMatches(this.poolQuestions())}</div>`;
    }
    examReady() {
      return `${this.top('Prüfungssimulation')}
        <div class="panel plan"><ul><li>${C.EXAM_SIZE} Fragen · 60 Minuten · Bestehensgrenze: ${C.PASS} richtige Antworten</li><li>Beim Verlassen läuft die Zeit weiter.</li></ul>
        ${this.state.exam ? `<p class="callout">Es läuft bereits eine Simulation. Restzeit: <span data-timer>${formatTime(this.state.exam.deadline - Date.now())}</span> Min.</p>` : ''}
        ${btn('start-exam', this.state.exam ? 'Simulation fortsetzen' : 'Simulation starten', 'primary')}</div>`;
    }
    exam() {
      const ex = this.state.exam;
      if (!ex) return this.examReady();
      const item = ex.items[ex.index], q = byId.get(item.id);
      const open = ex.items.filter((i) => i.selected === null).length;
      return `${this.top(escape(q.stem))}
        <div class="line exam-meta"><p class="meta">Simulation · ${ex.index + 1} / ${ex.items.length}</p><span class="timer" data-timer role="timer" aria-label="Verbleibende Zeit">${formatTime(ex.deadline - Date.now())}</span></div>
        <p class="fine" data-answered>${ex.items.length - open} / ${ex.items.length} beantwortet</p>
        ${figure(q)}${this.options(q, item)}
        <div class="line answer-tools"><label class="check"><input id="guessed" type="checkbox" ${item.guessed ? 'checked' : ''} ${item.selected === null ? 'disabled' : ''}> Geraten / unsicher</label>${btn('exam-clear', 'Auswahl löschen', 'quiet small', item.selected === null ? 'disabled' : '')}</div>
        <div class="actions">${btn('exam-jump', 'Vorherige', 'quiet', `data-value="${ex.index - 1}" ${ex.index === 0 ? 'disabled' : ''}`)}
          ${ex.index < ex.items.length - 1 ? btn('exam-jump', 'Nächste Frage', 'primary', `data-value="${ex.index + 1}"`) : ''}${btn('exam-end', 'Abgeben', 'quiet')}</div>
        ${this.confirmFinish ? `<div class="callout" role="group" aria-labelledby="confirm-heading"><p id="confirm-heading" tabindex="-1">${plural(open, 'Frage ist', 'Fragen sind')} noch offen. Offene Fragen zählen als falsch.</p><div class="actions">${btn('exam-confirm', 'Jetzt abgeben', 'primary')}${btn('exam-continue', 'Weiter bearbeiten', 'quiet')}</div></div>` : ''}
        <details data-jump ${this.examGrid ? 'open' : ''}><summary>Zu einer Frage springen</summary><div class="jump-grid">${ex.items.map((it, i) => btn('exam-jump', i + 1, it.selected === null ? '' : 'selected', `data-value="${i}" ${i === ex.index ? 'aria-current="step"' : ''} aria-label="Frage ${i + 1}, ${it.selected === null ? 'offen' : it.guessed ? 'geraten' : 'beantwortet'}"`)).join('')}</div></details>`;
    }
    result() {
      const r = this.state.results[this.resultIndex || 0];
      if (!r) return this.home();
      const guessed = r.items.filter((i) => i.guessed).length;
      const practice = r.items.filter((i) => !i.right || i.guessed);
      const blanks = r.items.filter((i) => i.selected === null).length;
      const displayed = this.resultFilter === 'all' ? r.items : practice;
      return `${this.top('Auswertung', `${dateText(r.day)} · ${r.timedOut ? 'Zeit abgelaufen' : 'Abgegeben'} nach ${formatTime(r.finished - r.start)} Min.`)}
        <div class="verdict ${r.right >= C.PASS ? 'ok' : 'attention'}"><h3>${r.right} / ${r.items.length} richtig · ${r.right >= C.PASS ? 'Bestehensgrenze erreicht' : 'Unter der Bestehensgrenze'}</h3>
          <p>${r.items.length - r.right - blanks} falsch beantwortet · ${blanks} offen · ${guessed} als geraten markiert</p><p>${r.right >= C.TARGET ? 'Persönliches Ziel von 90 erreicht.' : 'Persönliches Ziel: mindestens 90 richtige Antworten.'}</p></div>
        <div class="actions">${btn('result-mark', 'Fehler, offene und geratene Fragen merken', 'primary', practice.length ? '' : 'disabled')}</div>
        <label for="result-filter">Antworten anzeigen</label><select id="result-filter"><option value="practice" ${this.resultFilter === 'practice' ? 'selected' : ''}>Nur Fehler, offene und geratene Fragen</option><option value="all" ${this.resultFilter === 'all' ? 'selected' : ''}>Alle Antworten</option></select>
        ${!displayed.length ? '<p>Keine Fragen zum Nacharbeiten in diesem Probelauf.</p>' : ''}
        <div class="topic-list">${displayed.map((it) => {
          const q = byId.get(it.id);
          const label = it.selected === null ? 'Offen' : it.right ? 'Richtig' : 'Falsch';
          return `<details class="result-item"><summary><strong>${label}${it.guessed ? ' · geraten' : ''}</strong> · Frage ${q.id}: ${escape(q.stem)}</summary>
            ${figure(q)}<p>Deine Auswahl: ${it.selected === null ? 'keine' : escape(q.answers[it.selected])}</p><p><strong>Lösung:</strong> ${escape(q.answers[q.correct])}</p><p class="fine">${escape(q.topic)} · ${source(q.page)}</p></details>`;
        }).join('')}</div>`;
    }
    render(focus) {
      const previousGrid = this.root.querySelector('[data-jump]');
      if (previousGrid && this.view === 'exam') this.examGrid = previousGrid.open;
      const views = { home: 'home', learn: 'learn', progress: 'progress', settings: 'settings', contrast: 'contrast',
        pool: 'pool', 'exam-ready': 'examReady', exam: 'exam', result: 'result' };
      this.root.innerHTML = `<section class="card" aria-labelledby="heading">
        <p class="callout" data-storage role="alert" ${this.storageIssue ? '' : 'hidden'}>Der Browser lässt hier keine dauerhafte Speicherung zu. Nutze für einen verlässlichen Lernstand die App über localhost oder eine Website.</p>
        ${this[views[this.view]]()}
        ${this.message ? `<p class="flash" role="alert">${escape(this.message)}</p>` : ''}
      </section>`;
      if (focus) (this.root.querySelector(`#${focus}`) || this.root.querySelector('#heading'))?.focus();
    }
  }
  if (!customElements.get('bzf-theory-trainer')) customElements.define('bzf-theory-trainer', TheoryTrainer);
})();
