import {tr, el, button, link, read, save, icon} from './world-ui.js';
import {action, tool, group, heading, field, labeled, feedback, problem, search, modal} from './world-desk-ui.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
function svgEl(tag, attrs = {}, text) {
    const n = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text !== undefined) n.textContent = text;
    return n;
}
function seal(glyph) {
    const s = el('span', 'th-seal');
    s.append(icon(glyph));
    return s;
}
function shortDate(raw) {
    if (!raw) return '—';
    if (typeof raw === 'number') {
        if (!raw) return '—';
        return new Date(raw * 1000).toLocaleString(document.documentElement.lang.startsWith('en') ? 'en-US' : 'zh-CN');
    }
    return String(raw).slice(0, 16).replace('T', ' ');
}
async function copyText(text) {
    try {
        if (window.BookStarkCopyText) { await window.BookStarkCopyText(text); return true; }
        await navigator.clipboard.writeText(text);
        return true;
    } catch { return false; }
}
async function rawJson(path, method = 'GET', body, signal) {
    const res = await window.csrfFetch(path, {
        method,
        cache: 'no-store',
        signal,
        offlinePolicy: 'reject',
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || data.error || `HTTP ${res.status}`);
    return data;
}

function makeSwitch(checked, onChange) {
    const inp = el('input');
    inp.type = 'checkbox';
    inp.checked = !!checked;
    if (onChange) inp.onchange = () => onChange(inp.checked);
    return { inp, node: group('label', 'pr-switch', inp, el('span')) };
}
function toggleRow(title, desc, checked, onChange) {
    const sw = makeSwitch(checked, onChange);
    return {
        inp: sw.inp,
        node: group('div', 'pr-toggle-row',
            group('div', '', el('strong', '', title), desc ? el('small', '', desc) : null),
            sw.node
        )
    };
}

/* ==================== 1. TOWN HALL: SYSTEM ADMIN (#admin-system) ==================== */
export function createAdminSystem({root}) {
    let activeTab = 'ai'; // members | comments | settings | news | ai | data
    let drawerOpen = false;
    let closeDrawer = null;

    return {
        escape() {
            if (drawerOpen && closeDrawer) { closeDrawer(); return true; }
            return false;
        },
        show({surface, signal, detail}) {
            if (detail?.tab) activeTab = detail.tab;
            surface.classList.add('box', 'kd-surface', 'pr-surface', 'th-surface');
            const compact = matchMedia('(max-width: 900px)');
            let cleanupTimer = null;
            signal.addEventListener('abort', () => clearInterval(cleanupTimer), { once: true });

            const titleNode = heading(tr('市政厅 · 系统管理', 'Town Hall · System'));
            titleNode.prepend(seal('building-columns'));
            titleNode.querySelector('small').textContent = tr('管理员权限', 'Admin');

            const statusBadge = group('span', 'pr-badge pr-b-gold', icon('circle-check'), el('span', '', tr('服务运行正常', 'Healthy')));
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), statusBadge);

            const mobileToggle = action('toggle-sys-rail', tr('管理模块', 'Modules'), () => setDrawer(!drawerOpen), 'secondary kd-mobile-toggle', 'bars');
            const mobileCurrent = el('span', 'kd-mobile-current');
            const mobileBar = group('div', 'kd-mobile-bar', mobileToggle, mobileCurrent);

            const backdrop = el('div', 'rail-backdrop');
            backdrop.onclick = () => setDrawer(false);
            const rail = el('aside', 'kd-rail');
            const railHead = group('div', 'rail-head', el('strong', '', tr('管理模块', 'Modules')), tool('close-sys', tr('关闭', 'Close'), 'xmark', () => setDrawer(false)));
            const railNav = el('div', 'kd-topic-list');
            rail.append(railHead, railNav);

            const detailPane = el('div', 'kd-detail');
            const body = group('div', 'kd-body pr-profile-body', backdrop, rail, detailPane);
            surface.replaceChildren(bar, mobileBar, body);

            function setDrawer(open) {
                drawerOpen = !!open && compact.matches;
                surface.classList.toggle('drawer-open', drawerOpen);
            }
            closeDrawer = () => setDrawer(false);

            const navSpecs = [
                { key: 'members', icon: 'users', label: tr('成员管理', 'Members'), grp: 'org' },
                { key: 'comments', icon: 'comments', label: tr('评论审核', 'Comments'), grp: 'org' },
                { key: 'settings', icon: 'sliders', label: tr('常规与邮件设置', 'General & Mail'), grp: 'core' },
                { key: 'news', icon: 'rss', label: tr('新闻源管理', 'News Sources'), grp: 'core' },
                { key: 'ai', icon: 'wand-magic-sparkles', label: tr('AI 助手配置', 'AI Assistant'), grp: 'core' },
                { key: 'data', icon: 'database', label: tr('数据与书签工具', 'Data & Tools'), grp: 'core' }
            ];
            const railCounts = {};

            function renderRail() {
                railNav.replaceChildren(el('div', 'pr-rail-sec', tr('组织与互动', 'Organization')));
                let addedCore = false;
                for (const s of navSpecs) {
                    if (s.grp === 'core' && !addedCore) {
                        railNav.append(el('div', 'pr-rail-sec', tr('核心配置', 'Configuration')));
                        addedCore = true;
                    }
                    const b = el('button', 'pr-rail-nav' + (activeTab === s.key ? ' on' : ''));
                    b.type = 'button';
                    b.dataset.sysTab = s.key;
                    b.append(icon(s.icon), el('span', '', s.label));
                    if (railCounts[s.key] != null) b.append(el('span', 'th-rail-cnt', String(railCounts[s.key])));
                    b.onclick = () => {
                        clearInterval(cleanupTimer);
                        activeTab = s.key;
                        setDrawer(false);
                        renderRail();
                        renderSection();
                    };
                    railNav.append(b);
                }
                const cur = navSpecs.find(s => s.key === activeTab) || navSpecs[0];
                mobileCurrent.textContent = tr('当前：', 'Module: ') + cur.label;
            }

            async function loadSettingsMap() {
                const res = await read('/api/admin/settings', signal);
                const map = {};
                for (const s of (res.data || [])) map[s.key] = s.value ?? '';
                return map;
            }

            function renderSection() {
                if (activeTab === 'members') return renderMembers();
                if (activeTab === 'comments') return renderComments();
                if (activeTab === 'settings') return renderSettings();
                if (activeTab === 'news') return renderNews();
                if (activeTab === 'ai') return renderAI();
                if (activeTab === 'data') return renderData();
            }

            /* --- 1.1 Members --- */
            async function renderMembers() {
                let page = 1, pendingOnly = false;
                const flt = { keyword: '' };
                const find = search('sys-members', tr('搜索成员账号…', 'Search account…'), flt, () => load(1));
                const pendBtn = action('pending-only', tr('仅看待审批', 'Pending only'), () => {
                    pendingOnly = !pendingOnly;
                    pendBtn.classList.toggle('on', pendingOnly);
                    load(1);
                }, 'secondary kd-sm-btn', 'clock');
                const listBox = el('div');
                listBox.style.display = 'flex'; listBox.style.flexDirection = 'column'; listBox.style.gap = '8px';
                const pager = el('div', 'pr-pager');

                detailPane.replaceChildren(
                    group('div', 'pr-card-head', el('h2', '', tr('成员审批与角色管理', 'Members & Roles')), group('div', 'kd-dossier-ops', find, pendBtn)),
                    listBox, pager
                );

                async function load(p) {
                    page = p;
                    listBox.replaceChildren(el('p', 'empty', tr('正在读取成员列表…', 'Loading members…')));
                    const q = new URLSearchParams({ page: String(p), pageSize: '20' });
                    if (flt.keyword.trim()) q.set('keyword', flt.keyword.trim());
                    if (pendingOnly) q.set('pending', '1');
                    try {
                        const res = await read('/api/admin/members?' + q, signal);
                        if (signal.aborted) return;
                        const rows = res.data || [];
                        railCounts.members = res.total || rows.length;
                        renderRail();
                        if (!rows.length) {
                            listBox.replaceChildren(el('p', 'kd-sec-empty', tr('没有符合条件的成员', 'No members found')));
                            pager.replaceChildren();
                            return;
                        }
                        listBox.replaceChildren(...rows.map(m => {
                            const isAdm = m.role === 0;
                            const av = el('span', 'th-avatar' + (isAdm ? ' admin' : ''), (m.account || '?')[0].toUpperCase());
                            const badges = group('div', 'pr-pills',
                                isAdm ? el('span', 'pr-badge pr-b-gold', tr('管理员', 'Admin')) : el('span', 'pr-badge pr-b-muted', tr('成员', 'Member')),
                                m.status === 1 ? el('span', 'pr-badge pr-b-ok', tr('正常', 'Active'))
                                    : m.status === 0 ? el('span', 'pr-badge pr-b-gold', tr('待审批', 'Pending'))
                                    : el('span', 'pr-badge pr-b-danger', tr('已拒绝', 'Rejected'))
                            );
                            const info = group('div', 'kd-res-info',
                                group('div', 'kd-dossier-title-row', el('b', '', m.account || ''), badges),
                                el('small', '', `${m.email || tr('未填邮箱', 'No email')} · ${tr('加入于 ', 'Joined ')}${shortDate(m.create_time).slice(0, 10)}`)
                            );
                            const ops = el('div', 'kd-dossier-ops');
                            if (m.status === 0) {
                                ops.append(
                                    action('approve-m', tr('通过', 'Approve'), async () => {
                                        await save(`/api/admin/members/${m.member_id}/approve`, {}, 'PUT');
                                        feedback(tr('已通过审批', 'Approved')); load(page);
                                    }, 'primary kd-sm-btn', 'check'),
                                    button(tr('拒绝', 'Reject'), async () => {
                                        await save(`/api/admin/members/${m.member_id}/reject`, {}, 'PUT');
                                        feedback(tr('已拒绝', 'Rejected')); load(page);
                                    }, 'pr-danger-btn')
                                );
                            } else if (m.status === 1) {
                                ops.append(
                                    action('role-m', isAdm ? tr('取消管理员', 'Demote') : tr('设为管理员', 'Make admin'), async () => {
                                        await save(`/api/admin/members/${m.member_id}/role`, { role: isAdm ? 1 : 0 }, 'PUT');
                                        feedback(tr('角色已更新', 'Role updated')); load(page);
                                    }, 'secondary kd-sm-btn', isAdm ? 'user' : 'shield-halved'),
                                    action('pwd-m', tr('重置密码', 'Reset pwd'), () => {
                                        const inp = field('password', tr('输入新密码（至少 6 位）', 'New password'), '', 'reset-pwd');
                                        modal(root, tr(`重置 ${m.account} 的密码`, `Reset password for ${m.account}`), [labeled(inp)], tr('确认重置', 'Reset'), async () => {
                                            if (inp.value.length < 6) throw new Error(tr('密码长度至少 6 位', 'Min 6 characters'));
                                            await save(`/api/admin/members/${m.member_id}/reset-password`, { new_password: inp.value }, 'PUT');
                                            feedback(tr('密码已重置', 'Password reset'));
                                        });
                                    }, 'secondary kd-sm-btn', 'key')
                                );
                            }
                            return group('div', 'th-member-row', av, info, ops);
                        }));
                        const tp = Math.max(1, res.total_pages || 1);
                        if (tp > 1) {
                            const prev = action('m-prev', tr('上一页', 'Prev'), () => load(page - 1), 'secondary kd-sm-btn');
                            const next = action('m-next', tr('下一页', 'Next'), () => load(page + 1), 'secondary kd-sm-btn');
                            prev.disabled = page <= 1; next.disabled = page >= tp;
                            pager.replaceChildren(prev, el('span', '', `${page} / ${tp}`), next);
                        } else pager.replaceChildren();
                    } catch { if (!signal.aborted) problem(listBox, () => load(p)); }
                }
                load(1);
            }

            /* --- 1.2 Comments --- */
            async function renderComments() {
                let page = 1;
                const flt = { keyword: '' };
                const selected = new Set();
                const find = search('sys-comments', tr('搜索评论内容或作者…', 'Search comments…'), flt, () => load(1));
                const batchDel = button(tr('批量物理删除', 'Delete selected'), () => confirmDel([...selected]), 'pr-danger-btn', 'trash-can');
                batchDel.disabled = true;
                const listBox = el('div');
                listBox.style.display = 'flex'; listBox.style.flexDirection = 'column'; listBox.style.gap = '8px';
                const pager = el('div', 'pr-pager');

                detailPane.replaceChildren(
                    group('div', 'pr-card-head', el('h2', '', tr('分享评论审核与清理', 'Share Comments')), group('div', 'kd-dossier-ops', find, batchDel)),
                    listBox, pager
                );

                function confirmDel(ids) {
                    if (!ids.length) return;
                    modal(root, tr('物理删除评论', 'Delete comments'), [
                        el('p', 'kd-picker-hint', tr(`确认永久删除选中的 ${ids.length} 条评论？此操作不可恢复。`, `Permanently delete ${ids.length} comment(s)?`))
                    ], tr('永久删除', 'Delete'), async () => {
                        await save('/api/admin/share-comments/delete', { comment_ids: ids }, 'POST');
                        ids.forEach(i => selected.delete(i));
                        feedback(tr('评论已删除', 'Comments deleted'));
                        load(page);
                    });
                }

                async function load(p) {
                    page = p;
                    listBox.replaceChildren(el('p', 'empty', tr('正在读取评论列表…', 'Loading comments…')));
                    const q = new URLSearchParams({ page: String(p), page_size: '20' });
                    if (flt.keyword.trim()) q.set('keyword', flt.keyword.trim());
                    try {
                        const res = await read('/api/admin/share-comments?' + q, signal);
                        if (signal.aborted) return;
                        const rows = res.data || [];
                        railCounts.comments = res.total || 0;
                        renderRail();
                        batchDel.disabled = selected.size === 0;
                        if (!rows.length) {
                            listBox.replaceChildren(el('p', 'kd-sec-empty', tr('暂无分享评论', 'No share comments')));
                            pager.replaceChildren();
                            return;
                        }
                        listBox.replaceChildren(...rows.map(c => {
                            const sel = selected.has(c.comment_id);
                            const chk = group('button', 'pr-chk' + (sel ? ' on' : ''), sel ? icon('check') : null);
                            chk.type = 'button';
                            chk.onclick = () => {
                                sel ? selected.delete(c.comment_id) : selected.add(c.comment_id);
                                batchDel.disabled = selected.size === 0;
                                load(page);
                            };
                            const del = tool('del-cmt', tr('删除评论', 'Delete'), 'trash-can', () => confirmDel([c.comment_id]));
                            del.classList.add('kd-danger-icon');
                            return group('div', 'pr-trash-row',
                                chk,
                                group('div', 'kd-res-info',
                                    group('div', 'kd-dossier-title-row',
                                        el('b', '', c.author_name || tr('匿名', 'Anonymous')),
                                        el('span', 'pr-badge ' + (c.status === 'deleted' ? 'pr-b-danger' : 'pr-b-teal'), c.status || 'active'),
                                        el('small', '', shortDate(c.create_time))
                                    ),
                                    el('small', '', c.content || '')
                                ),
                                del
                            );
                        }));
                        const tp = Math.max(1, res.total_pages || 1);
                        if (tp > 1) {
                            const prev = action('c-prev', tr('上一页', 'Prev'), () => load(page - 1), 'secondary kd-sm-btn');
                            const next = action('c-next', tr('下一页', 'Next'), () => load(page + 1), 'secondary kd-sm-btn');
                            prev.disabled = page <= 1; next.disabled = page >= tp;
                            pager.replaceChildren(prev, el('span', '', `${page} / ${tp}`), next);
                        } else pager.replaceChildren();
                    } catch { if (!signal.aborted) problem(listBox, () => load(p)); }
                }
                load(1);
            }

            /* --- 1.3 General & Mail Settings --- */
            async function renderSettings() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取系统设置…', 'Loading settings…')));
                try {
                    const [m, mailStat] = await Promise.all([
                        loadSettingsMap(),
                        read('/api/admin/mail/status', signal).catch(() => null)
                    ]);
                    if (signal.aborted) return;

                    const inviteSw = toggleRow(tr('注册邀请码', 'Require invite code'), tr('开启后新用户注册必须填写下方邀请码', 'New registrations require an invite code'), m.invite_code_enabled === '1');
                    const inviteInp = el('input'); inviteInp.value = m.invite_code || '';
                    const shareCmtSw = toggleRow(tr('允许公开分享评论', 'Enable share comments'), tr('开启后访客可在公开分享页面留言', 'Allow comments on public shares'), m.share_comments_enabled === '1');
                    const sessInp = el('input'); sessInp.type = 'number'; sessInp.value = m.login_session_days || '30';
                    const uploadMax = el('input'); uploadMax.type = 'number'; uploadMax.value = m.upload_max_size || '10';
                    const guestTheme = el('select');
                    for (const [v, l] of [['light','Light'],['nvidia','Nvidia'],['apple','Apple'],['glass','Glass'],['hud','HUD Dark'],['hud-light','HUD Light']]) guestTheme.append(new Option(l, v));
                    guestTheme.value = m.guest_default_theme || 'light';

                    const mailSw = toggleRow(tr('启用 SMTP 邮件服务', 'Enable SMTP Mail'), tr('用于任务提醒与密码重置邮件投递', 'Used for task reminders and password resets'), m.mail_enabled === '1');
                    const remSw = toggleRow(tr('允许任务定时邮件提醒', 'Task email reminders'), '', m.task_email_reminder_enabled === '1');
                    const pwdSw = toggleRow(tr('允许通过邮件重置密码', 'Email password reset'), '', m.password_reset_enabled === '1');
                    const smtpHost = el('input'); smtpHost.value = m.smtp_host || '';
                    const smtpPort = el('input'); smtpPort.value = m.smtp_port || '465';
                    const smtpUser = el('input'); smtpUser.value = m.smtp_username || '';
                    const smtpPass = el('input'); smtpPass.type = 'password'; smtpPass.placeholder = tr('留空则保持原密码不变', 'Leave blank to keep existing');
                    const mailFrom = el('input'); mailFrom.value = m.mail_from_address || '';
                    const mailUrl = el('input'); mailUrl.value = m.mail_public_url || '';

                    const testEmail = el('input'); testEmail.type = 'email'; testEmail.placeholder = tr('输入测试收件邮箱…', 'Test recipient email…');
                    const testBtn = action('test-smtp', tr('发送测试邮件', 'Send test'), async () => {
                        if (!testEmail.value.trim()) return feedback(tr('请填写收件邮箱', 'Enter an email'));
                        testBtn.disabled = true;
                        try {
                            await save('/api/admin/settings/mail/test', { email: testEmail.value.trim() }, 'POST');
                            feedback(tr('测试邮件已发送', 'Test email sent'));
                        } catch (e) { feedback(e.message || tr('发送失败', 'Failed')); }
                        finally { testBtn.disabled = false; }
                    }, 'secondary', 'paper-plane');

                    const saveBtn = button(tr('保存系统设置', 'Save settings'), async () => {
                        saveBtn.disabled = true;
                        const payload = {
                            invite_code_enabled: inviteSw.inp.checked ? '1' : '0',
                            invite_code: inviteInp.value.trim(),
                            share_comments_enabled: shareCmtSw.inp.checked ? '1' : '0',
                            login_session_days: sessInp.value.trim() || '30',
                            upload_max_size: uploadMax.value.trim() || '10',
                            guest_default_theme: guestTheme.value,
                            mail_enabled: mailSw.inp.checked ? '1' : '0',
                            task_email_reminder_enabled: remSw.inp.checked ? '1' : '0',
                            password_reset_enabled: pwdSw.inp.checked ? '1' : '0',
                            smtp_host: smtpHost.value.trim(),
                            smtp_port: smtpPort.value.trim(),
                            smtp_username: smtpUser.value.trim(),
                            mail_from_address: mailFrom.value.trim(),
                            mail_public_url: mailUrl.value.trim()
                        };
                        if (smtpPass.value) payload.smtp_password = smtpPass.value;
                        try {
                            await save('/api/admin/settings', payload, 'PUT');
                            smtpPass.value = '';
                            feedback(tr('系统设置已保存', 'Settings saved'));
                        } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                        finally { saveBtn.disabled = false; }
                    }, 'th-gold-btn', 'floppy-disk');

                    const ms = mailStat?.data?.summary;
                    const mailHint = ms ? tr(`邮件队列：待发 ${ms.pending || 0} · 已发 ${ms.sent || 0} · 失败 ${ms.failed || 0}`, `Queue: ${ms.pending || 0} pending · ${ms.sent || 0} sent · ${ms.failed || 0} failed`) : '';

                    const genCard = el('div', 'pr-card');
                    genCard.style.display = 'flex'; genCard.style.flexDirection = 'column'; genCard.style.gap = '11px';
                    genCard.append(
                        group('div', 'pr-card-head', el('h2', '', tr('站点常规与访问控制', 'General & Access')), saveBtn),
                        inviteSw.node,
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('邀请码', 'Invite code')), inviteInp),
                            group('div', 'pr-field', el('label', '', tr('登录会话有效期（天）', 'Session days')), sessInp),
                            group('div', 'pr-field', el('label', '', tr('访客默认 2D 主题', 'Guest theme')), guestTheme),
                            group('div', 'pr-field', el('label', '', tr('单图上传上限（MB）', 'Max image size (MB)')), uploadMax)
                        ),
                        shareCmtSw.node
                    );

                    const mailCard = el('div', 'pr-card');
                    mailCard.style.display = 'flex'; mailCard.style.flexDirection = 'column'; mailCard.style.gap = '11px';
                    mailCard.append(
                        group('div', 'pr-card-head', el('h2', '', tr('SMTP 邮件服务', 'SMTP Mail Service')), mailHint ? el('small', '', mailHint) : null),
                        mailSw.node, remSw.node, pwdSw.node,
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('SMTP 服务器', 'SMTP Host')), smtpHost),
                            group('div', 'pr-field', el('label', '', tr('端口', 'Port')), smtpPort),
                            group('div', 'pr-field', el('label', '', tr('用户名', 'Username')), smtpUser),
                            group('div', 'pr-field', el('label', '', tr('密码', 'Password')), smtpPass),
                            group('div', 'pr-field', el('label', '', tr('发件人地址', 'From address')), mailFrom),
                            group('div', 'pr-field', el('label', '', tr('站点公网 URL', 'Public URL')), mailUrl)
                        ),
                        group('div', 'kd-quick-bar', testEmail, testBtn)
                    );

                    detailPane.replaceChildren(genCard, mailCard);
                } catch { if (!signal.aborted) problem(detailPane, renderSettings); }
            }

            /* --- 1.4 News Sources --- */
            async function renderNews() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取新闻源状态…', 'Loading news sources…')));
                try {
                    const res = await read('/api/admin/news', signal);
                    if (signal.aborted) return;
                    const st = res.data || {};
                    const sources = st.sources || [];
                    railCounts.news = sources.length;
                    renderRail();

                    let statusFlt = 'all';
                    const flt = { keyword: '' };
                    const enabledCnt = sources.filter(s => s.enabled).length;
                    const errCnt = sources.filter(s => s.error).length;

                    const runJob = async (kind, sourceId = 0) => {
                        try {
                            await save('/api/admin/news/run', { kind, sourceId }, 'POST');
                            feedback(tr('后台抓取任务已启动', 'News job started'));
                            renderNews();
                        } catch (e) { feedback(e.message || tr('启动失败', 'Failed')); }
                    };

                    const syncBtn = action('news-sync', tr('同步订阅库', 'Sync repos'), () => runJob('sync'), 'secondary kd-sm-btn', 'arrows-rotate');
                    const fetchBtn = button(tr('立即抓取全部', 'Fetch all'), () => runJob('fetch'), 'th-gold-btn', 'bolt');
                    fetchBtn.style.height = '32px';

                    const find = search('sys-news', tr('筛选新闻源名称或域名…', 'Filter sources…'), flt, drawRows);
                    const pills = el('div', 'pr-pills');
                    const listWrap = el('div');
                    listWrap.style.display = 'flex'; listWrap.style.flexDirection = 'column'; listWrap.style.gap = '7px';

                    function drawPills() {
                        const specs = [
                            ['all', tr('全部', 'All'), sources.length],
                            ['enabled', tr('已启用', 'Enabled'), enabledCnt],
                            ['error', tr('异常', 'Error'), errCnt]
                        ];
                        pills.replaceChildren(...specs.map(([k, lbl, c]) => {
                            const b = el('button', 'pr-pill' + (statusFlt === k ? ' on' : ''));
                            b.type = 'button';
                            b.append(el('span', '', lbl), el('span', '', String(c)));
                            b.onclick = () => { statusFlt = k; drawPills(); drawRows(); };
                            return b;
                        }));
                    }

                    function drawRows() {
                        const kw = flt.keyword.trim().toLowerCase();
                        const rows = sources.filter(s => {
                            if (kw && !`${s.name} ${s.url}`.toLowerCase().includes(kw)) return false;
                            if (statusFlt === 'enabled' && !s.enabled) return false;
                            if (statusFlt === 'error' && !s.error) return false;
                            return true;
                        });
                        if (!rows.length) { listWrap.replaceChildren(el('p', 'kd-sec-empty', tr('没有匹配的新闻源', 'No matching sources'))); return; }
                        listWrap.replaceChildren(...rows.slice(0, 40).map(s => {
                            const sw = makeSwitch(s.enabled, async val => {
                                try {
                                    await save('/api/admin/news/sources', { ids: [s.id], enabled: val }, 'PATCH');
                                    s.enabled = val;
                                    feedback(val ? tr('已启用该源', 'Source enabled') : tr('已停用该源', 'Source disabled'));
                                } catch (e) { sw.inp.checked = !val; feedback(e.message || tr('更新失败', 'Update failed')); }
                            });
                            const retryBtn = action('retry-src', tr('重试', 'Retry'), () => runJob('fetch', s.id), 'secondary kd-sm-btn', 'rotate-right');
                            return group('div', 'pr-trash-row',
                                group('div', 'kd-res-info',
                                    group('div', 'kd-dossier-title-row',
                                        el('b', '', s.name || s.url),
                                        s.error ? el('span', 'pr-badge pr-b-danger', tr('异常', 'Error')) : el('span', 'pr-badge pr-b-teal', s.category || 'other')
                                    ),
                                    el('small', '', `${s.url || ''} · ${tr('最近成功：', 'Last OK: ')}${shortDate(s.lastSuccess)}`)
                                ),
                                sw.node,
                                retryBtn
                            );
                        }));
                    }

                    drawPills();
                    drawRows();
                    detailPane.replaceChildren(
                        group('div', 'pr-card-head',
                            el('h2', '', tr('新闻源管理', 'News Sources')),
                            group('div', 'kd-dossier-ops', syncBtn, fetchBtn)
                        ),
                        group('div', 'kd-dossier-ops', pills, el('span', 'kd-spacer'), find),
                        listWrap
                    );
                } catch { if (!signal.aborted) problem(detailPane, renderNews); }
            }

            /* --- 1.5 AI Assistant Config --- */
            async function renderAI() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取 AI 配置…', 'Loading AI settings…')));
                try {
                    const m = await loadSettingsMap();
                    if (signal.aborted) return;
                    let aiSub = 'base'; // base | prompts | usage

                    const subWrap = el('div', 'pr-pills');
                    const panelWrap = el('div');
                    panelWrap.style.display = 'flex'; panelWrap.style.flexDirection = 'column'; panelWrap.style.gap = '14px';

                    function drawSub() {
                        const specs = [
                            ['base', 'plug', tr('基础模型与连接', 'Model & Connection')],
                            ['prompts', 'message', tr('系统提示词', 'System Prompts')],
                            ['usage', 'bolt', tr('调用统计与配额', 'Usage Stats')]
                        ];
                        subWrap.replaceChildren(...specs.map(([k, ic, lbl]) => {
                            const b = el('button', 'pr-pill' + (aiSub === k ? ' on' : ''));
                            b.type = 'button';
                            b.append(icon(ic), el('span', '', lbl));
                            b.onclick = () => { aiSub = k; drawSub(); drawPanel(); };
                            return b;
                        }));
                    }

                    function drawPanel() {
                        if (aiSub === 'base') {
                            const enSw = toggleRow(tr('启用全站 AI 助手（含 3D 村庄小鸟信使）', 'Enable AI Assistant'), tr('关闭后隐藏 3D 信使并暂停所有 AI 总结与问答调用', 'Disables 3D courier and all AI completions'), m.ai_enabled === '1');
                            const provSel = el('select');
                            for (const [v, l] of [['openai', 'OpenAI 兼容'], ['anthropic', 'Anthropic Claude'], ['gemini', 'Google Gemini']]) provSel.append(new Option(l, v));
                            provSel.value = m.ai_provider || 'openai';
                            const urlInp = el('input'); urlInp.value = m.ai_base_url || '';
                            const modelInp = el('input'); modelInp.value = m.ai_model || '';
                            const keyInp = el('input'); keyInp.type = 'password'; keyInp.value = m.ai_api_key || '';
                            const tempInp = el('input'); tempInp.type = 'number'; tempInp.step = '0.1'; tempInp.value = m.ai_temperature || '0.7';
                            const maxTok = el('input'); maxTok.type = 'number'; maxTok.value = m.ai_max_tokens || '2048';
                            const testOut = el('div'); testOut.hidden = true;

                            const testBtn = action('ai-test', tr('测试连接', 'Test connection'), async () => {
                                testBtn.disabled = true;
                                testOut.hidden = false;
                                testOut.className = 'th-test-res';
                                testOut.textContent = tr('正在测试上游连通性…', 'Testing upstream connection…');
                                try {
                                    const r = await rawJson('/api/admin/settings/ai/test', 'POST', {
                                        provider: provSel.value, base_url: urlInp.value.trim(), api_key: keyInp.value, model: modelInp.value.trim()
                                    });
                                    testOut.className = 'th-test-res ' + (r.ok ? 'ok' : 'fail');
                                    testOut.textContent = (r.ok ? '✓ ' : '✗ ') + (r.message || (r.ok ? tr('连接成功', 'Connected') : tr('连接失败', 'Failed'))) + (r.latency_ms ? ` (${r.latency_ms}ms)` : '') + (r.sample ? ` · ${r.sample}` : '');
                                } catch (e) {
                                    testOut.className = 'th-test-res fail';
                                    testOut.textContent = '✗ ' + (e.message || tr('测试失败', 'Test failed'));
                                } finally { testBtn.disabled = false; }
                            }, 'secondary', 'vial');

                            const saveBtn = button(tr('保存 AI 配置', 'Save AI config'), async () => {
                                saveBtn.disabled = true;
                                try {
                                    const payload = {
                                        ai_enabled: enSw.inp.checked ? '1' : '0',
                                        ai_provider: provSel.value,
                                        ai_base_url: urlInp.value.trim(),
                                        ai_model: modelInp.value.trim(),
                                        ai_api_key: keyInp.value,
                                        ai_temperature: tempInp.value.trim(),
                                        ai_max_tokens: maxTok.value.trim()
                                    };
                                    await save('/api/admin/settings', payload, 'PUT');
                                    Object.assign(m, payload);
                                    feedback(tr('AI 配置已保存', 'AI settings saved'));
                                } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                                finally { saveBtn.disabled = false; }
                            }, 'th-gold-btn', 'floppy-disk');

                            const cfgCard = el('div', 'pr-card');
                            cfgCard.style.display = 'flex'; cfgCard.style.flexDirection = 'column'; cfgCard.style.gap = '12px';
                            cfgCard.append(
                                group('div', 'pr-card-head', el('h2', '', tr('AI 服务接入配置', 'AI Provider Settings')), el('span', 'pr-badge ' + (m.ai_enabled === '1' ? 'pr-b-ok' : 'pr-b-muted'), m.ai_enabled === '1' ? tr('已启用', 'Enabled') : tr('已停用', 'Disabled'))),
                                enSw.node,
                                group('div', 'pr-form-grid',
                                    group('div', 'pr-field', el('label', '', tr('接口协议', 'Provider')), provSel),
                                    group('div', 'pr-field', el('label', '', tr('默认对话模型', 'Model')), modelInp),
                                    group('div', 'pr-field', el('label', '', tr('API Base URL', 'Base URL')), urlInp),
                                    group('div', 'pr-field', el('label', '', 'API Key'), keyInp),
                                    group('div', 'pr-field', el('label', '', 'Temperature'), tempInp),
                                    group('div', 'pr-field', el('label', '', 'Max Tokens'), maxTok)
                                ),
                                testOut,
                                group('div', 'kd-dossier-ops', el('span', 'kd-spacer'), testBtn, saveBtn)
                            );

                            const reqN = Number(m.ai_total_requests) || 0;
                            const inN = Number(m.ai_total_prompt_tokens) || 0;
                            const outN = Number(m.ai_total_completion_tokens) || 0;
                            const statCard = group('div', 'pr-card',
                                group('div', 'pr-card-head', el('h2', '', tr('累计 AI 使用统计', 'AI Usage Summary')), el('small', '', tr('书房默认主题色', 'Study palette'))),
                                group('div', 'pr-kpi-row',
                                    group('div', 'pr-kpi', el('span', '', tr('累计请求数', 'Requests')), el('strong', '', reqN.toLocaleString())),
                                    group('div', 'pr-kpi', el('span', '', tr('累计输入 Token', 'Input tokens')), el('strong', '', inN.toLocaleString())),
                                    group('div', 'pr-kpi', el('span', '', tr('累计输出 Token', 'Output tokens')), el('strong', '', outN.toLocaleString())),
                                    group('div', 'pr-kpi', el('span', '', tr('单次均值', 'Avg / req')), el('strong', '', reqN ? Math.round((inN + outN) / reqN).toLocaleString() : '0'))
                                )
                            );
                            panelWrap.replaceChildren(cfgCard, statCard);
                            return;
                        }

                        if (aiSub === 'prompts') {
                            const fields = [
                                ['ai_system_prompt_md', tr('Markdown 文档助手提示词', 'Markdown System Prompt')],
                                ['ai_system_prompt_html', tr('HTML 工具生成提示词', 'HTML Tool System Prompt')],
                                ['ai_system_prompt_drawing', tr('手绘图表助手提示词', 'Drawing System Prompt')]
                            ];
                            const mapTa = {};
                            const card = el('div', 'pr-card');
                            card.style.display = 'flex'; card.style.flexDirection = 'column'; card.style.gap = '12px';
                            const saveBtn = button(tr('保存提示词', 'Save prompts'), async () => {
                                saveBtn.disabled = true;
                                try {
                                    const payload = {};
                                    for (const [k] of fields) payload[k] = mapTa[k].value;
                                    await save('/api/admin/settings', payload, 'PUT');
                                    Object.assign(m, payload);
                                    feedback(tr('提示词已保存', 'Prompts saved'));
                                } catch (e) { feedback(e.message || tr('保存失败', 'Failed')); }
                                finally { saveBtn.disabled = false; }
                            }, 'th-gold-btn', 'floppy-disk');
                            card.append(group('div', 'pr-card-head', el('h2', '', tr('系统提示词模板', 'System Prompts')), saveBtn));
                            for (const [k, lbl] of fields) {
                                const ta = el('textarea', 'th-textarea');
                                ta.value = m[k] || '';
                                mapTa[k] = ta;
                                const rst = action('rst-' + k, tr('恢复默认', 'Reset default'), async () => {
                                    const r = await save('/api/admin/settings/ai/reset', { key: k }, 'POST');
                                    if (typeof r?.value === 'string') { ta.value = r.value; m[k] = r.value; }
                                    feedback(tr('已恢复内置默认值', 'Reset to default'));
                                }, 'secondary kd-sm-btn', 'rotate-left');
                                card.append(group('div', 'pr-field', group('div', 'kd-dossier-ops', el('label', '', lbl), el('span', 'kd-spacer'), rst), ta));
                            }
                            panelWrap.replaceChildren(card);
                            return;
                        }

                        // Usage tab
                        const reqN = Number(m.ai_total_requests) || 0;
                        const inN = Number(m.ai_total_prompt_tokens) || 0;
                        const outN = Number(m.ai_total_completion_tokens) || 0;
                        const resetBtn = button(tr('清零使用统计', 'Reset counters'), () => {
                            modal(root, tr('清零 AI 统计', 'Reset AI usage'), [
                                el('p', 'kd-picker-hint', tr('确定将累计请求数和 Token 消耗清零吗？', 'Reset all AI request and token counters to 0?'))
                            ], tr('确认清零', 'Reset'), async () => {
                                const p = { ai_total_requests: '0', ai_total_prompt_tokens: '0', ai_total_completion_tokens: '0' };
                                await save('/api/admin/settings', p, 'PUT');
                                Object.assign(m, p);
                                feedback(tr('统计已清零', 'Counters reset'));
                                drawPanel();
                            });
                        }, 'pr-danger-btn', 'rotate-left');
                        const card = group('div', 'pr-card',
                            group('div', 'pr-card-head', el('h2', '', tr('累计 Token 与调用明细', 'Token Consumption')), resetBtn),
                            group('div', 'pr-kpi-row',
                                group('div', 'pr-kpi', el('span', '', tr('累计请求数', 'Requests')), el('strong', '', reqN.toLocaleString())),
                                group('div', 'pr-kpi', el('span', '', tr('输入 Token', 'Prompt')), el('strong', '', inN.toLocaleString())),
                                group('div', 'pr-kpi', el('span', '', tr('输出 Token', 'Completion')), el('strong', '', outN.toLocaleString())),
                                group('div', 'pr-kpi', el('span', '', tr('总消耗 Token', 'Total')), el('strong', '', (inN + outN).toLocaleString()))
                            )
                        );
                        panelWrap.replaceChildren(card);
                    }

                    drawSub();
                    drawPanel();
                    detailPane.replaceChildren(subWrap, panelWrap);
                } catch { if (!signal.aborted) problem(detailPane, renderAI); }
            }

            /* --- 1.6 Data & Bookmark Tools --- */
            async function renderData() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取数据工具…', 'Loading data tools…')));
                try {
                    const [memRes, clnRes] = await Promise.all([
                        read('/api/admin/members?page=1&pageSize=100', signal).catch(() => ({ data: [] })),
                        read('/api/admin/bookmarks/cleanup/status', signal).catch(() => ({ data: {} }))
                    ]);
                    if (signal.aborted) return;
                    const members = (memRes.data || []).filter(m => m.status === 1);

                    // Bookmark HTML import
                    const impSel = el('select');
                    for (const m of members) impSel.append(new Option(m.account, String(m.member_id)));
                    const fileInp = el('input'); fileInp.type = 'file'; fileInp.accept = '.html,.htm'; fileInp.hidden = true;
                    const impBtn = action('bm-imp', tr('选择浏览器书签 HTML 并导入', 'Choose bookmarks HTML & import'), () => fileInp.click(), 'primary', 'file-import');
                    fileInp.onchange = async () => {
                        const f = fileInp.files?.[0]; fileInp.value = '';
                        if (!f) return;
                        impBtn.disabled = true;
                        try {
                            const fd = new FormData();
                            fd.append('file', f);
                            if (impSel.value) fd.append('member_id', impSel.value);
                            const r = await window.csrfFetch('/api/admin/bookmarks/import', { method: 'POST', body: fd, offlinePolicy: 'reject' });
                            const d = await r.json();
                            if (!r.ok || d.code !== 0) throw new Error(d.message || tr('导入失败', 'Import failed'));
                            feedback(d.message || tr('书签导入完成', 'Bookmarks imported'));
                        } catch (e) { feedback(e.message || tr('导入失败', 'Import failed')); }
                        finally { impBtn.disabled = false; }
                    };
                    const impCard = el('div', 'pr-card');
                    impCard.style.display = 'flex'; impCard.style.flexDirection = 'column'; impCard.style.gap = '10px';
                    impCard.append(
                        group('div', 'pr-card-head', el('h2', '', tr('浏览器书签 HTML 批量导入', 'Import Browser Bookmarks HTML'))),
                        group('div', 'pr-form-grid', group('div', 'pr-field', el('label', '', tr('导入到成员账号', 'Target member')), impSel)),
                        group('div', 'kd-dossier-ops', impBtn, fileInp)
                    );

                    // Dead Bookmark Cleanup
                    const clnSel = el('select');
                    clnSel.append(new Option(tr('全部用户', 'All members'), '0'));
                    for (const m of members) clnSel.append(new Option(m.account, String(m.member_id)));
                    const timeoutInp = el('input'); timeoutInp.type = 'number'; timeoutInp.value = '10'; timeoutInp.min = '1'; timeoutInp.max = '30';
                    const concInp = el('input'); concInp.type = 'number'; concInp.value = '3'; concInp.min = '1'; concInp.max = '30';
                    const progBox = el('div'); progBox.hidden = true;
                    const progFill = el('div', 'th-progress-fill');
                    const progText = el('p', 'kd-picker-hint');
                    progBox.append(group('div', 'th-progress-track', progFill), progText);

                    const startBtn = button(tr('开始检测失效书签', 'Start cleanup scan'), async () => {
                        startBtn.disabled = true;
                        try {
                            await save('/api/admin/bookmarks/cleanup/start', {
                                member_id: parseInt(clnSel.value, 10) || 0,
                                timeout: parseInt(timeoutInp.value, 10) || 10,
                                concurrency: parseInt(concInp.value, 10) || 3
                            }, 'POST');
                            feedback(tr('失效书签检测已开始', 'Cleanup started'));
                            pollCleanup();
                        } catch (e) { feedback(e.message || tr('启动失败', 'Failed')); startBtn.disabled = false; }
                    }, 'pr-danger-btn', 'broom');
                    const cancelBtn = action('cln-cancel', tr('停止检测', 'Cancel'), async () => {
                        await save('/api/admin/bookmarks/cleanup/cancel', {}, 'POST').catch(() => {});
                        feedback(tr('已发送取消指令', 'Cancel requested'));
                    }, 'secondary kd-sm-btn', 'xmark');
                    cancelBtn.hidden = true;

                    function paintCleanup(st) {
                        if (!st) return;
                        const running = !!st.running;
                        startBtn.disabled = running;
                        cancelBtn.hidden = !running;
                        if (running || st.checked > 0) {
                            progBox.hidden = false;
                            const pct = st.total ? Math.min(100, Math.round((st.checked / st.total) * 100)) : 0;
                            progFill.style.width = pct + '%';
                            progText.textContent = tr(`进度 ${st.checked || 0} / ${st.total || 0}（${pct}%）· 发现失效 ${st.removed || st.dead || 0} 条`, `Checked ${st.checked || 0}/${st.total || 0} (${pct}%) · Dead ${st.removed || st.dead || 0}`);
                        }
                        if (!running) clearInterval(cleanupTimer);
                    }
                    function pollCleanup() {
                        clearInterval(cleanupTimer);
                        cleanupTimer = setInterval(async () => {
                            if (signal.aborted) { clearInterval(cleanupTimer); return; }
                            try {
                                const r = await read('/api/admin/bookmarks/cleanup/status', signal);
                                paintCleanup(r.data);
                            } catch { clearInterval(cleanupTimer); }
                        }, 2000);
                    }
                    paintCleanup(clnRes.data);
                    if (clnRes.data?.running) pollCleanup();

                    const clnCard = el('div', 'pr-card');
                    clnCard.style.display = 'flex'; clnCard.style.flexDirection = 'column'; clnCard.style.gap = '10px';
                    clnCard.append(
                        group('div', 'pr-card-head', el('h2', '', tr('失效书签自动巡检与清理', 'Dead Bookmark Cleanup'))),
                        el('p', 'kd-picker-hint', tr('并发探测书签连通性，将持续不可达的失效链接移入回收站，可随时中止。', 'Scans bookmark URLs and moves unreachable links to Trash.')),
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('检测范围', 'Scope')), clnSel),
                            group('div', 'pr-field', el('label', '', tr('单条超时（秒）', 'Timeout (s)')), timeoutInp),
                            group('div', 'pr-field', el('label', '', tr('并发数', 'Concurrency')), concInp)
                        ),
                        progBox,
                        group('div', 'kd-dossier-ops', startBtn, cancelBtn)
                    );

                    detailPane.replaceChildren(impCard, clnCard);
                } catch { if (!signal.aborted) problem(detailPane, renderData); }
            }

            renderRail();
            renderSection();
        }
    };
}

