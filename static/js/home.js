(function () {
    'use strict';
    var modules = {
        notes: ['笔记', 'note-sticky', 'var(--color-primary)', '/notes'],
        articles: ['文章', 'file-lines', 'var(--color-success)', '/notes?tab=articles'],
        tasks: ['待办', 'list-check', 'var(--color-warning)', '/notes?tab=tasks'],
        books: ['书籍', 'book-open', 'var(--color-indigo)', '/books'],
        bookmarks: ['书签', 'link', 'var(--color-primary)', '/bookmarks'],
        topics: ['专题', 'layer-group', 'var(--color-primary)', '/topics'],
        shares: ['广场', 'users', 'var(--color-success)', '/shares']
    };
    var grid = document.getElementById('homeGrid');
    const shell = document.body.hasAttribute('data-home-shell');
    const home = shell ? document.body : grid.closest?.('[data-workspace-view="home"]') || document.body;
    let paused = false;
    function visible() {
        return !paused && !home.hidden && (shell || window.BookStarkNavigation?.active('home') !== false);
    }
    var status = document.getElementById('homeStatus');
    var retry = document.getElementById('homeRetry');
    var sections = [], sort = 'updated', sequence = 0, activeRequest;
    var activeFilter = 'notes';
    var english = document.documentElement.lang.indexOf('en') === 0;
    function lt(zh, en) { return english ? en : zh; }
    var moduleEnglish = {notes:'Notes',articles:'Articles',tasks:'Tasks',books:'Books',bookmarks:'Bookmarks',topics:'Topics',shares:'Community'};
    function moduleName(key) { return english ? moduleEnglish[key] : modules[key][0]; }
    function renderStats(stats) {
        document.querySelectorAll('[data-home-stat]').forEach(function(node) {
            var value = stats && stats[node.dataset.homeStat];
            const text = Number.isFinite(value) ? value.toLocaleString(english ? 'en-US' : 'zh-CN') : '—';
            if (node.textContent !== text) node.textContent = text;
        });
    }
    function renderFilters() {
        var box = document.getElementById('homeFilters');
        var scroll = box.parentElement.scrollLeft;
        var focused = box.contains(document.activeElement) ? document.activeElement.dataset.homeFilter : '';
        box.replaceChildren();
        if (!sections.some(function(s) { return s.key === activeFilter; }) && sections.length) activeFilter = sections[0].key;
        sections.forEach(function(section) {
            if (!modules[section.key]) return;
            var selectedFilter = activeFilter === section.key;
            var button = el('button','main-tab'+(selectedFilter?' active':''),moduleName(section.key));
            button.type = 'button'; button.dataset.homeFilter = section.key;
            button.setAttribute('aria-pressed',String(selectedFilter));
            button.onclick = function() {
                activeFilter = section.key;
                if (grid.getAttribute('aria-busy') === 'true' && !section.local) { renderFilters(); renderSkeleton(); }
                else render();
                box.querySelector('[data-home-filter="' + activeFilter + '"]').focus();
            };
            box.append(button);
        });
        box.parentElement.scrollLeft = scroll;
        if (focused) box.querySelector('[data-home-filter="' + focused + '"]')?.focus({preventScroll:true});
    }

    var now = new Date();
    function dateKey(date) { return date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0'); }
    function parseDate(value) { return new Date(value+'T12:00:00'); }
    var selected = '', limit = 10;
    var calendarMonth = new Date(now.getFullYear(),now.getMonth(),1), calendarView = 'day';
    var activityCounts = {}, activityState = 'loading', clearingRecent = false;
    var calendar = document.getElementById('homeCalendar');
    var calendarSidebar = document.getElementById('homeCalendarSidebar');
    var calendarDrawer = document.getElementById('homeCalendarDrawer');
    var calendarDrawerBody = document.getElementById('homeCalendarDrawerBody');
    var calendarToggle = document.getElementById('homeCalendarToggle');
    var activityRetry = document.getElementById('homeActivityRetry');
    var mobileCalendar = window.matchMedia('(max-width: 640px)');
    function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
    function safeThumbUrl(raw) {
        if (typeof raw !== 'string') return '';
        var s = raw.trim();
        if (!s || /[\s"'<>]/.test(s)) return '';
        if (s.startsWith('/upload-files/')) return (s.startsWith('//') || s.includes('..') || s.includes('\\')) ? '' : s;
        try {
            var u = new URL(s);
            if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) return u.href;
        } catch (_) {}
        return '';
    }
    function formatRowTitle(item) {
        var raw = typeof item.title === 'string' ? item.title.trim() : '';
        if (!raw) return item.image_count > 0 ? lt('图片笔记', 'Image note') : lt('未命名', 'Untitled');
        if (raw === '图片待办') return lt('图片待办', 'Image task');
        if (raw === '图片笔记') return lt('图片笔记', 'Image note');
        return raw;
    }
    function createRowLeading(item, iconClass, fallbackIconName, thumbClass) {
        var thumbUrl = safeThumbUrl(item.thumb);
        var fallback = function () {
            if (iconClass === 'home-recent-icon') {
                var wrap = el('span', 'home-recent-icon');
                var glyph = el('i', 'fa-solid fa-' + fallbackIconName);
                glyph.setAttribute('aria-hidden', 'true');
                wrap.append(glyph);
                return wrap;
            }
            var glyphOnly = el('i', 'fa-solid fa-' + fallbackIconName + ' home-row-icon');
            glyphOnly.setAttribute('aria-hidden', 'true');
            return glyphOnly;
        };
        if (!thumbUrl) return fallback();
        var img = el('img', thumbClass || 'home-row-thumb');
        img.referrerPolicy = 'no-referrer';
        img.src = thumbUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.onerror = function () { img.replaceWith(fallback()); };
        return img;
    }
    function moveCalendarToDate(value) {
        var date = parseDate(value);
        var month = new Date(date.getFullYear(), date.getMonth(), 1);
        if (month.getTime() === calendarMonth.getTime()) return false;
        calendarMonth = month;
        return true;
    }
    function selectCalendarDate(value) {
        if (calendarView === 'day' && moveCalendarToDate(value)) resetCalendarActivity();
        selected = value;
        if (calendarDrawer.open) calendarDrawer.close();
        syncDates();
        load();
    }
    function dateButton(date, other) {
        var value=dateKey(date), button=el('button','calendar-day'+(other?' other-month':'')+(value===dateKey(new Date())?' today':''));
        button.type='button';button.dataset.date=value;button.setAttribute('aria-pressed',String(value===selected));
        var count=Number(activityCounts[value])||0;
        var activityReady = activityState === 'ready';
        button.dataset.level=String(activityReady?(count===0?0:count===1?1:count<=3?2:count<=7?3:4):0);
        var known=activityReady&&(!other||Object.prototype.hasOwnProperty.call(activityCounts,value));
        var description=date.toLocaleDateString(english?'en-US':'zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'});
        if (known) description+=' · '+lt(count+' 条内容', count+' items');
        button.setAttribute('aria-label',description);button.title=description;
        button.append(el('span','calendar-day-num',String(date.getDate())));
        button.onclick=function(){selectCalendarDate(value);};return button;
    }
    function renderCalendar() {
        var activityReady = activityState === 'ready';
        document.getElementById('homeMonthTitle').textContent=calendarMonth.toLocaleDateString(english?'en-US':'zh-CN',calendarView==='month'?{year:'numeric'}:{year:'numeric',month:'long'});
        document.querySelectorAll('[data-home-view]').forEach(function(b){var active=b.dataset.homeView===calendarView;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
        document.getElementById('homeWeekdays').hidden=calendarView!=='day';
        var days=document.getElementById('homeCalendarDays'),focused=days.contains(document.activeElement)?document.activeElement.dataset.date:'';days.replaceChildren();
        days.dataset.view=calendarView;
        var first=new Date(calendarMonth), offset=(first.getDay()+6)%7;first.setDate(1-offset);
        var cells=Math.ceil((offset+new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+1,0).getDate())/7)*7;
        if(calendarView==='day'){
            for(var i=0;i<cells;i++){var d=new Date(first);d.setDate(first.getDate()+i);days.append(dateButton(d,d.getMonth()!==calendarMonth.getMonth()));}
        } else {
            var periods=[];
            for(var p=0;p<(calendarView==='month'?12:cells/7);p++){
                var start=calendarView==='month'?new Date(calendarMonth.getFullYear(),p,1):new Date(first);
                if(calendarView==='week')start.setDate(first.getDate()+p*7);
                var end=calendarView==='month'?new Date(calendarMonth.getFullYear(),p+1,0):new Date(start);
                if(calendarView==='week')end.setDate(start.getDate()+6);
                var count=0;
                for(var cursor=new Date(start);cursor<=end;cursor.setDate(cursor.getDate()+1))count+=Number(activityCounts[dateKey(cursor)])||0;
                periods.push({start:start,end:end,count:count});
            }
            var maximum=Math.max.apply(null,periods.map(function(p){return p.count;}));
            periods.forEach(function(period){
                var value=dateKey(period.end),startValue=dateKey(period.start),button=el('button','calendar-day home-calendar-period'+(dateKey(now)>=startValue&&dateKey(now)<=value?' today':''));
                button.type='button';button.dataset.date=value;button.dataset.periodStart=startValue;
                button.dataset.level=String(activityReady&&period.count?Math.max(1,Math.ceil(period.count/maximum*4)):0);
                button.setAttribute('aria-pressed',String(selected===value));
                var label=calendarView==='month'?period.start.toLocaleDateString(english?'en-US':'zh-CN',{month:'short'}):(period.start.getMonth()+1)+'/'+period.start.getDate()+' – '+(period.end.getMonth()+1)+'/'+period.end.getDate();
                var countLabel=activityReady?lt(period.count+' 条',period.count+' items'):'';
                button.title=startValue+' – '+value+(countLabel?' · '+countLabel:'')+' · '+lt('截至周期末','Through period end');
                button.setAttribute('aria-label',button.title);
                button.append(el('span','calendar-day-num',label));
                if (countLabel) button.append(el('span','home-calendar-count',countLabel));
                button.onclick=function(){selectCalendarDate(value);};days.append(button);
            });
        }
        calendar.setAttribute('aria-busy',String(activityState === 'loading'));
        activityRetry.hidden = activityState !== 'error';
        var periodName=calendarView==='week'?lt('当周','that week'):calendarView==='month'?lt('当月','that month'):lt('当日','that day');
        var activityHint=english?'Color shows items '+(sort==='created'?'created ':'last updated ')+periodName:'颜色表示'+periodName+(sort==='created'?'创建':'最近更新')+'的内容数';
        activityHint+=lt(' · 点击查看截至'+(calendarView==='day'?'该日':'周期末')+'的内容',' · Select to filter through period end');
        document.getElementById('homeActivityHint').textContent=activityState==='error'?lt('活动热力图加载失败。','Could not load the activity heatmap.'):activityHint;
        document.getElementById('homePrevMonth').setAttribute('aria-label',calendarView==='month'?lt('上一年','Previous year'):lt('上一月','Previous month'));
        document.getElementById('homeNextMonth').setAttribute('aria-label',calendarView==='month'?lt('下一年','Next year'):lt('下一月','Next month'));
        if(focused){var target=days.querySelector('[data-date="'+focused+'"]');if(target)target.focus({preventScroll:true});}
    }
    function syncDates() {
        var dateStatus=document.getElementById('homeSelectedDate');
        var dateLabel=selected?parseDate(selected).toLocaleDateString(english?'en-US':'zh-CN',{year:'numeric',month:'long',day:'numeric'}):'';
        dateStatus.textContent=selected?lt('截至 ','Through ')+dateLabel:'';
        dateStatus.parentElement.hidden=!selected;
        calendarToggle.dataset.filtered=String(Boolean(selected));
        renderCalendar();
    }
    function setCalendarLayout() {
        if (!visible()) return;
        if (mobileCalendar.matches) {
            if (calendar.parentElement !== calendarDrawerBody) calendarDrawerBody.append(calendar);
        } else {
            if (calendarDrawer.open) calendarDrawer.close();
            if (calendar.parentElement !== calendarSidebar) calendarSidebar.append(calendar);
        }
    }
    mobileCalendar.addEventListener('change',setCalendarLayout);
    setCalendarLayout();
    calendarToggle.onclick=function() {
        calendarDrawer.showModal();
        calendarToggle.setAttribute('aria-expanded','true');
        renderCalendar();
    };
    calendarDrawer.addEventListener('close',function() {
        if (calendarDrawer.open) return;
        calendarToggle.setAttribute('aria-expanded','false');
        if (!visible()) return;
        renderCalendar();
        if (mobileCalendar.matches) calendarToggle.focus({preventScroll:true});
    });
    document.getElementById('homeClearDate').onclick=function(){
        selected='';
        syncDates();
        var dateContext = mobileCalendar.matches ? calendarToggle : document.getElementById('homeSortToggle');
        dateContext.focus({preventScroll:true});
        load();
    };
    function resetCalendarActivity() {activityCounts={};activityState='loading';}
    function refreshCalendar() {resetCalendarActivity();renderCalendar();load(calendarDrawer.open);}
    activityRetry.onclick=refreshCalendar;
    document.querySelectorAll('[data-home-view]').forEach(function(b){b.onclick=function(){if(calendarView===b.dataset.homeView)return;calendarView=b.dataset.homeView;refreshCalendar();};});
    document.querySelectorAll('[data-home-current]').forEach(function(b){b.onclick=function(){var current=new Date();calendarMonth=new Date(current.getFullYear(),current.getMonth(),1);refreshCalendar();};});
    document.getElementById('homeLimit').onchange=function(){limit=Number(this.value);load();};
    [-1,1].forEach(function(delta){document.getElementById(delta<0?'homePrevMonth':'homeNextMonth').onclick=function(){if(calendarView==='month')calendarMonth.setFullYear(calendarMonth.getFullYear()+delta);else calendarMonth.setMonth(calendarMonth.getMonth()+delta);refreshCalendar();};});
    calendar.addEventListener('keydown',function(e){
        var button=e.target.closest('[data-date]');if(!button)return;
        if(calendarView!=='day'){
            var buttons=Array.from(document.querySelectorAll('#homeCalendarDays [data-date]')),columns=calendarView==='month'?3:2;
            var step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.key];
            if(step){e.preventDefault();var target=buttons[buttons.indexOf(button)+step];if(target)target.focus();}return;
        }
        var shift={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7}[e.key];
        if (!shift) return;
        e.preventDefault();
        var next=parseDate(button.dataset.date);
        next.setDate(next.getDate()+shift);
        var value=dateKey(next);
        if (!calendarDrawer.open) selectCalendarDate(value);
        else if (moveCalendarToDate(value)) refreshCalendar();
        var target=calendar.querySelector('[data-date="'+value+'"]');
        if (target) target.focus();
    });
    syncDates();
    let recentKey;
    function renderRecent(items, failed) {
        const key=JSON.stringify([items,!!failed]);
        if (recentKey===key) return;
        recentKey=key;
        var box=document.getElementById('homeRecentList');box.replaceChildren();
        document.getElementById('homeRecent').setAttribute('aria-busy','false');
        document.getElementById('homeRecentClear').hidden=!items.length;
        if(!items.length){box.append(el('p','home-empty',failed?lt('最近访问加载失败，请重试。','Could not load recent visits. Please retry.'):lt('还没有访问记录，打开笔记、文章或书籍后会显示在这里。','No visits yet. Open a note, article or book to get started.')));return;}
        var types={note:['note-sticky',lt('笔记','Note')],article:['file-lines',lt('文章','Article')],book:['book-open',lt('书籍','Book')],document:['file-lines',lt('章节','Chapter')]};
        items.forEach(function(item){
            if(!item.url||!item.url.startsWith('/')||item.url.startsWith('//'))return;
            var type=types[item.type]||types.article,link=el('a','home-row home-recent-row');link.href=item.url;
            var leading=createRowLeading(item,'home-recent-icon',type[0],'home-row-thumb');
            var copy=el('span','home-recent-copy');copy.append(el('strong','home-row-title',formatRowTitle(item)),el('span','home-date-hint',type[1]+(item.context?' · '+item.context:'')));
            var date=new Date(item.visited_at),time=el('time','',date.toLocaleString(english?'en-US':'zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}));time.dateTime=date.toISOString();
            link.append(leading,copy,time);box.append(link);
        });
    }
    document.getElementById('homeRecentClear').onclick=async function(){
        if(clearingRecent)return;
        if(!await BSDialog.confirm2(lt('清空当前账户在所有设备上的最近访问记录？不会删除任何内容。','Clear recent visits for this account on all devices? Your content will not be deleted.'))||!visible())return;
        clearingRecent=true;this.disabled=true;
        try{var response=await csrfFetch('/api/home/recent',{method:'DELETE',offlinePolicy:'reject',headers:{'X-BookStark-Offline-Member':String(owner)}}),data=await response.json();if(!response.ok||data.code!==0)throw new Error();renderRecent([]);await load();}
        catch(_){if(visible())BSDialog.toast(lt('清空失败，请重试。','Could not clear visits. Please retry.'),'error');}
        finally{clearingRecent=false;this.disabled=false;}
    };
    function appendCardHeader(card, sectionKey) {
        var m = modules[sectionKey];
        card.dataset.section = sectionKey;
        var head = el('div', 'home-card-head');
        var icon = el('span', 'home-card-icon'), glyph = el('i', 'fa-solid fa-' + m[1]);
        glyph.setAttribute('aria-hidden','true'); icon.append(glyph);
        var label = el('div'), title = el('h2', '', moduleName(sectionKey));
        title.id = 'home-title-' + sectionKey; card.setAttribute('aria-labelledby', title.id); label.append(title);
        var all = el('a', 'home-card-all', lt('查看全部 →','View all →'));
        all.href = m[3]; all.setAttribute('aria-label',lt('查看全部','View all ') + moduleName(sectionKey));
        head.append(icon,label,all); card.append(head);
    }
    function renderSkeleton() {
        grid.replaceChildren();
        var card = el('section','home-card home-loading-card');
        appendCardHeader(card, activeFilter);
        var lines = el('div'); lines.setAttribute('aria-hidden','true');
        for (var i = 0; i < Math.min(limit, 10); i++) lines.append(el('div','skeleton home-skeleton-line'));
        card.append(lines); grid.append(card);
    }
    function render(keepFilters) {
        if (!keepFilters) renderFilters();
        grid.replaceChildren();
        sections.forEach(function (s) {
            if (s.key !== activeFilter) return;
            var m = modules[s.key];
            if (!m) return;
            var card = el('section', 'home-card'); appendCardHeader(card, s.key);
            var list = el('ul', 'home-list'); list.id = 'home-list-' + s.key;
            s.items.forEach(function (item) {
                var li = el('li'); var a = el('a', 'home-row');
                if (typeof item.url !== 'string') return;
                if (s.key === 'bookmarks') {
                    // Bookmark destinations are external; reject executable URL schemes.
                    try {
                        var destination = new URL(item.url);
                        if (destination.protocol !== 'http:' && destination.protocol !== 'https:') return;
                    } catch (_) { return; }
                    a.target = '_blank'; a.rel = 'noopener noreferrer';
                } else if (!item.url.startsWith('/') || item.url.startsWith('//')) return;
                var displayTitle = formatRowTitle(item);
                a.href = item.url; a.title = displayTitle;
                a.append(createRowLeading(item, 'home-row-icon', m[1], 'home-row-thumb'), el('span','home-row-title',displayTitle));
                if (item.image_count > 1) a.append(el('span','home-badge home-badge-image', lt(item.image_count + ' 张', item.image_count + ' img')));
                if (item.badge) a.append(el('span','home-badge',({markdown:'MD',html:'HTML',blog:lt('文章 / 笔记','Article / Note'),book:lt('书籍','Book'),online:lt('在线','Online'),offline:lt('离线','Offline'),'加密':lt('加密','Protected'),'已完成':lt('已完成','Completed'),'待处理':lt('待处理','Pending')})[item.badge] || item.badge));
                var date = el('time','',item.date ? item.date.slice(5) : ''); date.dateTime = item.date; date.title = item.date; a.append(date); li.append(a); list.append(li);
            });
            card.append(list);
            if (!s.items.length) card.append(el('p','home-empty',s.local ? lt('当前没有可显示的记录','No records available here') : selected ? lt('截至所选日期没有记录','No records through the selected date') : lt('暂无记录','No records yet')));
            grid.append(card);
        });
        status.hidden = grid.childElementCount > 0;
        if (!grid.childElementCount) status.textContent = lt('暂无可用板块。','No sections available.');
    }
    function updateSections(next, background) {
        const current = rows => rows.find(s => s.key === activeFilter);
        const sameFilters = background && sections.length === next.length &&
            sections.every((section,i)=>section.key===next[i].key && !!section.local===!!next[i].local);
        const unchanged = sameFilters && JSON.stringify(current(sections)) === JSON.stringify(current(next));
        sections = next;
        if (unchanged) return;
        const focused = grid.contains(document.activeElement) && document.activeElement.href;
        render(sameFilters);
        if (focused) Array.from(grid.querySelectorAll('a')).find(link=>link.href===focused)?.focus({preventScroll:true});
    }
    let owner = Number(document.body.dataset.homeMember), source, locked = false;
    let projection = false, painting = 0, changeTimer;
    function lockHome() {
        if (locked) return;
        locked = true; sequence++; painting++;
        activeRequest?.abort();
        clearTimeout(changeTimer);
        grid.setAttribute('aria-busy','false');
        sections = []; source = null;
        const gate = (shell && document.getElementById('bs-shell-gate')) || el('a','home-button',lt('请重新登录','Sign in again'));
        if (gate.tagName === 'A') gate.href = '/login';
        home.replaceChildren(gate);
        home.style.removeProperty('visibility');
        home.dataset.localState = 'locked';
        if (visible()) document.body.removeAttribute('data-home-member');
    }
    function localMode(value) {
        projection = value;
        const recent = document.getElementById('homeRecent');
        recent.hidden = value;
        document.querySelector('.home-untagged').hidden = value || shell;
        document.querySelector('.home-calendar-legend').hidden = value;
        if (value) {
            recentKey=undefined;
            document.getElementById('homeRecentList').replaceChildren();
            recent.setAttribute('aria-busy','false');
            renderStats(null);
            activityCounts={}; activityState='unavailable';
            renderCalendar();
            document.getElementById('homeActivityHint').textContent=lt('选择日期筛选内容','Select a date to filter');
        }
    }
    async function paintLocal(ticket, preview, background) {
        if (locked || !visible() || ticket!==sequence) return false;
        if (!window.BookStarkHomeSource) {
            if (shell) lockHome();
            return false;
        }
        const turn=++painting;
        try {
            const session=source || await window.BookStarkHomeSource.bind(owner);
            const localSections=await session.sections({limit:limit,end:selected,sort:sort});
            if (ticket!==sequence || locked || turn!==painting) return false;
            if (preview) {
                if (background && !shell) {
                    // Offline edits in another view may have changed a prepared
                    // section. Keep the current tab and all server-only sections.
                    source=session;
                    updateSections(sections.map(s=>localSections.find(local=>local.key===s.key && local.prepared)||s),true);
                    return true;
                }
                // Keep the live tabs, statistics and loading state until the
                // summary arrives. Never flash a partial or empty local list.
                const ready=localSections.filter(s=>s.prepared && s.items.length);
                if (!ready.some(s=>s.key===activeFilter)) return false;
                if (!shell) {
                    source=session;
                    sections=Object.keys(modules).map(key=>ready.find(s=>s.key===key) || {key});
                    render();
                    return true;
                }
            }
            source=session;
            owner=session.member;
            document.body.dataset.homeMember=String(owner);
            if (!projection || !background) localMode(true);
            updateSections(localSections,background);
            grid.setAttribute('aria-busy','false');
            if (shell) document.body.dataset.localState='ready';
            return true;
        } catch(error) {
            if (turn===painting && ticket===sequence && (shell || source || error.message==='account-changed')) lockHome();
            return false;
        }
    }
    function changed() {
        if (!visible() || !projection || locked || document.hidden) return;
        clearTimeout(changeTimer);
        changeTimer=setTimeout(()=>{if (projection) paintLocal(sequence);},90);
    }
    window.addEventListener('bs:local-change',event=>{
        const state=event.detail?.state;
        if (state==='locked' || (state==='auth' && shell)) lockHome();
        else if (['updated','pending','account','synced','disabled'].includes(state)) changed();
    });
    window.addEventListener('bs:offline-items-change',changed);
    window.addEventListener('online',()=>{if (!locked && visible()) load(false,true);});
    window.addEventListener('offline',()=>{if (!locked && !projection) paintLocal(sequence);});
    function veil() {
        if (visible() && !locked && (source || shell)) {
            home.dataset.localState='loading';
            home.style.visibility='hidden';
        }
    }
    async function reveal() {
        if (!visible() || locked || document.hidden || !home.style.visibility) return;
        try {
            await source?.verify();
            if (!locked && projection) await paintLocal(sequence,false,true);
        } catch (_) { lockHome(); }
        home.style.removeProperty('visibility');
        if (!locked && source) home.dataset.localState='ready';
    }
    window.addEventListener('pagehide',veil);
    document.addEventListener('visibilitychange',()=>{if(document.hidden) veil(); else reveal();});
    async function requestSummary(ticket) {
        for (var attempt = 0; attempt < 2; attempt++) {
            var controller = new AbortController(); activeRequest = controller;
            // A cold browser may queue this behind fonts/common assets on slow links.
            var timeout = setTimeout(function () { controller.abort(); }, 60000);
            try {
                var query = new URLSearchParams({order:sort,end:selected,limit:String(limit),month:dateKey(calendarMonth).slice(0,7),view:calendarView});
                var response = await fetch('/api/home?' + query, {credentials:'same-origin',cache:'no-store',redirect:'error',
                    headers:{'X-BookStark-Offline-Member':String(owner)}, signal:controller.signal});
                if (response.status===401 || response.status===403) return {response:response};
                var data = await response.json();
                return {response:response,data:data};
            } catch (err) {
                // Only retry this read-only GET, once; never retry HTTP/business errors.
                if (ticket !== sequence || attempt || (err.name !== 'AbortError' && err.name !== 'TypeError')) throw err;
                if (locked || navigator.onLine===false) throw err;
            } finally { clearTimeout(timeout); }
        }
    }
    async function load(calendarOnly, background) {
        if (locked || !visible()) return;
        background = background === true && sections.length > 0 && grid.getAttribute('aria-busy') === 'false';
        // A calendar refresh can replace a pending summary only if it also fills the list.
        calendarOnly = calendarOnly === true && !projection && grid.getAttribute('aria-busy') !== 'true';
        var ticket = ++sequence;
        if (activeRequest) activeRequest.abort();
        if (!calendarOnly && !projection && !background) {
            status.hidden = false; status.textContent = lt('正在加载最近的记录…','Loading recent records…'); retry.hidden = true; grid.setAttribute('aria-busy','true');
            // Remove previous user's/stale records if authentication or loading fails.
            renderSkeleton();
        }
        // An anonymous shell needs a verified member before issuing a request.
        // Once bound, the API doesn't have to wait for the full local read.
        if (shell && !owner) {
            try {
                const session=await window.BookStarkHomeSource.bind(0);
                if (locked || ticket!==sequence) return;
                source=session;
                owner=session.member;
                document.body.dataset.homeMember=String(owner);
            } catch (_) {
                if (ticket===sequence) lockHome();
                return;
            }
        }
        if (background && navigator.onLine===false) {
            await paintLocal(ticket,!projection,true);
            return;
        }
        if (!background && (projection || navigator.onLine===false)) {
            await paintLocal(ticket);
            if (locked || ticket!==sequence || (projection && navigator.onLine===false)) return;
        } else if (!calendarOnly && !background) {
            paintLocal(ticket, true);
        }
        try {
            var result = await requestSummary(ticket);
            var response = result.response, data = result.data;
            if (ticket !== sequence) return;
            if (response.status===401 || response.status===403) {
                lockHome();
                if (!shell) window.location.replace('/login');
                return;
            }
            if (!response.ok || data?.code !== 0 || !Array.isArray(data.sections)) throw new Error('home request failed');
            if (data.member_id!==owner) { lockHome(); return; }
            if (source) await source.verify();
            if (ticket!==sequence || locked) return;
            clearTimeout(changeTimer);
            localMode(false);
            retry.hidden = true;
            const nextCounts=data.activity||{}, today=new Date();
            const redrawCalendar=!background || activityState!=='ready' ||
                dateKey(today)!==dateKey(now) || JSON.stringify(nextCounts)!==JSON.stringify(activityCounts);
            now=today;
            activityCounts=nextCounts;activityState='ready';
            if (redrawCalendar) renderCalendar();
            if (calendarOnly) return;
            renderStats(data.stats);
            renderRecent(Array.isArray(data.recent)?data.recent:[]);
            updateSections(data.sections,background);
            if (shell) document.body.dataset.localState='ready';
        } catch (err) {
            if (ticket !== sequence) return;
            if (err.message==='home-owner' || err.message==='account-changed') { lockHome(); return; }
            if (background) return;
            // A normal live page rejected by the API keeps its explicit error
            // and manual retry. A shell or an already mounted local summary
            // must not be replaced with an empty page by a late error.
            const unavailable = !response || (response.ok && !data);
            if (!calendarOnly && (projection || ((shell || unavailable) && await paintLocal(ticket)))) {
                if (!locked && ticket===sequence) {
                    retry.hidden = navigator.onLine===false;
                    window.BookStarkOfflineStatus?.cached?.();
                }
                return;
            }
            if (locked || ticket!==sequence) return;
            console.warn('Home load failed:',err);
            activityCounts={};activityState='error';renderCalendar();
            if (calendarOnly) return;
            grid.replaceChildren();
            renderStats(null); document.getElementById('homeFilters').replaceChildren();
            renderRecent([],true);
            sections = []; status.hidden = false; status.textContent = err.name === 'AbortError' ? lt('请求超时，请重试','Request timed out. Please retry.') : lt('首页加载失败，请检查网络后重试。','Could not load your home page. Check your connection and retry.'); retry.hidden = false;
        } finally {
            if (!calendarOnly && ticket===sequence) {
                painting++; // A late local read cannot undo a response or an explicit error.
                grid.setAttribute('aria-busy','false');
            }
        }
    }
    document.getElementById('homeSortToggle').onclick = function () {
        sort = sort === 'updated' ? 'created' : 'updated';
        var byCreation = sort === 'created';
        this.dataset.homeSort = sort;
        this.setAttribute('aria-pressed', String(byCreation));
        this.title = byCreation ? this.dataset.createdLabel : this.dataset.updatedLabel;
        this.querySelector('i').className = 'fa-solid ' + (byCreation ? 'fa-file-circle-plus' : 'fa-clock-rotate-left');
        document.getElementById('homeSortStatus').textContent = this.title;
        resetCalendarActivity();
        renderCalendar();
        load();
    };
    document.querySelectorAll('[data-home-dialog]').forEach(function (b) { b.onclick = function () {
        document.getElementById(b.dataset.homeDialog).showModal();
    }; });
    document.querySelectorAll('[data-home-close]').forEach(function (b) { b.onclick = function () { b.closest('dialog').close(); }; });
    document.querySelectorAll('.home-dialog').forEach(function (d) { d.addEventListener('click',function(e) { if (e.target === d) { var r=d.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close(); } }); });
    retry.onclick = load;
    window.addEventListener('bs:view-pause',event=>{
        if (event.detail?.view!=='home' || shell) return;
        paused=true;
        sequence++;painting++;
        activeRequest?.abort();
        clearTimeout(changeTimer);
        for (const id of ['homeCalendarDrawer','homeCreate']) {
            const dialog=document.getElementById(id);
            if (dialog?.open) dialog.close();
        }
    });
    window.addEventListener('bs:view-resume',event=>{
        if (event.detail?.view!=='home' || shell || locked) return;
        paused=false;
        setCalendarLayout();
    });
    window.addEventListener('bs:view-refresh',async event=>{
        if (event.detail?.view!=='home' || shell || locked || !visible()) return;
        const ticket=sequence;
        try { await source?.verify(); }
        catch (_) { if (ticket===sequence) lockHome(); return; }
        if (locked || !visible() || ticket!==sequence) return;
        home.style.removeProperty('visibility');
        if (home.dataset.localState==='loading') home.dataset.localState='ready';
        load(false,true);
    });
    window.addEventListener('pageshow',function(e) { if(e.persisted) reveal().then(()=>load()); });
    window.addEventListener('bookstark:assistant-created',load);
    if (shell && (owner!==0 || !['/','/home'].includes(location.pathname))) lockHome();
    else load();
})();
