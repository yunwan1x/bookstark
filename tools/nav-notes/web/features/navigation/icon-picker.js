import { $ } from '../../ui/dom.js';
import { FA_ICONS, faMarkup, frequentIcons } from '../../platform/icons.js';
import { brandNames, brandMarkup } from '../../platform/brands.js';

const colors = brandNames.map(name => ({id:'brand-'+name,name,family:'color',kw:name}));
const catalog = [...colors,...frequentIcons,...FA_ICONS.filter(icon => !frequentIcons.includes(icon))];
const pageSize = 72;
const labels = {solid:'实心', regular:'常规', brands:'品牌', color:'彩色'};

export function iconPicker(select) {
  const grid = $('linkIconGrid'), search = $('iconSearchInput');
  const filters = $('iconFilters');
  let family, results, page, selected;
  function draw() {
    const pages = Math.ceil(results.length/pageSize);
    const start = page*pageSize;
    const items = results.slice(start,start+pageSize);
    const auto = !page && family==='all' && !search.value.trim();
    grid.innerHTML = (auto ? '<button type="button" class="icon-choice is-auto-chip" data-pick-icon="" title="按域名匹配">自动</button>' : '') +
      items.map(({id,name,family}) => {
        const color = family === 'color';
        const title = labels[family]+' · '+name;
        return `<button type="button" class="icon-choice${color?' brand-choice':''}" data-pick-icon="${id}"
          title="${title}" aria-label="${title}">${color ? brandMarkup(name) : faMarkup(id)}</button>`;
      }).join('');
    grid.scrollTop = 0;
    $('iconCount').textContent = pages ? results.length+' 个 · '+(page+1)+' / '+pages : '没有匹配的图标';
    $('prevIcons').disabled = !page;
    $('nextIcons').disabled = page+1 >= pages;
    $('randomIconBtn').disabled = !results.length;
    for (const button of filters.children)
      button.setAttribute('aria-pressed',String(button.dataset.family===family));
    highlight();
  }
  function highlight() {
    for (const button of grid.children) {
      const active = button.dataset.pickIcon === selected;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
  }
  function filter() {
    const q = search.value.toLowerCase().trim().replace(/^fa-/,'').replaceAll(' ','-');
    results = catalog.filter(icon => (family==='all' || icon.family===family) &&
      (icon.kw.includes(q) || icon.kw.includes(q.replaceAll('-',' '))));
    page = 0;
    draw();
  }
  filters.onclick = e => {
    if (!e.target.dataset.family) return;
    family = e.target.dataset.family;
    filter();
  };
  search.oninput = filter;
  $('prevIcons').onclick = () => { page--; draw(); };
  $('nextIcons').onclick = () => { page++; draw(); };
  grid.onclick = e => {
    const button = e.target.closest('[data-pick-icon]');
    if (button) select(button.dataset.pickIcon);
  };
  $('randomIconBtn').onclick = () => {
    const pool = results.filter(icon => icon.id!==selected);
    if (pool.length) select(pool[Math.floor(Math.random()*pool.length)].id);
  };
  $("iconOptions").addEventListener('toggle', () => {
    if ($('iconOptions').open) reveal();
  });
  function reveal() {
    const active = grid.querySelector('.active');
    if (active && grid.clientHeight) grid.scrollTop = Math.max(0,active.offsetTop-grid.clientHeight/2);
  }
  return {
    reset() {
      family = 'all';
      search.value = '';
      selected = undefined;
      filter();
    },
    update(id,brand) {
      const next = brand ? colors.find(icon => brandMarkup(icon.name)===brand)?.id : id;
      if (next === selected) return;
      selected = next;
      const index = results.findIndex(icon => icon.id===selected);
      if (index>=0 && Math.floor(index/pageSize)!==page) {
        page = Math.floor(index/pageSize);
        draw();
      } else highlight();
      reveal();
    },
  };
}
