/** Die Seiten unter /mod/: reine Formulare, auch am Telefon und ohne JavaScript bedienbar (Plan §9). Das eine Skript sind die Cursortasten. */
import { UNTERFOREN } from './forum.js';
import { GRUENDE, KURZTITEL_MAX } from './fragen.js';
import { esc } from './site.js';

/**
 * Jede Seite der Moderation führt zurück zur öffentlichen Site (Konrad, 2026-11-17: „im Moderationsinterface fehlen Links zurück zur
 * Live-Seite“): im Kopf zum Forum, und überall, wo eine sichtbare Frage genannt ist, zu ihrer öffentlichen Seite.
 */
const publicLink = (q, base, text = 'öffentliche Seite') => (q.status === 'sichtbar' ? ` · <a href="${base}f/${esc(q.id)}/">${text}</a>` : '');

/**
 * Fehler vom Server stehen an ihrem Feld (research/2026-11-21-modern-web-guidance, HTML b19): die Meldung zwischen Beschriftung und Feld,
 * am Feld `aria-invalid` und die Meldung als Beschreibung, und das erste Feld mit Fehler bekommt den Fokus. Die Seiten kommen ohne Skript
 * aus, daher `autofocus`. `felder` sind die Felder, die die Seite zeigt; ein Fehler ohne Feld oder an einem, das fehlt, steht oben.
 */
function fehlerAmFeld(fehler, felder) {
  const amFeld = fehler.filter(f => felder.includes(f.feld));
  const erstes = felder.find(feld => amFeld.some(f => f.feld === feld));
  const eigene = feld => amFeld.filter(f => f.feld === feld);
  const id = feld => `${feld}-fehler`;
  return {
    attr: feld => (eigene(feld).length ? ` aria-invalid="true" aria-describedby="${esc(id(feld))}"${feld === erstes ? ' autofocus' : ''}` : ''),
    meldung: feld => (eigene(feld).length ? `<p class="fehler" id="${esc(id(feld))}">${eigene(feld).map(f => esc(f.text)).join(' ')}</p>\n` : ''),
    oben: fehler.filter(f => !amFeld.includes(f)).map(f => `<p class="fehler" role="alert">${esc(f.text)}</p>`).join('\n'),
  };
}

function page({ base, title, user, body, keys = false }) {
  const logout = user ? `<form method="post" action="${base}mod/abmelden"><button>Abmelden</button></form>` : '';
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)} | Moderation</title>
<meta name="robots" content="noindex,nofollow">
<link rel="icon" href="${base}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}style.css">
${keys ? `<script src="${base}mod/tasten.js" defer></script>\n` : ''}</head>
<body class="mod">
<header class="kopf"><a class="marke" href="${base}mod/">Moderation</a><a href="${base}">Zum Forum</a><span>${user ? `${esc(user.name)}, ${esc(user.rolle)}` : 'hAInrich2'}</span>${logout}</header>
<main>
${body}
</main>
</body>
</html>
`;
}

/**
 * Nach einem Fehlversuch steht die Tastatur wieder im Namensfeld. Der Name wird nicht wieder eingesetzt: Falscher Name und falsche
 * Passphrase bekommen dieselbe Seite, Zeichen für Zeichen (test/mod.test.mjs).
 */
export function loginPage(base, fehler = []) {
  const f = fehlerAmFeld(fehler, ['name']);
  return page({
    base,
    title: 'Anmelden',
    body: `<h1>Anmelden</h1>