/* ==================== 2. TOWN HALL: DASHBOARD (#admin-dashboard) ==================== */
export function createAdminDashboard() {
    let range = '7d';

    return {
        show({surface, signal}) {
            surface.classList.add('box', 'kd-surface', 'pr-surface', 'th-surface');
            let logPage = 1;
            let rangeCtl = null;
            let logCtl = null;

            const titleNode = heading(tr('市政厅 · 数据看板', 'Town Hall · Analytics'));
            titleNode.prepend(seal('chart-line'));
            titleNode.querySelector('small').hidden = true;

            const rangePills = el('div', 'th-range-pills');
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), rangePills);

            const body = el('div', 'pr-body');
            const kpiRow = el('div', 'pr-kpi-row');
            const chartCard = el('div', 'pr-card');
            const logCard = el('div', 'pr-card');
            body.append(kpiRow, chartCard, logCard);
            surface.replaceChildren(bar, body);

            const ranges = [
                ['24h', tr('24小时', '24h')],
                ['7d', tr('近 7 天', '7d')],
                ['30d', tr('近 30 天', '30d')],
                ['90d', tr('近 90 天', '90d')]
            ];
            function renderRangePills() {
                rangePills.replaceChildren(...ranges.map(([k, lbl]) => {
                    const b = button(lbl, () => { range = k; renderRangePills(); loadStatsAndTrend(); }, range === k ? 'on' : '');
                    return b;
                }));
            }

            function renderSvgChart(points) {
                const head = group('div', 'pr-card-head th-chart-head',
                    el('h2', '', tr(`访问趋势（${ranges.find(r => r[0] === range)?.[1] || range}）`, `Visit Trend (${range})`)),
                    el('small', '', tr('深青实线：总访问量 PV · 暖金虚线：独立 IP', 'Teal solid: PV · Gold dashed: Unique IPs'))
                );
                if (!points.length) {
                    chartCard.replaceChildren(head, el('p', 'kd-sec-empty', tr('该时段暂无访问趋势数据', 'No trend data in this range')));
                    return;
                }
                const W = 920, H = 185, padL = 38, padR = 22, padT = 18, padB = 30;
                const plotW = W - padL - padR, plotH = H - padT - padB;
                const maxVal = Math.max(1, ...points.map(p => Math.max(Number(p.page_views) || 0, Number(p.unique_ips) || 0)));
                const xAt = i => points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
                const yAt = v => padT + plotH - ((Number(v) || 0) / maxVal) * plotH;

                const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'th-chart-svg', role: 'img', 'aria-label': tr('访问趋势图', 'Visit trend chart') });
                const defs = svgEl('defs');
                const grad = svgEl('linearGradient', { id: 'thAreaTeal', x1: '0', y1: '0', x2: '0', y2: '1' });
                grad.append(
                    svgEl('stop', { offset: '0%', 'stop-color': '#086459', 'stop-opacity': '0.28' }),
                    svgEl('stop', { offset: '100%', 'stop-color': '#086459', 'stop-opacity': '0.02' })
                );
                defs.append(grad);
                svg.append(defs);

                // Horizontal gridlines & Y ticks
                for (let g = 0; g <= 3; g++) {
                    const y = padT + (plotH / 3) * g;
                    const val = Math.round(maxVal * (1 - g / 3));
                    svg.append(svgEl('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: 'rgba(180,158,120,0.35)', 'stroke-dasharray': '4 4' }));
                    svg.append(svgEl('text', { x: padL - 6, y: y + 4, 'text-anchor': 'end', 'font-size': '10.5', fill: '#7c725c' }, String(val)));
                }

                const pvPts = points.map((p, i) => [xAt(i), yAt(p.page_views), p]);
                const uvPts = points.map((p, i) => [xAt(i), yAt(p.unique_ips), p]);
                const pvStr = pvPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
                const uvStr = uvPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

                const areaPath = `M${pvPts[0][0].toFixed(1)},${pvPts[0][1].toFixed(1)} ` +
                    pvPts.slice(1).map(([x, y]) => `L${x.toFixed(1)},${y.toFixed(1)}`).join(' ') +
                    ` L${pvPts[pvPts.length - 1][0].toFixed(1)},${padT + plotH} L${pvPts[0][0].toFixed(1)},${padT + plotH} Z`;
                svg.append(svgEl('path', { d: areaPath, fill: 'url(#thAreaTeal)' }));
                svg.append(svgEl('polyline', { fill: 'none', stroke: '#086459', 'stroke-width': '2.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', points: pvStr }));
                svg.append(svgEl('polyline', { fill: 'none', stroke: '#b87a14', 'stroke-width': '2', 'stroke-dasharray': '6 4', points: uvStr }));

                const step = Math.max(1, Math.ceil(points.length / 8));
                pvPts.forEach(([x, y, p], i) => {
                    if (points.length <= 24 || i % step === 0 || i === points.length - 1) {
                        const c = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: '4', fill: '#fffaf0', stroke: '#086459', 'stroke-width': '2.3' });
                        c.append(svgEl('title', {}, `${p.time}: PV ${p.page_views} / IP ${p.unique_ips}`));
                        svg.append(c);
                    }
                    if (i % step === 0 || i === points.length - 1) {
                        const lbl = String(p.time || '').slice(-5);
                        svg.append(svgEl('text', { x: x.toFixed(1), y: H - 8, 'text-anchor': 'middle', 'font-size': '11', fill: '#6f6856' }, lbl));
                    }
                });
                chartCard.replaceChildren(head, svg);
            }

            async function loadStatsAndTrend() {
                rangeCtl?.abort();
                const ctl = rangeCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                kpiRow.replaceChildren(el('p', 'empty', tr('正在统计访问数据…', 'Loading analytics…')));
                try {
                    const [stRes, trRes] = await Promise.all([
                        read(`/api/admin/dashboard/stats?range=${range}`, ctl.signal),
                        read(`/api/admin/dashboard/trend?range=${range}`, ctl.signal)
                    ]);
                    if (ctl.signal.aborted) return;
                    const st = stRes.data || {};
                    const pts = Array.isArray(trRes.data) ? trRes.data : [];
                    const totalPV = Number(st.total_visits) || 0;
                    const totalIP = Number(st.unique_ips) || 0;
                    const peakPV = pts.reduce((m, p) => Math.max(m, Number(p.page_views) || 0), 0);
                    const avgPV = pts.length ? Math.round(totalPV / pts.length) : 0;

                    kpiRow.replaceChildren(
                        group('div', 'pr-kpi', group('span', '', icon('eye'), el('span', '', tr('总访问量（PV）', 'Total Visits'))), el('strong', '', totalPV.toLocaleString())),
                        group('div', 'pr-kpi', group('span', '', icon('globe'), el('span', '', tr('独立访客（IP）', 'Unique IPs'))), el('strong', '', totalIP.toLocaleString())),
                        group('div', 'pr-kpi', group('span', '', icon('arrow-trend-up'), el('span', '', tr('峰值时段 PV', 'Peak PV'))), el('strong', '', peakPV.toLocaleString())),
                        group('div', 'pr-kpi', group('span', '', icon('gauge-high'), el('span', '', tr('时段均值', 'Avg / bucket'))), el('strong', '', avgPV.toLocaleString()))
                    );
                    renderSvgChart(pts);
                } catch { if (!ctl.signal.aborted) problem(chartCard, loadStatsAndTrend); }
            }

            async function loadLogs(p) {
                logCtl?.abort();
                const ctl = logCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                logPage = p;
                logCard.replaceChildren(group('div', 'pr-card-head', el('h2', '', tr('最近访问日志', 'Recent Access Logs'))), el('p', 'empty', tr('正在加载日志…', 'Loading logs…')));
                try {
                    const res = await read(`/api/admin/dashboard/logs?page=${p}&pageSize=15`, ctl.signal);
                    if (ctl.signal.aborted) return;
                    const logs = Array.isArray(res.data) ? res.data : [];
                    const tp = Math.max(1, Number(res.total_pages) || 1);
                    const head = group('div', 'pr-card-head', el('h2', '', tr('最近访问日志', 'Recent Access Logs')), el('small', '', tr(`第 ${p} / ${tp} 页 · 共 ${res.total || 0} 条`, `Page ${p}/${tp}`)));
                    if (!logs.length) { logCard.replaceChildren(head, el('p', 'kd-sec-empty', tr('暂无访问日志', 'No access logs'))); return; }

                    const tbl = el('table', 'th-tbl');
                    tbl.append(group('thead', '', group('tr', '',
                        el('th', '', tr('时间', 'Time')),
                        el('th', 'hide-mobile', tr('访问路径', 'Path')),
                        el('th', '', tr('来源 IP', 'IP')),
                        el('th', '', tr('身份', 'User'))
                    )));
                    const tb = el('tbody');
                    for (const l of logs) {
                        const ipLink = link(l.ip || '', `https://ipinfo.io/${encodeURIComponent(l.ip || '')}`, 'th-ip');
                        const badge = l.member_id > 0
                            ? group('span', 'pr-badge pr-b-teal', icon('user'), el('span', '', l.account || tr('用户', 'User')))
                            : el('span', 'pr-badge pr-b-muted', tr('访客', 'Guest'));
                        const pathTd = el('td', 'hide-mobile');
                        pathTd.append(el('code', '', l.path || ''));
                        tb.append(group('tr', '',
                            el('td', '', shortDate(l.visit_time).slice(5)),
                            pathTd,
                            group('td', '', ipLink),
                            group('td', '', badge)
                        ));
                    }
                    tbl.append(tb);

                    const pager = el('div', 'pr-pager');
                    if (tp > 1) {
                        const prev = action('log-prev', tr('上一页', 'Prev'), () => loadLogs(p - 1), 'secondary kd-sm-btn');
                        const next = action('log-next', tr('下一页', 'Next'), () => loadLogs(p + 1), 'secondary kd-sm-btn');
                        prev.disabled = p <= 1; next.disabled = p >= tp;
                        pager.replaceChildren(prev, el('span', '', `${p} / ${tp}`), next);
                    }
                    logCard.replaceChildren(head, tbl, pager);
                } catch { if (!ctl.signal.aborted) problem(logCard, () => loadLogs(p)); }
            }

            renderRangePills();
            loadStatsAndTrend();
            loadLogs(1);
        }
    };
}

