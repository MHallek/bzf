/* BZF I: derselbe Übersetzungstrainer in Angular und offline. */
(() => {
  'use strict';
  const C = globalThis.BzfReaderCore, D = globalThis.BzfReaderData;
  const css = new URL('reader.css', document.currentScript.src).href;
  const storageKey = 'bzf.reader.en-de.v1';
  const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const button = (action, label, primary = false) => `<button type="button" data-action="${action}"${primary ? ' class="primary"' : ''}>${label}</button>`;
  const level = n => ['','Einstieg','Standard','Anspruchsvoll'][n];
  const displayDue = day => new Intl.DateTimeFormat('de-DE', { timeZone:'UTC', day:'numeric', month:'short' }).format(new Date(day * 86400000));
  let memory = null;
  class BzfReader extends HTMLElement {
    constructor() {
      super();
      const shadow = this.attachShadow({mode:'open'});
      const sheet = document.createElement('link');
      sheet.rel = 'stylesheet'; sheet.href = css;
      this.root = document.createElement('div'); shadow.append(sheet, this.root);
      this.persist = true;
      this.topic = '';
      this.view = 'home';
      this.result = null;
      this.notice = '';
      try {
        const raw = localStorage.getItem(storageKey);
        this.s = raw ? C.normalize(JSON.parse(raw)) : C.normalize(memory);
      } catch { this.persist = false; this.s = C.normalize(memory); }
      this.root.addEventListener('click', e => this.click(e));
      this.root.addEventListener('change', e => this.change(e));
    }
    connectedCallback() {
      this.render(this.hasAttribute('autofocus-on-mount'));
      this.sync = e => {
        if (e.key !== storageKey || !e.newValue) return;
        try { this.s = C.normalize(JSON.parse(e.newValue)); }
        catch { return; }
        this.view = 'home'; this.notice = 'Lernstand aus anderem Tab übernommen.'; this.render(false);
      };
      window.addEventListener('storage', this.sync);
    }
    disconnectedCallback() { window.removeEventListener('storage', this.sync); }
    save() {
      memory = this.s;
      try { localStorage.setItem(storageKey, JSON.stringify(this.s)); this.persist = true; }
      catch { this.persist = false; }
      const warning = this.root.querySelector('[data-storage]');
      if (warning) warning.hidden = this.persist;
    }
    start(mode) {
      const success = mode === 'drill' ? C.openReview(this.s, C.dayOf()) :
        C.openText(this.s, C.chooseText(this.s, mode, mode === 'train' ? this.topic : ''));
      if (success) { this.view = 'task'; this.save(); }
      else { this.view = 'home'; this.notice = 'Keine fällige Wiederholung im heutigen Budget.'; }
      this.render(true);
    }
    click(e) {
      const b = e.target.closest('button[data-action]');
      if (!b || b.disabled) return;
      const a = b.dataset.action, d = this.s.draft, today = C.dayOf();
      this.notice = '';
      switch (a) {
        case 'home': this.view = 'home'; this.render(true); break;
        case 'resume': if (d) { this.view = 'task'; this.render(true); } break;
        case 'history': this.view = 'history'; this.render(true); break;
        case 'daily': {
          if (d) { this.view = 'task'; this.render(true); }
          else this.start(C.due(this.s,today).length && C.budget(this.s,today) ? 'drill' : 'train');
          break;
        }
        case 'train': case 'exam': case 'drill': this.start(a); break;
        case 'reveal':
          if (!d || d.reveal || this.view !== 'task') return;
          d.reveal = true; this.save(); this.render(true, 'self-check'); break;
        case 'save-text': {
          if (this.view !== 'task') return;
          const result = C.saveText(this.s,today);
          if (!result) return;
          this.result = result; this.view = 'done'; this.save(); this.render(true); break;
        }
        case 'again': case 'got': {
          if (this.view !== 'task') return;
          const result = C.saveReview(this.s,today,a==='got');
          if (!result) { this.view = 'home'; this.notice = 'Tagesbudget für Wiederholungen erreicht.'; this.render(true); return; }
          this.result = {...result, mode:'drill'}; this.view = 'done'; this.save(); this.render(true); break;
        }
      }
    }
    change(e) {
      const el = e.target;
      if (el.id === 'topic') { this.topic = el.value; return; }
      const d = this.s.draft, i = Number(el.dataset.mark), mark = Number(el.value);
      if (!d?.reveal || !d.marks || !Number.isInteger(i) || i < 0 || i >= d.marks.length || ![1,0,-1].includes(mark)) return;
      d.marks[i] = mark; this.save();
      const count = d.marks.filter(m => m !== null).length;
      const next = this.root.querySelector('button[data-action="save-text"]');
      if (next) next.disabled = count !== d.marks.length;
      const progress = this.root.querySelector('#mark-count');
      if (progress) progress.textContent = `${count} / ${d.marks.length} bewertet`;
    }
    heading(h, meta='', back=true) {
      return `<header><div>${meta ? `<p class="meta">${escape(meta)}</p>` : ''}<h2 id="reader-heading" tabindex="-1">${escape(h)}</h2></div>${back ? button('home','Übersicht') : ''}</header>`;
    }
    home() {
      const s = C.summary(this.s,C.dayOf()), d = this.s.draft;
      return `${this.heading('Englische Texte übersetzen','BZF I',false)}
        <div class="actions lead">${button(d ? 'resume' : 'daily',d ? 'Übung fortsetzen' : s.due && s.remaining ? 'Tagestraining starten' : 'Training starten',true)}</div>
        <div class="panels">
          <section><h3>Texte üben</h3><p class="meta">${s.train} / ${C.train.length} bearbeitet</p>
            <label for="topic">Thema</label><select id="topic"><option value="">Alle Themen</option>${Object.entries(D.topics).map(([k,v]) => `<option value="${k}"${k===this.topic ? ' selected' : ''}>${escape(v)}</option>`).join('')}</select>
            <div class="actions">${button('train',s.unseenTrain ? 'Neuer Übungstext' : 'Übungstext wiederholen')}</div></section>
          <section><h3>Prüfungsmodus</h3><p class="meta">${s.fresh} / ${new Set(C.exam.map(t=>t.scene)).size} neue Szenarien ausgewertet</p>
            <div class="actions">${button('exam',s.unseenExam ? 'Probelauf starten' : 'Probelauf wiederholen')}${button('history','Ergebnisse')}</div></section>
          <section><h3>Schwachstellen</h3><p class="meta">${s.due} fällig${s.due && !s.remaining ? ' · Tagesbudget erreicht' : ''}</p>
            <div class="actions">${s.due && s.remaining ? button('drill','Wiederholen') : ''}</div></section>
        </div>
        <p class="meta foot">Fiktive AIP-nahe Übungstexte · nicht zur Flugvorbereitung</p>`;
    }
    task() {
      const d = this.s.draft;
      if (!d) return this.home();
      if (d.mode === 'drill') return this.drill(d);
      const t = C.byId.get(d.id);
      const meta = d.mode === 'exam' ? `Probelauf · ${d.fresh ? 'Neues Szenario' : 'Bekanntes Szenario'}` : `${D.topics[t.topic]} · ${level(t.level)}`;
      return `${this.heading(d.mode === 'exam' && !d.reveal ? 'Text für den Probelauf' : t.title,meta)}
        ${!d.reveal ? '<p class="instruction">Lies den Text laut und übersetze ihn mündlich ins Deutsche.</p>' : ''}
        <p class="passage" lang="en">${t.chunks.map(c => escape(c.en)).join(' ')}</p><p class="meta">${t.len} Zeichen inkl. Leerzeichen</p>
        ${d.reveal ? this.checklist(t,d) : `<div class="actions">${button('reveal','Mit Musterlösung vergleichen',true)}</div>`}`;
    }
    checklist(t,d) {
      const count = d.marks.filter(x => x !== null).length;
      return `<h3 id="self-check" class="section-title" tabindex="-1">Selbstcheck nach Sinnabschnitten</h3>
        <p class="meta">Bewerte den Inhalt, nicht den genauen Wortlaut.</p>
        <details class="model"><summary>Musterübersetzung am Stück</summary><p>${t.chunks.map(ch=>escape(ch.de)).join(' ')}</p></details>
        ${t.chunks.map((ch,i) => `<fieldset><legend>${i+1}. ${escape(D.skills[ch.skill])}${ch.critical ? ' · wichtig' : ''}</legend>
          <p class="cue" lang="en">${escape(ch.en)}</p><p>${escape(ch.de)}</p><div class="choices">${[[1,'Stimmt'],[0,'Fehlt'],[-1,'Sinn verändert']].map(([v,label]) => `<label><input type="radio" name="part-${i}" data-mark="${i}" value="${v}"${d.marks[i]===v ? ' checked' : ''}> ${label}</label>`).join('')}</div></fieldset>`).join('')}
        <div class="actions"><button type="button" class="primary" data-action="save-text"${count !== d.marks.length ? ' disabled' : ''}>Auswertung speichern</button><span id="mark-count" class="meta" role="status">${count} / ${d.marks.length} bewertet</span></div>`;
    }
    drill(d) {
      const p = C.getPrompt(d.scene,d.key);
      if (!p) return this.home();
      return `${this.heading(D.skills[p.skill],'Kurze Wiederholung')}
        <p class="passage" lang="en">${escape(p.en)}</p>
        ${d.reveal ? `<h3 id="self-check" tabindex="-1">Musterübersetzung</h3><p>${escape(p.de)}</p>
          ${D.notes[p.skill] ? `<p class="callout">${escape(D.notes[p.skill])}</p>` : ''}
          <div class="actions">${button('again','Nochmal')}${button('got','Sitzt',true)}</div>` : `<div class="actions">${button('reveal','Übersetzung aufdecken',true)}</div>`}`;
    }
    done() {
      const r = this.result;
      if (!r) return this.home();
      if (r.mode === 'drill') return `${this.heading('Wiederholung abgeschlossen')}
        <p>${r.learned ? 'Sicher abgerufen · vorerst aus der Wiederholungsliste.' : `Nächste Wiederholung: ${displayDue(r.due)}.`}</p>
        <div class="actions">${button('daily','Tagestraining fortsetzen',true)}</div>`;
      const t = C.byId.get(r.id);
      const errors = t.chunks.filter((_,i) => r.marks[i] !== 1);
      const unique = [...new Map(errors.map(ch => [ch.skill,ch])).values()];
      const note = (errors.find(ch => ch.critical && D.notes[ch.skill]) || errors.find(ch => D.notes[ch.skill]));
      return `${this.heading('Auswertung',r.mode==='exam' ? r.fresh ? 'Probelauf · Neues Szenario' : 'Probelauf · Bekanntes Szenario' : 'Übung')}
        <p><strong>${r.kept} / ${r.total}</strong> Sinnabschnitte richtig · ${r.critical} wichtige Stellen übersehen oder verändert</p>
        ${unique.length ? `<p class="meta">Zur Wiederholung: ${escape(unique.map(ch => D.skills[ch.skill]).join(' · '))}</p>` : ''}
        ${note ? `<p class="callout">${escape(D.notes[note.skill])}</p>` : ''}
        <div class="actions">${button(r.mode==='exam' ? 'exam' : 'daily',r.mode==='exam' ? 'Nächster Probelauf' : 'Tagestraining fortsetzen',true)}</div>`;
    }
    history() {
      const runs = this.s.attempts.filter(a=>a.mode==='exam');
      return `${this.heading('Probeläufe')}${!runs.length ? '<p>Noch kein Probelauf ausgewertet.</p>' :
          `<p class="meta">Selbstbewertung, keine amtliche Bestehensgrenze.</p><ul class="history">${runs.slice(0,25).map(r => `<li><strong>${r.kept} / ${r.total}</strong> · ${r.critical} wichtige Fehler <span class="meta">· ${r.fresh ? 'Neues Szenario' : 'Bekanntes Szenario'} · ${displayDue(r.day)}</span></li>`).join('')}</ul>`}`;
    }
    render(focus, target='reader-heading') {
      const renderer = {home:'home', task:'task', history:'history', done:'done'}[this.view];
      this.root.innerHTML = `<div class="card" aria-labelledby="reader-heading"><p class="callout" data-storage role="alert"${this.persist ? ' hidden' : ''}>Lernstand kann hier nicht dauerhaft gespeichert werden.</p>
        ${this[renderer]()}${this.notice ? `<p class="callout" role="status">${escape(this.notice)}</p>` : ''}</div>`;
      if (focus) (this.root.querySelector(`#${target}`) || this.root.querySelector('#reader-heading'))?.focus();
    }
  }
  if (!customElements.get('bzf-reader')) customElements.define('bzf-reader', BzfReader);
})();