${f.oben}
<form method="post" action="${base}mod/anmelden" class="formular">
<label for="name">Name</label>
${f.meldung('name')}<input id="name" name="name" autocomplete="username" required${f.attr('name')}>
<label for="passphrase">Passphrase</label>
<input id="passphrase" name="passphrase" type="password" autocomplete="current-password" required>
<button class="haupt">Anmelden</button>
</form>`,
  });
}

const answerStatus = q => q.antworten[0]?.status ?? 'ohne Antwort';
const badge = status => `<span class="badge ${status === 'geprüft' ? 'gut' : 'offen'}">${esc(status.replace('_', ' '))}</span>`;

/** Antwortfeld, wenn von Claude nichts Brauchbares da ist: Die Moderation schreibt selbst, das Feld darf leer bleiben */
const ownAnswer = (text, note, f) => `<label for="antwort">Eigene Antwort der Moderation</label>
${f.meldung('antwort')}<textarea id="antwort" name="antwort" rows="10"${f.attr('antwort')}>${esc(text ?? '')}</textarea>
<p class="meta">${esc(note)} Sie erscheint als Antwort der Moderation, ohne Zitat und gleich als geprüft. Markdown, Formeln mit $.</p>`;

function group(title, questions, base) {
  if (!questions.length) return '';
  const rows = questions.map(q => `<li><a href="${base}mod/f/${esc(q.id)}/">${esc(q.text)}</a><p class="meta">${esc(q.id)} · ${esc(q.kapitel)}${q.antworten[0]?.bearbeitet ? ' · bearbeitet' : ''}${q.punkte ? ` · ${q.punkte > 0 ? '+' : ''}${q.punkte} Punkte` : ''}${publicLink(q, base)}</p></li>`).join('\n');
  return `<section><h2>${esc(title)} (${questions.length})</h2><ul class="fragen" role="list">\n${rows}\n</ul></section>`;
}

function pendingGroup(rows, base) {
  if (!rows.length) return '';
  const state = row => (row.zustand === 'entwurf' ? 'Entwurf läuft' : row.entwurf?.status === 'ok' ? 'mit Entwurf' : 'ohne Entwurf');
  const items = rows.map(row => `<li><a href="${base}mod/neu/${esc(row.id)}/">${esc(row.text)}</a><p class="meta">${esc(row.tag)} · ${state(row)}${row.treffer.length ? ` · ${esc(row.treffer.join(', '))}` : ''}</p></li>`).join('\n');
  return `<section><h2>Neue Fragen (${rows.length})</h2><ul class="fragen" role="list">\n${items}\n</ul></section>`;
}

/** Der Kurztitel steht im Suchergebnis. Vorbelegt mit dem, was gilt, sonst mit dem Vorschlag von Claude: Man ändert nur, was nicht gefällt (Plan D31) */
function titleField(value, note, f) {
  return `<label for="kurztitel">Kurztitel</label>
${f.meldung('kurztitel')}<input id="kurztitel" name="kurztitel" maxlength="${KURZTITEL_MAX}" value="${esc(value)}"${f.attr('kurztitel')}>
<p class="meta">${esc([note, `Höchstens ${KURZTITEL_MAX} Zeichen, er steht im Suchergebnis und im Browser-Tab. Leer heißt: der Anfang der Frage.`].filter(Boolean).join(' '))}</p>`;
}

export function overviewPage(questions, user, base, neue = [], meldung = '', veraltet = []) {
  const shown = questions.filter(q => q.status === 'sichtbar');
  const ohneTitel = shown.filter(q => !q.kurztitel).length;
  return page({
    base,
    user,
    title: 'Übersicht',
    body: `<h1>Fragen und Antworten</h1>
<p class="pfad"><a href="${base}mod/titel/">Kurztitel${ohneTitel ? ` (${ohneTitel} offen)` : ''}</a>${user.rolle === 'admin' ? ` · <a href="${base}mod/zahlen/">Zahlen und Vorschau</a>` : ''}</p>
${meldung ? `<p class="gemeldet" role="status">${esc(meldung)}</p>` : ''}
${pendingGroup(neue, base)}
${group('Zitat steht so nicht mehr im Skript', shown.filter(q => veraltet.includes(q.id)), base)}
${group('Ungeprüft', shown.filter(q => !['geprüft', 'kein_beleg'].includes(answerStatus(q))), base)}
${group('Kein Beleg', shown.filter(q => answerStatus(q) === 'kein_beleg'), base)}
${group('Geprüft', shown.filter(q => answerStatus(q) === 'geprüft'), base)}
${group('Zurückgezogen', questions.filter(q => q.status !== 'sichtbar'), base)}`,
  });
}

/** Vermerke, die nie einen Text hatten */
const OHNE_TEXT = ['verlauf bereinigt', 'gelöscht'];
const hasText = revision => revision.vorher !== null || revision.nachher !== null;

function history(revisions) {
  if (!revisions.length) return '';
  const rows = revisions.map(r => {
    const head = `${esc(r.zeit.slice(0, 16).replace('T', ' '))} UTC · ${esc(r.feld)} · ${esc(r.rolle)}`;
    if (!hasText(r)) return `<li class="meta">${head}${OHNE_TEXT.includes(r.feld) ? '' : ' · Text entfernt'}</li>`;
    return `<li><details><summary>${head}</summary>
