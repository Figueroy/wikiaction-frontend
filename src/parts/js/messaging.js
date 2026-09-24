
function msgStartConvPolling() {
    msgStopConvPolling();
    msgConvPollTimer = setInterval(msgLoadConversations, 5000);
}
function msgStopConvPolling() {
    if (msgConvPollTimer) { clearInterval(msgConvPollTimer); msgConvPollTimer = null; }
}

async function msgLoadConversations() {
    try {
        const token = localStorage.getItem('wikiaction_token');
        if (!token) return;
        const res = await fetch(API + '/message/conversations', { headers: { 'Authorization': 'Bearer ' + token } });
        if (!res.ok) return;
        const data = await res.json();
        const convs = data.conversations || [];
        const list = document.getElementById('msg-conversations-list');

        // Update total unread badge
        let totalUnread = 0;
        convs.forEach(c => totalUnread += c.unreadCount);
        const badge = document.getElementById('msg-unread-total');
        if (totalUnread > 0) {
            badge.textContent = totalUnread;
            badge.style.display = 'inline';
        } else {
            badge.style.display = 'none';
        }

        if (convs.length === 0) {
            list.innerHTML = '<div class="msg-empty">' + t('messages.no-conversations') + '</div>';
            return;
        }

        window._convContexts = {};
        convs.forEach(c => { window._convContexts[c.partnerId] = c.context || ""; });
        list.innerHTML = convs.map(c => {
            const initial = c.partnerName.charAt(0).toUpperCase();
            const time = new Date(c.lastMessageAt).toLocaleDateString(undefined, { day:'numeric', month:'short' });
            const unread = c.unreadCount > 0 ? '<span class="msg-unread-badge">' + c.unreadCount + '</span>' : '';
            return '<div class="msg-conv-item" onclick="msgOpenChat(' + c.partnerId + ',\'' + c.partnerName.replace(/'/g, "\\'") + '\',\'' + (c.context || '').replace(/'/g, "\\'") + '\')">' +
                '<div class="msg-conv-avatar">' + initial + '</div>' +
                '<div class="msg-conv-info">' +
                    '<div class="msg-conv-name">' + c.partnerName + (c.credibilityScore ? ' <span style="font-size:0.72rem;color:var(--gold-dark);opacity:0.85">⭐ ' + Math.round(c.credibilityScore * 100) + '%</span>' : '') + '</div>' +
                    (c.context ? '<div class="msg-conv-context" style="font-size:0.75rem;color:var(--gold-dark);margin-top:2px;line-height:1.3">' + c.context + '</div>' : '') +
                    '<div class="msg-conv-last">' + c.lastMessage.substring(0, 60) + '</div>' +
                '</div>' +
                '<div class="msg-conv-meta">' +
                    '<div class="msg-conv-time">' + time + '</div>' +
                    unread +
                '</div>' +
            '</div>';
        }).join('');
    } catch(e) { console.error('msgLoadConversations', e); }
}

function msgSearchUsers() {
    clearTimeout(msgSearchDebounce);
    msgSearchDebounce = setTimeout(async () => {
        const q = document.getElementById('msg-search-input').value.trim();
        const results = document.getElementById('msg-search-results');
        if (q.length < 2) { results.innerHTML = ''; return; }
        try {
            const token = localStorage.getItem('wikiaction_token');
            const res = await fetch(API + '/message/search?q=' + encodeURIComponent(q), { headers: { 'Authorization': 'Bearer ' + token } });
            if (!res.ok) { results.innerHTML = ''; return; }
            const data = await res.json();
            const users = data.users || [];
            if (users.length === 0) {
                results.innerHTML = '<div style="padding:0.5rem;color:var(--gray);font-size:0.85rem">' + t('messages.no-results') + '</div>';
                return;
            }
            results.innerHTML = users.map(u => {
                const initial = escapeHtml(String(u.username || '?').charAt(0).toUpperCase());
                return '<div class="msg-search-item" data-uid="' + escAttr(u.id) + '" data-uname="' + escAttr(u.username) + '">' +
                    '<div style="display:flex;align-items:center;gap:0.6rem">' +
                        '<div class="msg-conv-avatar" style="width:32px;height:32px;font-size:0.9rem">' + initial + '</div>' +
                        '<span>' + escapeHtml(u.username) + '</span>' +
                    '</div>' +
                    '<span style="color:var(--gold-dark);font-size:0.8rem">' + t('messages.start-chat') + '</span>' +
                '</div>';
            }).join('');
            results.querySelectorAll('.msg-search-item').forEach(el => {
                el.addEventListener('click', function() {
                    msgOpenChat(this.getAttribute('data-uid'), this.getAttribute('data-uname'), '');
                });
            });
        } catch(e) { console.error('msgSearchUsers', e); }
    }, 300);
}

function escAttr(v) {
    return String(v == null ? '' : v)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function msgOpenChat(partnerId, partnerName, context) {
    msgCurrentPartnerId = partnerId;
    window._chatContext = context || (window._convContexts && window._convContexts[partnerId]) || null;
    // Hide list, show chat
    document.getElementById('msg-conversations-list').style.display = 'none';
    document.getElementById('msg-search-results').style.display = 'none';
    document.getElementById('msg-search-input').style.display = 'none';
    document.getElementById('msg-chat-view').style.display = '';

    const ctxLabel = (context || window._chatContext) ? ' · ' + (context || window._chatContext) : '';
    document.getElementById('msg-chat-name').textContent = partnerName + ctxLabel;
    window._chatContext = null;
    document.getElementById('msg-chat-avatar').textContent = partnerName.charAt(0).toUpperCase();

    await msgLoadMessages();
    // Start polling for new messages
    if (msgPollTimer) clearInterval(msgPollTimer);
    msgPollTimer = setInterval(msgLoadMessages, 5000);
}

function msgCloseChat() {
    msgCurrentPartnerId = null;
    if (msgPollTimer) { clearInterval(msgPollTimer); msgPollTimer = null; }
    document.getElementById('msg-chat-view').style.display = 'none';
    document.getElementById('msg-conversations-list').style.display = '';
    document.getElementById('msg-search-results').style.display = '';
    document.getElementById('msg-search-input').style.display = '';
    msgLoadConversations();
}

async function msgLoadMessages() {
    if (!msgCurrentPartnerId) return;
    try {
        const token = localStorage.getItem('wikiaction_token');
        const res = await fetch(API + '/message/conversation/' + msgCurrentPartnerId, { headers: { 'Authorization': 'Bearer ' + token } });
        if (!res.ok) return;
        const data = await res.json();
        const msgs = data.messages || [];
        const myId = JSON.parse(atob(token.split('.')[1])).id;
        const body = document.getElementById('msg-chat-body');

        if (msgs.length === 0) {
            body.innerHTML = '<div class="msg-empty">' + t('messages.empty-chat') + '</div>';
            return;
        }

        body.innerHTML = msgs.map(m => {
            const sent = m.senderId === myId;
            const time = new Date(m.createdAt).toLocaleTimeString(undefined, { hour:'2-digit', minute:'2-digit' });
            return '<div class="msg-bubble ' + (sent ? 'msg-bubble-sent' : 'msg-bubble-received') + '">' +
                escapeHtml(m.content) +
                '<span class="msg-bubble-time">' + time + '</span>' +
            '</div>';
        }).join('');

        // Scroll to bottom
        body.scrollTop = body.scrollHeight;
    } catch(e) { console.error('msgLoadMessages', e); }
}

async function msgSend() {
    const input = document.getElementById('msg-input');
    const content = input.value.trim();
    if (!content || !msgCurrentPartnerId) return;
    input.value = '';
    try {
        const token = localStorage.getItem('wikiaction_token');
        const res = await fetch(API + '/message/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
            body: JSON.stringify({ recipientId: msgCurrentPartnerId, content })
        });
        if (res.ok) {
            msgLoadMessages();
        }
    } catch(e) { console.error('msgSend', e); }
}

async function msgUpdateUnreadBadge() {
    try {
        const token = localStorage.getItem('wikiaction_token');
        if (!token) return;
        const res = await fetch(API + '/message/conversations', { headers: { 'Authorization': 'Bearer ' + token } });
        if (!res.ok) return;
        const data = await res.json();
        let total = 0;
        (data.conversations || []).forEach(c => total += c.unreadCount);
        const badge = document.getElementById('msg-unread-total');
        if (badge) {
            if (total > 0) { badge.textContent = total; badge.style.display = 'inline'; }
            else { badge.style.display = 'none'; }
        }
    } catch(e) {}
}
// Poll badge every 30s globally
setInterval(msgUpdateUnreadBadge, 30000);


// ── Address Autocomplete (Nominatim / OpenStreetMap) ──
var _acDebounceTimer = null;
var _acHighlightIdx = -1;
var _acDropdown = null;
var _acInput = null;
var _acOnSelect = null;
