const $ = id => document.getElementById(id); let token = '';
const call = async (path, body) => {
  const r = await fetch('api/admin/' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const d = await r.json(); if (!r.ok) throw new Error(d.error); return d;
};
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
async function refresh() {
  const items = await call('reviews'); $('login').classList.add('hidden'); $('who').classList.remove('hidden');
  let waiting = items[0]?.waiting || 0;
  const status = () => { $('msg').textContent = waiting ? `${waiting} waiting` : 'Nothing waiting for review.'; }; status();
  $('list').replaceChildren(...items.map(i => {
    const card = el('div', null, 'feedback'), same = el('input'), regions = el('input'); same.type = regions.type = 'text';
    same.placeholder = 'Another word for… (type the existing answer)'; same.setAttribute('aria-label', 'Existing answer');
    regions.value = i.player_regions.join(', '); regions.setAttribute('aria-label', 'Region codes');
    const act = (label, decision, cls) => { const b = el('button', label, cls); b.onclick = async () => {
      try {
        await call('review', { id: i.id, decision, sameAs: same.value, regions: regions.value.split(/[\s,]+/).filter(Boolean), native: $('native').checked });
        const next = card.nextElementSibling; card.remove(); waiting--; status();
        if (!$('list').children.length && waiting) await refresh(); else next?.querySelector('button').focus();
      } catch (e) { $('msg').textContent = e.message; } }; return b; };
    const row = el('div', null, 'actions'); row.append(act('Yes, we say this', 'new'), act('Same as the word typed below', 'alias', 'quiet'), act('No', 'reject', 'quiet'));
    card.append(el('strong', i.raw), el('div', `${i.prompt.replace('{regions}', i.player_regions.join(', '))} · ${i.lang} · ${i.scope_key} · ${i.players ? i.players + ' player(s) typed this' : 'submitted by speakers on AsíHablamos'}${i.claims ? ` · ${i.claims} said it should count` : ''}`, 'common'), ...i.notes.map(n => el('div', `“${n}”`, 'common')), row, same, regions);
    return card;
  }));
}
$('login').onsubmit = async e => { e.preventDefault(); token = $('token').value; try { await refresh(); } catch { $('msg').textContent = 'Token not accepted.'; } };
if (location.hash.length > 1) { $('token').value = location.hash.slice(1); history.replaceState(null, '', location.pathname); $('login').requestSubmit(); }