<p class="meta">Vorher</p><pre>${esc(r.vorher ?? '')}</pre><p class="meta">Nachher</p><pre>${esc(r.nachher ?? '')}</pre></details></li>`;
  }).join('\n');
  return `<section><h2>Verlauf</h2><ul class="verlauf">\n${rows}\n</ul></section>`;
}

/** Plan D27. Ein Haken statt einer Rückfrage: Die Seite kommt ohne Skript aus. Eigenes Formular, das Antwortfeld oben bleibt davon unberührt */
function erase(revisions, f) {
  const old = revisions.some(hasText);
  return `<section><h2>Löschen</h2>
<p class="meta">Für Löschwünsche und für Personenbezogenes, das durchgerutscht ist. Zurückziehen nimmt nur die Seite weg, der Text bleibt in der Datenbank. Was hier geschieht, lässt sich nicht rückgängig machen. In den Sicherungen bleibt der Text bis zu sechs Monate, bei Anthropic bis zu 30 Tage.</p>
<form method="post" class="formular">
${f.meldung('bestaetigt')}<label class="haken"><input type="checkbox" name="bestaetigt" value="1" required${f.attr('bestaetigt')}><span>Ja, unwiderruflich.</span></label>
<div class="knoepfe">
${old ? '<button name="aktion" value="verlauf_bereinigen">Alte Fassungen aus dem Verlauf entfernen</button>' : ''}
<button name="aktion" value="loeschen">Frage und Antwort endgültig löschen</button>
</div>
${old ? '<p class="meta">Steht etwas nur in einer alten Fassung: erst oben den Text ändern und speichern, dann die alten Fassungen entfernen. Ein offener Vorschlag von Claude bleibt dabei stehen.</p>' : ''}
</form></section>`;
}

function stepper({ prev, next, index, total }, base) {
  const step = (id, rel, text, key) => (id ? `<a class="knopf" rel="${rel}" href="${base}mod/f/${esc(id)}/" aria-keyshortcuts="${key}" title="Taste ${text.includes('→') ? '→' : '←'}">${text}</a>` : '<span></span>');
  return `<nav class="blaettern" aria-label="Fragen durchblättern">${step(prev, 'prev', '← Zurück', 'ArrowLeft')}<span class="meta">${index + 1} von ${total}</span>${step(next, 'next', 'Weiter →', 'ArrowRight')}</nav>`;
}

const quotesOf = zitate => zitate.map((z, i) => `<li><details><summary>[${i + 1}] ${esc(z.titel)}</summary><pre>${esc(z.text)}</pre><p><a href="${esc(z.url)}" rel="noopener">Im Skript ansehen</a></p></details></li>`).join('\n');

/** Der Wortlaut steht so nicht mehr im ausgespielten Skript; ein zweiter Lauf zitiert aus dem neuen Stand */
const staleNote = (nummern, nochmal) => (nummern.length
  ? `<p class="fehler">Nicht mehr wörtlich im Skript: ${nummern.map(n => `[${n}]`).join(', ')}.${nochmal ? ' „Claude noch einmal fragen“ zitiert aus dem aktuellen Stand.' : ''}</p>`
  : '');

const VORSCHLAG_FEHLT = {
  kein_beleg: 'Claude fand auch in den ganzen Kapiteln nichts.',
  deckel: 'Der Kostendeckel des Worker war erreicht.',
  verweigert: 'Das Modell hat abgelehnt.',
  checker: 'Die Antwort enthielt etwas, das nicht öffentlich werden darf.',
};

/** Plan D23. Eigene Formulare: Was oben im Antwortfeld steht, bleibt davon unberührt. Formeln bleiben Quelltext wie im Antwortfeld, die CSP hier erlaubt kein KaTeX */
function again(question, vorschlag) {
  const box = (title, body) => `<section><h2>${title}</h2>\n${body}\n</section>`;
  const buttons = (...list) => `<form method="post" class="formular"><div class="knoepfe">${list.join('')}</div></form>`;
  const ask = label => `<button name="aktion" value="nochmal">${label}</button>`;
  const drop = '<button name="aktion" value="verwerfen">Verwerfen</button>';
  if (!vorschlag) return box('Claude noch einmal fragen', `<p class="meta">Claude liest dafür ganze Kapitel statt einzelner Passagen. Das Ergebnis erscheint erst hier, öffentlich ändert sich nichts. Das kostet bis zu 60 Cent und zählt gegen die Deckel.</p>\n${buttons(ask('Claude noch einmal fragen'))}`);
  if (vorschlag.zustand === 'läuft') return box('Claude noch einmal fragen', '<p class="meta" role="status">Claude arbeitet daran, das dauert rund eine Minute. Danach diese Seite neu laden.</p>');
  const { entwurf } = vorschlag;
  if (entwurf.status !== 'ok') return box('Claude noch einmal fragen', `<p class="fehler" role="alert">${esc(VORSCHLAG_FEHLT[entwurf.status] ?? 'Ein Ergebnis kam nicht zustande.')}</p>\n${buttons(ask('Noch einmal versuchen'), drop)}`);
  return box('Vorschlag von Claude', `<p class="meta">${esc(entwurf.modell)}${entwurf.teilantwort ? ' · Teilantwort' : ''}. Übernehmen ersetzt die Antwort oben samt Zitaten, der Verlauf behält den alten Text.</p>
