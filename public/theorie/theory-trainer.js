/* Shared UI for the Angular view and the offline HTML entry point. */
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
  function source(page) {
    return `<a href="${escape(asset('fragenkatalog-bundesnetzagentur-2024.pdf' + (page ? `#page=${page}` : '')))}" target="_blank" rel="noopener">${page ? `Original-PDF · Seite ${page}` : 'Amtlicher Fragenkatalog (PDF)'}</a>`;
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
      shadow.append(skin, this.root);
      const { state, error } = load();
      this.state = state;
      this.message = error;
      this.storageIssue = false;
      this.view = 'home';
      this.opts = {};
      this.reviewId = null;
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
        this.message = 'Dein Lernstand wurde in einem anderen Tab aktualisiert.';
        this.render('heading');
      };
      document.addEventListener('visibilitychange', this.onVisibility);
      window.addEventListener('storage', this.onStorage);
    }
    disconnectedCallback() {
      clearInterval(this.timer);
      document.removeEventListener('visibilitychange', this.onVisibility);
      window.removeEventListener('storage', this.onStorage);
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
      else { this.message = 'Die Zeit für deinen Probelauf ist abgelaufen. Die Auswertung ist gespeichert.'; this.render(); }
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
          this.changeView('pool'); return;
        case 'early': this.advance(true); return;
        case 'options': case 'hint':
          if (this.view !== 'learn' || !d || !q || d.stage === 'feedback') return;
          d.stage = 'options';
          if (action === 'hint' && !d.hint) {
            const distractors = d.order.filter((i) => i !== q.correct && i !== d.selected);
            d.hint = true;
            d.eliminated = distractors[Math.floor(Math.random() * distractors.length)];
          }
          this.save(); this.render('options-label'); return;
        case 'solution':
          if (this.view !== 'learn' || !d || d.stage === 'feedback') return;
          d.selected = null; d.stage = 'feedback'; this.save(); this.render('feedback-heading'); return;
        case 'check':
          if (this.view !== 'learn' || d?.stage !== 'options' || d.selected === null) return;
          d.stage = 'feedback'; this.save(); this.render('feedback-heading'); return;
        case 'grade': {
          if (this.view !== 'learn' || d?.stage !== 'feedback' || !q) return;
          const day = C.dateInt();
          C.rollDay(s, day);
          if (!s.draft) { this.advance(); return; }
          const result = C.record(s, q, d, v, day);
          const due = result.due === day + 1 ? 'morgen' : dateText(result.due);
          this.message = `${grades[result.grade]} gespeichert. Nächste terminierte Wiederholung: ${due}.`;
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
          this.save(); this.message = `${plural(count, 'Frage ergänzt', 'Fragen ergänzt')}. Die Lernintervalle bleiben unverändert.`;
          this.render('message'); return;
        }
        case 'show-question':
          if (byId.has(v)) { this.reviewId = v; this.changeView('pool'); }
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
      this.message = 'Dein Lernplan wurde gespeichert.';
      this.render('heading');
    }
    handleChange(e) {
      const t = e.target;
      const s = this.state;
      if (this.view === 'exam' && s.exam?.deadline <= Date.now()) { this.finishExam(); return; }
      if (t.name === 'answer') {
        const index = Number(t.value);
        if (this.view === 'learn' && s.draft?.stage === 'options' && index !== s.draft.eliminated) {
          s.draft.selected = index;
          const check = this.root.querySelector('[data-action="check"]');
          if (check) check.disabled = false;
          this.save();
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
        this.root.querySelector('#pool-matches').innerHTML = this.poolMatches();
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
    top(title, subtitle = '', back = true) {
      return `<div class="head"><div><p class="eyebrow">BZF I / II · Kenntnisteil</p><h2 id="heading" tabindex="-1">${title}</h2>${subtitle ? `<p class="muted lead">${subtitle}</p>` : ''}</div>${back ? btn('home', 'Übersicht', 'quiet') : ''}</div>`;
    }
    home() {
      const s = this.state;
      const { p, known, solid, weak } = stats(s);
      const pending = s.practice.pending.length;
      const mocks = [...new Set(s.results.filter((m) => m.right >= C.TARGET).map((m) => m.day))].length;
      let deadline = '';
      if (p.daysLeft !== null && p.daysLeft < 0) deadline = 'Der eingetragene Prüfungstermin liegt zurück.';
      else if (p.daysLeft === 0) deadline = 'Heute ist dein Prüfungstag. Wiederhole gezielt statt den ganzen Katalog.';
      else if (p.daysLeft > 0 && p.daysLeft <= C.RESERVE) deadline = `Noch ${plural(p.daysLeft, 'Tag', 'Tage')}. Jetzt sind Simulationen und Fehleranalyse dran.${p.unseen.length ? ` ${p.unseen.length} Fragen sind noch neu; bei Bedarf kannst du eine Extrarunde starten.` : ''}`;
      else if (p.daysLeft > C.RESERVE) deadline = `Noch ${p.daysLeft} Tage. Für den ersten Durchgang brauchst du ab heute etwa ${p.minimum} neue Fragen pro Tag; die letzten ${C.RESERVE} Tage sind als Puffer eingeplant.${p.minimum > Math.min(C.MAX_NEW, s.settings.reviewLimit) ? ' Mit den aktuellen Limits reicht das rechnerisch nicht aus.' : ''}`;
      const nextDate = bank.reduce((min, q) => {
        const c = s.cards[q.id]; return c && c.due > s.practice.day ? Math.min(c.due, min) : min;
      }, Infinity);
      return `${this.top('Theorie lernen', 'Erst aus dem Kopf antworten. Dann prüfen und ehrlich bewerten.', false)}
        <div class="stats" aria-label="Lernstand">
          <div><strong>${known}<small> / ${bank.length}</small></strong><span>Bearbeitet</span></div>
          <div><strong>${p.due.length}</strong><span>Heute fällig</span></div>
          <div><strong>${solid}</strong><span>Aktuell sicher*</span></div>
          <div><strong>${weak}</strong><span>Zur Vertiefung</span></div>
        </div>
        <section class="panel plan"><div class="line"><h3>Dein Tagesplan</h3>${btn('settings', 'Einstellungen', 'quiet small')}</div>
          <p>${s.practice.newDone} neu gelernt · ${s.practice.reviewDone} terminierte oder gezielte Wiederholungen · ${pending} im Kurzzeit-Puffer</p>
          <p class="muted">${p.canNew ? `Nach den fälligen Wiederholungen: bis zu ${p.canNew} neue Fragen im aktuellen Tagesbudget.` : p.due.length ? 'Erst die fälligen Fragen abarbeiten. Momentan sind keine neuen Fragen im Tagesbudget.' : `Heute sind keine weiteren neuen Fragen eingeplant.${Number.isFinite(nextDate) ? ` Nächste Wiederholungen: ${dateText(nextDate)}.` : ''}`}</p>
          ${deadline ? `<p class="callout">${deadline}</p>` : '<p class="muted">Prüfungstermin noch nicht eingetragen. Mit Datum rechnet der Trainer den Lernplan rückwärts.</p>'}
          <div class="actions">${btn('daily', s.draft ? 'Lernfrage fortsetzen' : 'Tagestraining starten', 'primary')}${p.due.length || p.unseen.length ? btn('extra', 'Extrarunde', 'quiet') : ''}</div>
        </section>
        <div class="tiles">
          <section class="panel"><h3>Wackelkandidaten</h3><p class="muted">Fehler, Merkliste und ähnliche Begriffe gezielt angehen.</p><div class="actions">${btn('focus', 'Merkliste üben', 'quiet', weak || pending ? '' : 'disabled')}${btn('contrast', 'Verwechslungspaare', 'quiet')}</div></section>
          <section class="panel"><h3>Prüfungssimulation</h3><p class="muted">100 Fragen, 60 Minuten. Lernziel: 90+ an drei verschiedenen Tagen (${Math.min(mocks, 3)}/3).</p><div class="actions">${btn('exam-ready', s.exam ? 'Simulation fortsetzen' : 'Simulation öffnen', 'quiet')}${s.results.length ? btn('result', 'Letztes Ergebnis', 'quiet', 'data-value="0"') : ''}</div></section>
        </div>
        <div class="actions secondary">${btn('progress', 'Fortschritt nach Thema', 'quiet')}${btn('pool', 'Fragenkatalog durchsuchen', 'quiet')}</div>
        <p class="fine">* Gut oder Leicht bewertet, noch nicht wieder fällig und nicht markiert. Das ist ein Trainingsindikator, keine Bestehensprognose.</p>
        <p class="fine">${source()} · Bundesnetzagentur, gültig ab 1. Mai 2024 · Lernstand nur in diesem Browser.</p>`;
    }
    learn() {
      const s = this.state, d = s.draft;
      if (!d) return this.emptyLearn();
      const q = byId.get(d.id);
      const retry = s.practice.pending.find((r) => r.id === d.id);
      const hint = `<p class="fine">Mit Tipp oder nur wiedererkannt? Das zählt als <strong>Nochmal</strong>, nicht als freier Abruf.</p>`;
      const intro = d.stage === 'think'
        ? `<div class="tip"><p><strong>Was wäre deine Antwort?</strong> Sag sie laut oder formuliere sie im Kopf, bevor du die Auswahl siehst.</p></div>
          <div class="actions">${btn('options', 'Antwortoptionen zeigen', 'primary')}${btn('hint', 'Tipp nutzen', 'quiet')}${btn('solution', 'Weiß ich nicht', 'quiet')}</div>` : '';
      const options = d.stage === 'options'
        ? `<p class="muted" id="options-label" tabindex="-1">Wähle eine Antwort.${d.hint ? ' Tipp aktiv: Eine falsche Option wurde gestrichen.' : ''}</p>${this.options(q, d)}
          <div class="actions">${btn('check', 'Antwort prüfen', 'primary', d.selected === null ? 'disabled' : '')}${!d.hint ? btn('hint', 'Tipp nutzen', 'quiet') : ''}${btn('solution', 'Lösung ohne Auswahl', 'quiet')}</div>${hint}` : '';
      return `${this.top(escape(q.stem))}<p class="meta">${modes[d.kind]} · Frage ${q.id} · ${escape(q.topic)}${retry && retry.after.length < retry.gap ? ' · vorgezogen' : ''}</p>
        ${figure(q)}${intro}${options}${d.stage === 'feedback' ? this.feedback(q, d) : ''}`;
    }
    options(q, item) {
      return `<fieldset class="answers" aria-label="Vier Antwortmöglichkeiten"><legend class="sr-only">Eine Antwort auswählen</legend>
        ${item.order.map((i, j) => `<label class="answer${item.eliminated === i ? ' eliminated' : ''}">
          <input type="radio" name="answer" value="${i}" ${item.selected === i ? 'checked' : ''} ${item.eliminated === i ? 'disabled' : ''}>
          <span class="letter" aria-hidden="true">${letters[j]}</span><span>${escape(q.answers[i])}</span>
          ${item.eliminated === i ? '<span class="tag">gestrichen</span>' : ''}</label>`).join('')}</fieldset>`;
    }
    feedback(q, d) {
      const correct = d.selected === q.correct;
      const locked = !correct || d.hint;
      const answer = `<div class="answer verdict ${correct && !d.hint ? 'ok' : 'attention'}"><div><h3 tabindex="-1" id="feedback-heading">${!correct ? (d.selected === null ? 'Lösung' : 'Nicht richtig') : d.hint ? 'Richtig mit Tipp' : 'Richtig ausgewählt'}</h3>
        <p><strong>Richtige Antwort:</strong> ${escape(q.answers[q.correct])}</p>${d.selected !== null && !correct ? `<p>Deine Auswahl: ${escape(q.answers[d.selected])}</p>` : ''}</div></div>`;
      const nextDay = C.dateInt();
      const labels = [ 'Geraten, erkannt oder falsch', 'Richtig, aber mit Mühe', 'Sicher richtig und erklärbar', 'Sofort richtig und erklärbar' ];
      const rating = grades.slice(1).map((name, i) => {
        const n = i + 1;
        if (locked && n > 1) return '';
        const interval = C.interval({ ...this.state.cards[q.id], id: q.id, leech: C.isWeak(this.state, q.id) }, n, nextDay, this.state.settings.examDate);
        const current = this.state.cards[q.id];
        const when = d.kind === 'retry' ? 'Termin bleibt' : n === 1 ? 'Kurzpuffer & morgen'
          : current && (current.last === nextDay || current.due > nextDay) ? 'Termin bleibt'
            : interval === 1 ? 'Morgen' : `In ${interval} Tagen`;
        return btn('grade', `<strong>${name}</strong><small>${labels[i]} · ${when}</small>`, n === 1 ? 'grade again' : 'grade', `data-value="${n}"`);
      }).join('');
      return `${answer}<p class="muted">${locked ? 'Der freie Abruf hat diesmal nicht geklappt. Die Frage bleibt im Lernplan.' : 'Entscheidend ist, ob du die Antwort schon vor den Optionen wusstest. Bei Raten oder Wiedererkennen wähle „Nochmal“.'}</p>
        <div class="grades" aria-label="Abruf bewerten">${rating}</div>${this.studyNote(q)}`;
    }
    studyNote(q) {
      const s = this.state;
      const pair = contrasts.find((p) => p.ids.includes(q.id));
      return `<div class="study"><div class="line"><div>${source(q.page)}</div>${btn('mark', s.marked[q.id] ? 'Auf Merkliste' : 'Auf Merkliste setzen', 'quiet small', `data-value="${q.id}" aria-pressed="${Boolean(s.marked[q.id])}"`)}</div>
        ${s.cards[q.id]?.leech ? '<p class="callout">Wackelkandidat: an mehreren Tagen nicht frei abgerufen. Formuliere eine eigene Regel oder prüfe das Verwechslungspaar, statt nur die Lösung zu lesen.</p>' : ''}
        ${pair ? `<details><summary>Verwechslungspaar: ${escape(pair.title)}</summary><p>${escape(pair.cue)}</p><p class="muted">${escape(pair.rule)}</p></details>` : ''}
        <label for="mnemonic">Mein Merksatz <span class="fine">· automatisch lokal gespeichert</span></label>
        <textarea id="mnemonic" maxlength="320" rows="2" placeholder="Warum stimmt die Lösung? Was habe ich verwechselt?">${escape(s.notes[q.id])}</textarea></div>`;
    }
    emptyLearn() {
      const s = this.state;
      const isFocus = this.opts.mode === 'focus';
      const pending = s.practice.pending.filter((r) => !isFocus || !this.opts.topic || byId.get(r.id)?.topic === this.opts.topic);
      const remaining = pending.length ? Math.min(...pending.map((r) => r.gap - r.after.length)) : 0;
      const p = C.plan(s, bank, s.practice.day);
      return `${this.top(isFocus ? 'Fokusrunde beendet' : 'Tagesrunde beendet')}
        <p>${isFocus ? 'Für diese Auswahl ist heute keine weitere Frage offen.' : p.due.length ? `Noch ${plural(p.due.length, 'fällige Frage', 'fällige Fragen')}. Das Tagesbudget ist erreicht.` : 'Für jetzt ist nichts weiter eingeplant.'}</p>
        ${pending.length ? `<p class="callout">${plural(pending.length, 'Frage wartet', 'Fragen warten')} im Kurzzeit-Puffer. Für die nächste fehlen noch ${plural(remaining, 'andere Frage', 'andere Fragen')}. Lerne bei Bedarf weiter oder zieh die Wiederholung bewusst vor. Die Kontrolle am nächsten Tag bleibt.</p>` : ''}
        <div class="actions">${btn('home', 'Zur Lernübersicht', 'primary')}${pending.length ? btn('early', 'Pufferfrage vorziehen', 'quiet') : ''}${!isFocus && !this.opts.extra && (p.due.length || p.unseen.length) ? btn('extra', 'Extrarunde starten', 'quiet') : ''}</div>`;
    }
    settings() {
      const s = this.state.settings;
      return `${this.top('Lernplan einstellen', 'Ohne Termin funktioniert das Training genauso – nur ohne Countdown.')}
        <form id="settings-form" class="form-grid">
          <label>Prüfungstermin <span class="fine">(optional)</span><input name="examDate" type="date" min="2000-01-01" max="2099-12-31" value="${escape(s.examDate)}"></label>
          <label>Neue Fragen pro Tag<input name="newLimit" type="number" min="5" max="80" required value="${s.newLimit}" aria-describedby="new-help"><span class="fine" id="new-help">Standard: 30. Der Termin kann das Ziel erhöhen, solange das Budget es zulässt.</span></label>
          <label>Tagesbudget für neue &amp; fällige Fragen<input name="reviewLimit" type="number" min="10" max="261" required value="${s.reviewLimit}" aria-describedby="budget-help"><span class="fine" id="budget-help">Standard: 70. Kurze Nachtests zählen separat; volle Tage lassen sich per Extrarunde verlängern.</span></label>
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
    poolMatches() {
      const term = (this.searchValue || '').trim().toLocaleLowerCase('de-DE');
      const result = !term ? bank : /^#?\d{1,3}$/.test(term) ? bank.filter((q) => q.id === Number(term.replace('#', ''))) : bank.filter((q) => `${q.stem} ${q.topic} ${q.answers[q.correct]}`.toLocaleLowerCase('de-DE').includes(term));
      return `<p class="fine" role="status">${result.length} Treffer${result.length > 20 ? ' · erste 20 angezeigt, Suche eingrenzen' : ''}</p>
        <ul class="match-list">${result.slice(0, 20).map((q) => `<li>${btn('show-question', `<strong>${q.id}</strong> ${escape(q.stem)}`, 'quiet', `data-value="${q.id}"`)}</li>`).join('')}</ul>`;
    }
    pool() {
      if (this.reviewId) {
        const q = byId.get(this.reviewId);
        return `${this.top(escape(q.stem))}<p class="meta">Nachschlagen · Frage ${q.id} · ${escape(q.topic)}</p>${figure(q)}
          <details class="panel"><summary>Amtliche Lösung anzeigen</summary><p><strong>${escape(q.answers[q.correct])}</strong></p></details>
          ${this.studyNote(q)}<div class="actions">${btn('pool', 'Zur Katalogsuche', 'quiet')}</div>`;
      }
      return `${this.top('Fragenkatalog durchsuchen', 'Schlag gezielt eine Nummer, einen Begriff oder ein Thema nach.')}
        <label for="pool-search">Nummer oder Suchbegriff</label><input type="search" id="pool-search" placeholder="z. B. 117 oder QNH" value="${escape(this.searchValue)}">
        <div id="pool-matches">${this.poolMatches()}</div>`;
    }
    examReady() {
      return `${this.top('Prüfungssimulation', 'Ein zufälliger Probelauf aus dem amtlichen Katalog, ohne Tipps oder Sofortfeedback.')}
        <div class="panel plan"><ul><li>${C.EXAM_SIZE} verschiedene Fragen in 60 Minuten.</li><li>Markiere geratene Antworten, um sie später gezielt zu wiederholen.</li><li>Du kannst Fragen überspringen und zurückspringen. Beim Verlassen läuft die Zeit weiter.</li><li>${C.PASS} richtige Antworten entsprechen der Bestehensgrenze der Theorie-Vollprüfung. Dein Übungsziel: ${C.TARGET} oder mehr.</li></ul>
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
        ${this.message ? `<p class="flash" id="message" role="status" tabindex="-1">${escape(this.message)}</p>` : ''}
      </section>`;
      if (focus) (this.root.querySelector(`#${focus}`) || this.root.querySelector('#heading'))?.focus();
    }
  }
  if (!customElements.get('bzf-theory-trainer')) customElements.define('bzf-theory-trainer', TheoryTrainer);
})();
