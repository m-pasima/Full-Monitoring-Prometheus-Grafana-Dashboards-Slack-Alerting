async function fetchJSON(url, opts) {
  const res = await fetch(url, opts);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const fmt = new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' });

async function refresh() {
  const data = await fetchJSON('/api/balance');
  document.getElementById('total-balance').textContent = fmt.format(data.total);
  const accounts = document.getElementById('accounts');
  accounts.innerHTML = '';
  const fromSel = document.getElementById('from');
  const toSel = document.getElementById('to');
  fromSel.innerHTML = '';
  toSel.innerHTML = '';
  data.accounts.forEach(a => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="name">${a.name}</div>
      <div class="balance" style="color:${a.color}">${fmt.format(a.balance)}</div>
      <div class="id">${a.id}</div>
    `;
    accounts.appendChild(card);
    const o1 = document.createElement('option'); o1.value = a.id; o1.textContent = `${a.name} (${a.id})`;
    const o2 = document.createElement('option'); o2.value = a.id; o2.textContent = `${a.name} (${a.id})`;
    fromSel.appendChild(o1); toSel.appendChild(o2);
  });

  const activityList = document.getElementById('activity-list');
  const txs = await fetchJSON('/api/transactions');
  activityList.innerHTML = '';
  txs.items.forEach(tx => {
    const amtSign = tx.from === fromSel.value ? '-' : '+';
    const row = document.createElement('div');
    row.className = 'tx';
    row.innerHTML = `
      <div class="id">${tx.id}</div>
      <div class="route">${tx.from} → ${tx.to}</div>
      <div class="amt ${amtSign === '-' ? 'neg' : 'pos'}">${amtSign}${fmt.format(tx.amount)}</div>
    `;
    activityList.appendChild(row);
  });
}

document.getElementById('transfer-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const from = document.getElementById('from').value;
  const to = document.getElementById('to').value;
  const amount = Number(document.getElementById('amount').value);
  const result = document.getElementById('result');
  if (!amount || from === to) {
    result.textContent = 'Check details and try again';
    return;
  }
  try {
    await fetchJSON('/api/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, amount })
    });
    result.textContent = 'Transfer completed';
    await refresh();
  } catch (e) {
    result.textContent = 'Transfer failed';
  }
});

refresh();