<pre class="vorschlag">${esc(entwurf.text)}</pre>
<ol class="zitatliste">\n${quotesOf(entwurf.zitate)}\n</ol>
${buttons('<button name="aktion" value="uebernehmen">Übernehmen</button>', '<button name="aktion" value="uebernehmen_pruefen" class="haupt">Übernehmen und als geprüft markieren</button>', drop)}`);
}

/** Alle Kurztitel auf einer Seite, ein Knopf: für den Bestand, und für Vorschläge, die nach einer Freigabe ankommen */
export function titlesPage({ questions, user, base, fehler = [], meldung = '', werte = {} }) {
  const f = fehlerAmFeld(fehler, questions.map(q => `t-${q.id}`));
  const state = q => (q.kurztitel ? 'gespeichert' : q.titelvorschlag ? 'Vorschlag von Claude, noch nicht gespeichert' : 'ohne Vorschlag');
  const rows = questions.map(q => `<li><label for="t-${esc(q.id)}">${esc(q.text)}</label>
${f.meldung(`t-${q.id}`)}<input id="t-${esc(q.id)}" name="t-${esc(q.id)}" maxlength="${KURZTITEL_MAX}" value="${esc(werte[q.id] ?? q.kurztitel ?? q.titelvorschlag ?? '')}"${f.attr(`t-${q.id}`)}>
<p class="meta"><a href="${base}mod/f/${esc(q.id)}/">${esc(q.id)}</a> · ${state(q)}${publicLink(q, base)}</p></li>`).join('\n');
  return page({
    base,
    user,
    title: 'Kurztitel',
    body: `<p class="pfad"><a href="${base}mod/">Alle Fragen</a></p>
<h1>Kurztitel</h1>
<p class="meta">Der Kurztitel steht im Suchergebnis und im Browser-Tab vor „| hAInrich2“, höchstens ${KURZTITEL_MAX} Zeichen. Die Felder zeigen, was gilt, sonst den Vorschlag von Claude. Ändern Sie, was nicht gefällt; „Alle speichern“ übernimmt jedes Feld, wie es dasteht. Ein leeres Feld heißt: der Anfang der Frage.</p>
${meldung ? `<p class="gemeldet" role="status">${esc(meldung)}</p>` : ''}
${f.oben}
<form method="post" class="formular">
<ol class="titelliste">
${rows}
</ol>
<div class="knoepfe"><button name="aktion" value="titel_speichern" class="haupt">Alle speichern</button></div>
</form>`,
  });
}

export function editPage({ question, revisions, user, base, nav, fehler = [], meldung = '', frage = question.text, antwort, kurztitel, nochmal = false, vorschlag = null, veraltet = [] }) {
  const answer = question.antworten[0];
  const titel = kurztitel ?? question.kurztitel ?? question.titelvorschlag ?? '';
  const titelNote = question.kurztitel ? '' : question.titelvorschlag ? 'Vorschlag von Claude, er gilt erst mit dem Speichern.' : 'Noch kein Kurztitel.';
  const fragbar = nochmal && question.status === 'sichtbar' && !question.kurztitel && !question.titelvorschlag;
  const text = antwort ?? answer?.text ?? '';
  const withdrawn = question.status !== 'sichtbar';
  const editable = answer && answer.status !== 'kein_beleg';
  const quotes = quotesOf(answer?.zitate ?? []);
  const f = fehlerAmFeld(fehler, ['frage', 'kurztitel', 'antwort', ...(user.rolle === 'admin' ? ['bestaetigt'] : [])]);
  return page({
    base,
    user,
    title: question.id,
    keys: true,
    body: `<p class="pfad"><a href="${base}mod/">Alle Fragen</a>${withdrawn ? '' : ` · <a href="${base}f/${esc(question.id)}/">Öffentliche Seite</a>`}</p>
