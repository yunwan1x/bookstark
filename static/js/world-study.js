import {byId, tr, el, button, icon, read} from './world-ui.js';
import {createDesk} from './world-desk.js';

// The four objects on the landing stay in place. Study has 8 desks, Personal Room has 5, Town Hall has 3.
const objects = ['bookmarks','articles','notes','tasks'];
const tabGlyphs = { topics: 'layer-group', labels: 'tags' };
const personalIcons = { home: 'house', search: 'magnifying-glass', images: 'images', trash: 'trash-can', profile: 'sliders' };
const hallIcons = { 'admin-system': 'building-columns', 'admin-dashboard': 'chart-line', 'admin-market': 'store' };
export const shelves = ['books',...objects,'files','topics','labels'];
export const personalShelves = ['home','search','images','trash','profile'];
export const hallShelves = ['admin-system','admin-dashboard','admin-market'];
export const desks = [...shelves, ...personalShelves, ...hallShelves];
export function createStudy(places,enter,back,expandSearch) {
    const room=byId('study'), home=byId('studyHome'), tabs=byId('studyTabs'), personalTabs=byId('personalTabs'), hallTabs=byId('hallTabs'), root=byId('desk');
    const desk=createDesk({root,enter,back});
    const counts=new Map();
    let controller;
    for (const key of shelves) {
        const [name,short]=places[key];
        function choice(cls) {
            const b=button('',()=>enter(key),cls);
            b.dataset.shelf=key;
            b.setAttribute('aria-label',name);
            const obj=el('span','study-object'+(tabGlyphs[key]?' study-glyph':''));
            if(tabGlyphs[key])obj.append(icon(tabGlyphs[key]));
            b.append(obj);
            return b;
        }
        const tab=choice('study-tab');
        tab.append(el('span','',short));
        tabs.append(tab);
        if(!objects.includes(key))continue;
        const stand=choice('study-stand');
        const plate=el('span','study-brass'),total=el('small');
        counts.set(key,total);
        plate.append(el('b','',name),total);
        stand.append(plate);
        byId('studyItems').append(stand);
    }
    if (personalTabs) {
        const badge = el('span', 'personal-zone-badge');
        badge.append(icon('user-pen'), el('span', '', tr('个人室', 'Personal')));
        personalTabs.append(badge);
        for (const key of personalShelves) {
            const [name, short] = places[key];
            const b = button('', () => enter(key), 'personal-tab');
            b.dataset.shelf = key;
            b.setAttribute('aria-label', name);
            b.append(icon(personalIcons[key] || 'circle'), el('span', '', short));
            personalTabs.append(b);
        }
    }
    if (hallTabs && document.body.dataset.roomAdmin === 'true') {
        const badge = el('span', 'personal-zone-badge');
        badge.append(icon('landmark'), el('span', '', tr('市政厅', 'Town Hall')));
        hallTabs.append(badge);
        for (const key of hallShelves) {
            const [name, short] = places[key];
            const b = button('', () => enter(key), 'personal-tab');
            b.dataset.shelf = key;
            b.setAttribute('aria-label', name);
            b.append(icon(hallIcons[key] || 'circle'), el('span', '', short));
            hallTabs.append(b);
        }
    }
    async function updateCounts() {
        const {signal}=controller=new AbortController();
        try {
            const {sections,stats}=await read('/api/home?limit=5',signal);
            if(signal.aborted)return;
            for(const {key,total} of sections){
                if(!counts.has(key))continue;
                counts.get(key).textContent=key==='tasks' ?
                    tr(stats.pending_tasks+' 项待办',stats.pending_tasks+' open') :
                    tr('共 '+total+' '+({notes:'则',bookmarks:'个',articles:'篇'})[key],total+' total');
            }
        } catch {
            if(!signal.aborted)for(const badge of counts.values())badge.textContent='';
        }
    }
    const all=byId('deskControls');
    const showSearch=button('',expandSearch,'round','magnifying-glass');
    showSearch.title=tr('搜索全部内容','Search everything');
    showSearch.setAttribute('aria-label',showSearch.title);
    all.prepend(showSearch);
    return {
        ...desk,
        show(key,detail,arrival){
            controller?.abort();
            const inStudy = shelves.includes(key);
            const inPersonal = personalShelves.includes(key);
            const inHall = hallShelves.includes(key);
            const writing = inStudy || inPersonal || inHall;
            room.hidden = !writing && key !== 'study';
            home.hidden = key !== 'study';
            tabs.hidden = !inStudy;
            if (personalTabs) personalTabs.hidden = !inPersonal;
            if (hallTabs) hallTabs.hidden = !inHall;
            root.hidden = all.hidden = !writing;
            room.classList.toggle('arriving', arrival);
            room.classList.toggle('working', writing);
            if (key === 'study') updateCounts();
            const activeBar = inStudy ? tabs : (inPersonal ? personalTabs : (inHall ? hallTabs : null));
            if (activeBar) {
                for (const b of activeBar.querySelectorAll('[data-shelf]')) {
                    if (b.dataset.shelf === key) {
                        b.setAttribute('aria-current', 'page');
                        b.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
                    } else b.removeAttribute('aria-current');
                }
                byId('viewAll').title = places[key][0];
            }
            desk.show(writing ? key : '', detail);
        }
    };
}
