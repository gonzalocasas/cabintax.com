export function setupComparison() {
  const filters = document.querySelector<HTMLElement>('#filters');
  if (filters) {
    const search = document.querySelector<HTMLInputElement>('#airline-search')!;
    const allowance = document.querySelector<HTMLSelectElement>('#allowance')!;
    const order = document.querySelector<HTMLSelectElement>('#order')!;
    const matches = document.querySelector<HTMLElement>('#matches')!;
    const list = document.querySelector('#carriers')!;
    const rows = Array.from(list.querySelectorAll('li'));
    const normalize = (name: string) => name.toLowerCase().replaceAll('ø', 'o');

    function filter() {
      const query = normalize(search.value.trim());
      let count = 0;
      for (const row of rows) {
        row.hidden = !normalize(row.dataset.name!).includes(query)
          || Boolean(allowance.value && allowance.value !== row.dataset.allowance);
        if (!row.hidden) count++;
      }
      matches.textContent = count ? count + (count === 1 ? ' airline' : ' airlines') : 'No matching airlines';
    }

    function sort() {
      const direction = { high: -1, low: 1, name: 0 }[order.value] ?? -1;
      rows.sort((a, b) => direction * (Number(a.dataset.score) - Number(b.dataset.score))
        || a.dataset.name!.localeCompare(b.dataset.name!, 'en'));
      list.append(...rows);
    }

    function openLinkedAirline() {
      const detail = rows.map(row => row.querySelector('details')!)
        .find(item => '#' + encodeURIComponent(item.id) === location.hash);
      if (!detail) return;
      if (detail.closest('li')?.hidden) {
        search.value = '';
        allowance.value = '';
        filter();
      }
      detail.open = true;
      detail.scrollIntoView();
    }

    filters.hidden = false;
    search.addEventListener('input', filter);
    allowance.addEventListener('change', filter);
    order.addEventListener('change', sort);
    window.addEventListener('hashchange', openLinkedAirline);
    sort();
    filter();
    openLinkedAirline();
  }
}