${stepper(nav, base)}
<h1>${esc(question.id)} ${badge(withdrawn ? 'zurückgezogen' : answerStatus(question))}</h1>
<p class="meta">${esc(question.kapitel)}${answer?.modell ? ` · ${esc(answer.modell)}` : ''}</p>
${meldung ? `<p class="gemeldet" role="status">${esc(meldung)}</p>` : ''}
${f.oben}
<form method="post" class="formular">
<label for="frage">Frage</label>
${f.meldung('frage')}<textarea id="frage" name="frage" rows="3" required${f.attr('frage')}>${esc(frage)}</textarea>
${titleField(titel, titelNote, f)}
${editable ? `<label for="antwort">Antwort</label>
${f.meldung('antwort')}<textarea id="antwort" name="antwort" rows="14" required${f.attr('antwort')}>${esc(text)}</textarea>
<p class="meta">Markdown, Formeln mit $. Verweise wie [1] zeigen auf die Zitate unten. Links, die nicht ins Skript führen, erscheinen erst, wenn die Antwort geprüft ist.</p>` : ownAnswer(antwort, answer ? 'Claude fand dazu im Skript nichts. Bleibt das Feld leer, steht öffentlich „nichts gefunden“.' : 'Noch gibt es keine Antwort.', f)}
<div class="knoepfe">
<button name="aktion" value="speichern">Speichern</button>
${editable && answer.status !== 'geprüft' ? '<button name="aktion" value="pruefen" class="haupt">Speichern und als geprüft markieren</button>' : ''}
${answer?.status === 'geprüft' && answer.art !== 'moderation' ? '<button name="aktion" value="zuruecksetzen">Zurück auf ungeprüft</button>' : ''}
<button name="aktion" value="${withdrawn ? 'wiederherstellen' : 'zurueckziehen'}" formnovalidate>${withdrawn ? 'Wieder anzeigen' : 'Zurückziehen'}</button>
</div>
</form>
${fragbar ? `<form method="post" class="formular"><div class="knoepfe"><button name="aktion" value="titel_vorschlagen">Kurztitel von Claude vorschlagen lassen</button></div>
<p class="meta">Dafür geht nur der Text der Frage an Claude. Das kostet rund einen halben Cent und zählt gegen den Monatsdeckel. Der Vorschlag steht nach rund einer Minute oben im Feld, dann diese Seite neu laden.</p></form>` : ''}
${nochmal && !withdrawn ? again(question, vorschlag) : ''}
${quotes ? `<section><h2>Zitate</h2><p class="meta">Der Originaltext kommt aus dem Skript und lässt sich hier nicht ändern.</p>${staleNote(veraltet, nochmal && !withdrawn)}<ol class="zitatliste">\n${quotes}\n</ol></section>` : ''}
${history(revisions)}
${user.rolle === 'admin' ? erase(revisions, f) : ''}`,
  });
}

const ENTWURF_FEHLT = {
  kein_beleg: 'Claude fand dazu im Skript nichts. Ohne eigene Antwort erscheint die Frage mit „nichts gefunden“.',
  deckel: 'Der Kostendeckel des Worker war erreicht. Nach der Freigabe versucht er es noch einmal.',
  verweigert: 'Das Modell hat abgelehnt. Nach der Freigabe versucht der Worker es noch einmal.',
};

/** Eine neue Frage entscheiden. Der Text steht noch in `pending.db`, nichts davon ist öffentlich */
export function pendingPage({ row, user, base, fehler = [], frage = row.text, antwort, kapitel, kurztitel = '' }) {
  const draft = row.entwurf?.status === 'ok' ? row.entwurf : null;
  /** Vorgewählt ist, was die fragende Person auf der Kapitelseite gewählt hat, sonst der Vorschlag aus dem Entwurf */
  const chosen = kapitel ?? row.kapitel ?? row.entwurf?.kapitel;
  const options = UNTERFOREN.map(forum => `<optgroup label="${esc(forum.titel)}">${forum.kapitel.map(k => `<option${k === chosen ? ' selected' : ''}>${esc(k)}</option>`).join('')}</optgroup>`).join('\n');
  const note = row.zustand === 'entwurf' ? 'Der Entwurf läuft noch.'
    : row.entwurf && !draft ? ENTWURF_FEHLT[row.entwurf.status] ?? 'Ein Entwurf kam nicht zustande. Nach der Freigabe versucht der Worker es noch einmal.'
      : row.einwilligung ? '' : 'Ohne Einwilligung, die Frage war noch nicht bei Claude. Die Antwort entsteht nach der Freigabe.';
  const f = fehlerAmFeld(fehler, ['frage', 'kapitel', 'kurztitel', 'antwort', ...(row.treffer.length ? ['gesehen'] : [])]);
  return page({
    base,
    user,
    title: 'Neue Frage',
    body: `<p class="pfad"><a href="${base}mod/">Alle Fragen</a></p>