/* ==================== 3. TOWN HALL: TOOL MARKET ADMIN (#admin-market) ==================== */
export function createAdminMarket() {
    return {
        show({surface, signal}) {
            surface.classList.add('box', 'kd-surface', 'pr-surface', 'th-surface');

            const titleNode = heading(tr('市政厅 · 工具市场管理', 'Town Hall · Tool Market'));
            titleNode.prepend(seal('store'));
            titleNode.querySelector('small').hidden = true;

            const openPub = link(tr('打开公开市场 ↗', 'Open marketplace ↗'), '/market', 'secondary kd-sm-btn');
            openPub.style.textDecoration = 'none';
            const topSave = button(tr('保存市场设置', 'Save settings'), () => doSave?.(), 'th-gold-btn', 'floppy-disk');
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), openPub, topSave);

            const body = el('div', 'pr-body');
            const grid = el('div', 'th-market-grid');
            const leftCard = el('div', 'pr-card');
            const rightCol = el('div');
            rightCol.style.display = 'flex'; rightCol.style.flexDirection = 'column'; rightCol.style.gap = '14px';
            const shareCard = el('div', 'pr-card');
            const revCard = el('div', 'pr-card');
            rightCol.append(shareCard, revCard);
            grid.append(leftCard, rightCol);
            body.append(grid);
            surface.replaceChildren(bar, body);

            let doSave = null;

            async function loadAll() {
                leftCard.replaceChildren(el('p', 'empty', tr('正在读取工具市场配置…', 'Loading marketplace settings…')));
                revCard.replaceChildren(el('p', 'empty', tr('正在读取审核队列…', 'Loading review queue…')));
                try {
                    const [p, rev] = await Promise.all([
                        rawJson('/api/tool-market/settings', 'GET', undefined, signal),
                        rawJson('/api/tool-market/reviews', 'GET', undefined, signal).catch(() => ({ items: [] }))
                    ]);
                    if (signal.aborted) return;

                    const enSw = toggleRow(tr('启用工具市场', 'Enable marketplace'), tr('关闭后将停止新安装，已安装的工具仍可正常运行', 'Disabling stops new installs; installed tools keep running'), !!p.enabled);
                    const nameInp = el('input'); nameInp.value = p.name || '';
                    const baseInp = el('input'); baseInp.type = 'url'; baseInp.value = (p.public_url || '').replace(/\/market$/, '');
                    const addrInp = el('input', 'pr-mono'); addrInp.readOnly = true; addrInp.value = p.public_url || '';
                    baseInp.oninput = () => {
                        try { addrInp.value = new URL(baseInp.value).origin + '/market'; } catch { addrInp.value = ''; }
                        renderSharing(addrInp.value);
                    };
                    const cpBtn = action('cp-mkt', tr('复制地址', 'Copy'), async () => {
                        if (await copyText(addrInp.value)) feedback(tr('市场地址已复制', 'Marketplace URL copied'));
                    }, 'secondary', 'copy');

                    const loginSw = toggleRow(tr('登录本市场后才可安装工具', 'Require sign-in to install'), tr('公开目录可浏览，下载安装包前校验登录态', 'Catalog is public; downloads require sign-in'), !!p.login_required);
                    const tcpSw = toggleRow(tr('允许此服务器代理工具 TCP 连接', 'Allow server TCP socket proxy'), tr('工具还需单独声明 TCP 能力权限', 'Tools must also declare TCP capability'), !!p.socket_proxy);
                    const memSw = toggleRow(tr('允许成员发布工具', 'Allow members to publish'), '', !!p.members_publish);
                    const revSw = toggleRow(tr('新工具发布前需管理员审核', 'Require admin review'), tr('成员提交的新版本将进入右侧审核队列', 'Submissions appear in the review queue'), !!p.review_required);
                    const origInp = el('input'); origInp.value = p.runtime_origin || ''; origInp.placeholder = 'https://{instance}.tools.example.com';

                    doSave = async () => {
                        topSave.disabled = true;
                        try {
                            await rawJson('/api/tool-market/settings', 'PUT', {
                                enabled: enSw.inp.checked,
                                name: nameInp.value.trim(),
                                public_url: addrInp.value.trim(),
                                login_required: loginSw.inp.checked,
                                members_publish: memSw.inp.checked,
                                review_required: revSw.inp.checked,
                                runtime_origin: origInp.value.trim(),
                                socket_proxy: tcpSw.inp.checked
                            });
                            feedback(tr('工具市场设置已保存', 'Marketplace settings saved'));
                        } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                        finally { topSave.disabled = false; }
                    };

                    leftCard.style.display = 'flex'; leftCard.style.flexDirection = 'column'; leftCard.style.gap = '11px';
                    leftCard.replaceChildren(
                        group('div', 'pr-card-head', el('h2', '', tr('市场信息与访问规则', 'Marketplace & Access')), el('span', 'pr-badge ' + (p.enabled ? 'pr-b-ok' : 'pr-b-muted'), p.enabled ? tr('市场已启用', 'Enabled') : tr('已关闭', 'Disabled'))),
                        enSw.node,
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('市场名称', 'Marketplace name')), nameInp),
                            group('div', 'pr-field', el('label', '', tr('对外访问地址', 'Public server URL')), baseInp)
                        ),
                        group('div', 'pr-field', el('label', '', tr('市场订阅地址（供客户端填写）', 'Marketplace subscription URL')), group('div', 'kd-quick-bar', addrInp, cpBtn)),
                        loginSw.node, tcpSw.node, memSw.node, revSw.node,
                        group('div', 'pr-field', el('label', '', tr('远端工具运行来源（可选）', 'Remote tool runtime origin (optional)')), origInp)
                    );

                    renderSharing(addrInp.value);
                    renderReviews(rev.items || []);
                } catch { if (!signal.aborted) problem(leftCard, loadAll); }
            }

            function renderSharing(addr) {
                const steps = el('ol', 'th-steps');
                for (const [n, txt] of [
                    ['1', tr('打开客户端「设置 → 工具市场」', 'Open client Settings → Marketplace')],
                    ['2', tr('粘贴上方市场地址并测试连接', 'Paste the URL above and test connection')],
                    ['3', tr('浏览工具目录，按权限登录并一键安装', 'Browse catalog, sign in if required, and install')]
                ]) steps.append(group('li', '', el('span', 'th-step-num', n), el('span', '', txt)));
                const box = el('div', 'pr-mono', addr || location.origin + '/market');
                box.style.padding = '8px 10px'; box.style.borderRadius = '8px'; box.style.background = '#105e5214'; box.style.color = '#0e4f45'; box.style.wordBreak = 'break-all';
                shareCard.replaceChildren(
                    group('div', 'pr-card-head', group('h3', '', icon('share-nodes'), el('span', '', tr('分享给客户端', 'Share with Clients')))),
                    box, steps
                );
            }

            function renderReviews(items) {
                const head = group('div', 'pr-card-head',
                    group('h3', '', icon('clipboard-check'), el('span', '', tr('发布审核队列', 'Publication Reviews'))),
                    el('span', 'pr-badge ' + (items.length ? 'pr-b-gold' : 'pr-b-muted'), items.length ? tr(`${items.length} 条待审`, `${items.length} pending`) : tr('无待审', 'Empty'))
                );
                if (!items.length) {
                    revCard.replaceChildren(head, el('p', 'kd-sec-empty', tr('暂无待审核的工具发布申请', 'No tools awaiting review')));
                    return;
                }
                const list = el('div');
                list.style.display = 'flex'; list.style.flexDirection = 'column'; list.style.gap = '9px';
                for (const x of items) {
                    const decide = async approve => {
                        try {
                            await rawJson('/api/tool-market/reviews', 'POST', { revision: x.revision, approve });
                            feedback(approve ? tr('已审核通过', 'Approved') : tr('已拒绝发布', 'Rejected'));
                            const fresh = await rawJson('/api/tool-market/reviews', 'GET', undefined, signal);
                            renderReviews(fresh.items || []);
                        } catch (e) { feedback(e.message || tr('操作失败', 'Action failed')); }
                    };
                    list.append(group('div', 'th-review-card',
                        group('div', 'kd-dossier-ops', el('strong', '', x.title || ''), el('span', 'kd-spacer'), el('span', 'pr-badge pr-b-teal', 'v' + (x.version || ''))),
                        el('small', 'kd-picker-hint', `${tr('提交者：', 'Author: ')}${x.author || ''}`),
                        group('div', 'kd-dossier-ops',
                            action('rev-ok', tr('审核通过', 'Approve'), () => decide(true), 'primary kd-sm-btn', 'check'),
                            action('rev-no', tr('拒绝', 'Reject'), () => decide(false), 'secondary kd-sm-btn')
                        )
                    ));
                }
                revCard.replaceChildren(head, list);
            }

            loadAll();
        }
    };
}
