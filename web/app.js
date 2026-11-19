const list = document.getElementById('toilets');

function el(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function load() {
  try {
    const res = await fetch('/api/toilets');
    if (!res.ok) throw new Error(String(res.status));
    const { toilets } = await res.json();
    list.replaceChildren(...toilets.map((t) => {
      const li = document.createElement('li');
      const left = document.createElement('div');
      left.append(el('div', t.name));
      if (t.open_reports > 0) left.append(el('div', `${t.open_reports} offene Meldung(en)`, 'meta'));
      const open = t.status === 'open';
      li.append(left, el('span', open ? 'geöffnet' : 'geschlossen', `badge ${open ? 'open' : 'closed'}`));
      return li;
    }));
  } catch {
    list.replaceChildren(el('li', 'Konnte die Toiletten nicht laden.'));
  }
}

load();
setInterval(load, 30000);