<h1>Neue Frage <span class="badge offen">nicht öffentlich</span></h1>
<p class="meta">${esc(row.tag)}${draft ? ` · ${esc(draft.modell)}` : ''}</p>
${note ? `<p class="meta">${esc(note)}</p>` : ''}
${row.kapitel ? `<p class="meta">Die Frage kam von der Kapitelseite „${esc(row.kapitel)}“. Vorgewählt, entscheiden Sie.</p>` : ''}
${f.oben}
<form method="post" class="formular">
<label for="frage">Frage</label>
${f.meldung('frage')}<textarea id="frage" name="frage" rows="4" required${f.attr('frage')}>${esc(frage)}</textarea>
<label for="kapitel">Kapitel</label>
${f.meldung('kapitel')}<select id="kapitel" name="kapitel" required${f.attr('kapitel')}><option value="">Bitte wählen</option>
${options}
</select>
${titleField(kurztitel, 'Bleibt das Feld leer, schlägt Claude nach der Freigabe einen vor; das kostet rund einen halben Cent, und er wartet dann unter „Kurztitel“.', f)}
${draft ? `<label for="antwort">Antwort</label>
${f.meldung('antwort')}<textarea id="antwort" name="antwort" rows="14" required${f.attr('antwort')}>${esc(antwort ?? draft.text)}</textarea>
<p class="meta">Markdown, Formeln mit $. Verweise wie [1] zeigen auf die Zitate unten.</p>` : ownAnswer(antwort, row.entwurf?.status === 'kein_beleg' ? 'Das Feld darf leer bleiben.' : 'Bleibt das Feld leer, schreibt Claude nach der Freigabe.', f)}
${row.treffer.length ? `<p class="fehler">Der Checker schlägt an: ${esc(row.treffer.join(', '))}. Personenbezogenes gehört vor der Freigabe aus dem Text.</p>
${f.meldung('gesehen')}<label class="haken"><input type="checkbox" name="gesehen" value="1"${f.attr('gesehen')}><span>Gelesen, der Text enthält nichts Personenbezogenes mehr.</span></label>` : ''}
<div class="knoepfe">
<button name="aktion" value="freigeben"${draft ? '' : ' class="haupt"'}>Freigeben</button>
${draft ? '<button name="aktion" value="pruefen" class="haupt">Freigeben und als geprüft markieren</button>' : ''}
</div>
<label for="grund">Grund einer Ablehnung, die fragende Person sieht ihn sieben Tage</label>
<select id="grund" name="grund">${Object.entries(GRUENDE).map(([key, text]) => `<option value="${key}">${esc(text)}</option>`).join('')}</select>
<div class="knoepfe"><button name="aktion" value="ablehnen" formnovalidate>Ablehnen und Text löschen</button></div>
</form>
${draft ? `<section><h2>Zitate</h2><p class="meta">Der Originaltext kommt aus dem Skript und lässt sich hier nicht ändern.</p><ol class="zitatliste">\n${quotesOf(draft.zitate)}\n</ol></section>` : ''}`,
  });
}

const number = n => n.toLocaleString('de-DE');
const dollars = n => `${n.toFixed(2).replace('.', ',')} $`;

/** `name` benennt die Tabelle für Vorleseprogramme; die Überschrift darüber deckt oft mehrere (research/2026-11-21-modern-web-guidance, HTML b9) */
function table(head, rows, name) {
  return `<div class="breit"><table class="zahlen" aria-label="${esc(name)}"><thead><tr>${head.map(h => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
<tbody>
${rows.map(row => `<tr>${row.map((cell, i) => (i ? `<td>${esc(cell)}</td>` : `<th scope="row">${esc(cell)}</th>`)).join('')}</tr>`).join('\n')}
</tbody></table></div>`;
}

const pairs = (rows, name) => table(['Was', 'Anzahl'], rows.map(([was, n]) => [was, number(n)]), name);

const ENTWURF = { ok: 'Antwort mit Zitat', teilantwort: 'davon Teilantwort', kein_beleg: 'Kein Beleg', verweigert: 'Modell lehnte ab', ohne_zitat: 'Ohne Zitat', abgeschnitten: 'Abgeschnitten', fehler: 'Fehler', deckel: 'Deckel erreicht' };

function gauge(label, value, max, text) {
  return `<p class="deckel"><label>${esc(label)}: ${esc(text)}<progress value="${Math.min(value, max)}" max="${max}">${esc(text)}</progress></label></p>`;
}

/** Nur Summen, nichts davon führt zu einer Person. Öffentlich ist das nicht, aber es gäbe auch nichts zu schützen außer den Kosten */
/** Plan D33. Ein Haken statt einer Rückfrage, wie beim Löschen: Die Seite kommt ohne Skript aus */
function previewSwitch(vorschau) {
  return `<section><h2>Vorschau</h2>
<p class="meta">${vorschau ? 'Die Site ist Vorschau: Banner auf jeder Seite, alles „noindex“, die Sitemap leer.' : 'Die Vorschau ist beendet: Geprüfte Fragen stehen im Index und in der Sitemap.'}</p>
<p class="meta">Der Schalter wirkt auf alles, was dieser Server schreibt: Startseite, Unterforen, Kapitel, Frageseiten und Sitemap. Über, Impressum, Datenschutz, Nutzungsbedingungen und die Fehlerseite kommen aus dem Bau und brauchen am selben Tag <code>node site/build.mjs … --release</code> und <code>site/deploy.sh</code>.</p>
<form method="post" class="formular">
<label class="haken"><input type="checkbox" name="bestaetigt" value="1" required><span>${vorschau ? 'Ja, die Site soll in Suchmaschinen erscheinen.' : 'Ja, zurück zur Vorschau.'}</span></label>
<div class="knoepfe"><button name="aktion" value="${vorschau ? 'vorschau_beenden' : 'vorschau_an'}">${vorschau ? 'Vorschau beenden' : 'Wieder Vorschau'}</button></div>
</form></section>`;
}

export function statsPage({ zahlen, fehler, user, base, vorschau = true, meldung = '' }) {
  const { deckel, forum, fragen } = zahlen;
  const best = forum.beste.map(q => `<li><a href="${base}mod/f/${esc(q.id)}/">${esc(q.text)}</a><p class="meta">${q.punkte} Punkte</p></li>`).join('\n');
  return page({
    base,
    user,
    title: 'Zahlen',
    body: `<p class="pfad"><a href="${base}mod/">Alle Fragen</a></p>
<h1>Zahlen</h1>
${meldung ? `<p class="gemeldet" role="status">${esc(meldung)}</p>` : ''}
<p class="meta">Tage in UTC. Das ist die Sicht dieser App: Sie kennt nur, was der Server ausgegeben hat. Die Rechnung steht in der Console von Anthropic. Seitenaufrufe zählt hier nichts.</p>
${fehler ? `<p class="fehler" role="alert">${esc(fehler)}</p>` : ''}
<section><h2>Claude</h2>
${gauge('Anfragen heute', deckel.tag.wert, deckel.tag.max, `${deckel.tag.wert} von ${deckel.tag.max}`)}
${gauge('Kurztitel heute', deckel.titel.wert, deckel.titel.max, `${deckel.titel.wert} von ${deckel.titel.max}`)}
${gauge('Kosten diesen Monat', deckel.monat.wert, deckel.monat.max, `${dollars(deckel.monat.wert)} von ${dollars(deckel.monat.max)}`)}
${zahlen.ohneAntwort.anfragen ? `<p class="hinweis-offen">Darin: ${number(zahlen.ohneAntwort.anfragen)} Anfragen ohne Antwort, gebucht mit dem schlimmsten Fall (${dollars(zahlen.ohneAntwort.dollar)}). Sie brachen ab oder liefen in die Zeit; was sie wirklich gekostet haben, zeigt die Console.</p>` : ''}
${table(['Zeitraum', 'Anfragen', 'Tokens rein', 'Tokens raus', 'Kosten', 'je Anfrage'], zahlen.zeitraeume.map(z => [z.name, number(z.anfragen), number(z.rein), number(z.raus), dollars(z.dollar), z.anfragen ? dollars(z.dollar / z.anfragen) : '–']), 'Anfragen an Claude je Zeitraum')}
${zahlen.modelle.length ? `<h3>Modelle diesen Monat</h3>\n${table(['Modell', 'Anfragen', 'Kosten'], zahlen.modelle.map(m => [m.modell, number(m.anfragen), dollars(m.dollar)]), 'Modelle diesen Monat')}` : ''}
<h3>Ergebnisse diesen Monat</h3>
${pairs(zahlen.entwuerfe.map(([art, n]) => [ENTWURF[art], n]), 'Ergebnisse diesen Monat')}
</section>
<section><h2>Forum heute</h2>
${pairs([['Sichtbare Fragen', forum.sichtbar], ['davon Beispielfragen', forum.beispiele], ['davon von außen', forum.vonAussen], ['Antwort geprüft', forum.geprueft], ['Antwort ungeprüft', forum.ungeprueft], ['Kein Beleg', forum.keinBeleg], ['Ohne Antwort', forum.ohneAntwort], ['Antwort der Moderation', forum.vonModeration], ['Warten auf Moderation', forum.offen], ['Abgegebene Stimmen', forum.stimmen], ['Summe der Punkte', forum.summe]], 'Forum heute')}
${best ? `<h3>Beste Fragen</h3>\n<ul class="fragen" role="list">\n${best}\n</ul>` : ''}
</section>
<section><h2>Fragen diesen Monat</h2>
${pairs([['Eingereicht', fragen.eingereicht], ['mit Einwilligung', fragen.einwilligung], ['vom Checker zurückgehalten', fragen.zurueckgehalten], ['vom Checker gesperrt', fragen.gesperrt], ['Freigegeben', fragen.freigegeben], ['Abgelehnt', fragen.abgelehnt], ['Selbst gelöscht', fragen.widerrufen], ['Von der Moderation endgültig gelöscht', fragen.geloescht], ['Antworten der Moderation', fragen.moderationsantworten], ['Ausgegebene Tokens', fragen.tokens], ['Falsche Kurscodes', fragen.falscheCodes], ['Gebremste Anfragen', fragen.gebremst]], 'Fragen diesen Monat')}
</section>
${zahlen.verlauf.length ? `<section><h2>Letzte 14 Tage</h2>
${table(['Tag', 'Fragen', 'Freigaben', 'Stimmen', 'Anfragen', 'Kosten'], zahlen.verlauf.map(d => [d.tag, number(d.fragen), number(d.freigegeben), number(d.stimmen), number(d.anfragen), dollars(d.dollar)]), 'Letzte 14 Tage')}
</section>` : ''}
${previewSwitch(vorschau)}`,
  });
}

export const errorPage = (base, status, text) => page({ base, title: String(status), body: `<h1>${status}</h1><p>${esc(text)}</p><p><a href="${base}mod/">Zur Übersicht</a></p>` });
