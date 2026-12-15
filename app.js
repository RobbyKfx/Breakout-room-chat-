/* app.js - behavior for the breakout room chat prototype (both pages).
   The DS (ds/ds.js) already handles tabs, select, segmented buttons, modals,
   toasts and the theme toggle; this file fills the pages from data.js and
   reacts to DS events.

   State lives in the URL so reviewer comments stick to the right state:
     view=mobile          phone-sized frame
     tab=people|qna|...   open tab of the chat panel (chat is the default)
     room=1|2|3           breakout.html: the room the attendee is in
                          moderator.html: the room chat that is open in the Breakout rooms tab
     from=1               index.html: the attendee just came back from Room 1 */

(function () {
  var data = window.APP_DATA;
  var page = document.body.getAttribute('data-page'); // "main" | "breakout"
  // moderator.html is the main room seen by a moderator; the other pages are the attendee.
  var role = document.body.getAttribute('data-role') === 'moderator' ? 'moderator' : 'attendee';
  var ME = role === 'moderator' ? data.moderator.id : 'me'; // the signed-in person
  var params = new URLSearchParams(location.search);

  var frame = document.getElementById('frame');
  var panelEl = document.getElementById('panel');

  var state = {
    view: params.get('view') === 'mobile' ? 'mobile' : 'desktop',
    tab: params.get('tab') || 'chat',
    panelOpen: true,
    unread: 0,
    messages: [],
    room: null,
    me: { muted: false, cameraOff: false, hand: false },
    // Moderator: the Breakout rooms tab
    roomChats: {},      // room id -> messages
    roomUnread: {},     // room id -> number of unread messages
    roomArrived: {},    // room id -> order in which its latest message came in
    roomQuery: '',      // text in "Find a room"
    openRoom: null,     // the room whose chat is open, or null for the list of rooms
    openRoomNewFrom: -1 // index of the first unread message when the room was opened
  };

  /* ---------- small helpers ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name, size, className) {
    var node = document.createElement('ds-icon');
    node.setAttribute('name', name);
    if (size) node.setAttribute('size', size);
    if (className) node.className = className;
    return node;
  }

  function person(id) {
    return data.people[id];
  }

  function displayName(id) {
    return id === ME ? person(id).name + ' (You)' : person(id).name;
  }

  function initialsOf(id) {
    return person(id).name.split(' ').map(function (part) { return part.charAt(0); }).join('').slice(0, 2);
  }

  function avatar(id, size, extraClass) {
    var node = el('span', 'ds-initials ds-initials-' + size + ' ds-initials-round', initialsOf(id));
    if (extraClass) node.classList.add(extraClass);
    node.setAttribute('aria-hidden', 'true');
    return node;
  }

  function clockNow() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  // Keep the state in the URL (comments.js reads it). Some browsers block this on file://.
  function setParam(key, value) {
    if (value) params.set(key, value); else params.delete(key);
    var query = params.toString();
    try {
      history.replaceState(null, '', location.pathname + (query ? '?' + query : ''));
    } catch (err) { /* the prototype still works without it */ }
  }

  // Link to another page of the prototype, keeping the Desktop/Mobile choice.
  function pageUrl(file, extra) {
    var next = new URLSearchParams(extra || {});
    if (state.view === 'mobile') next.set('view', 'mobile');
    var query = next.toString();
    return file + (query ? '?' + query : '');
  }

  /* ---------- prototype controls: Desktop / Mobile and screen switch ---------- */

  function applyView() {
    document.body.setAttribute('data-view', state.view);
    frame.setAttribute('data-view', state.view);
    document.querySelectorAll('#view-switch .ds-segmented-button').forEach(function (btn) {
      btn.setAttribute('aria-checked', String(btn.getAttribute('data-value') === state.view));
    });
  }

  /* ---------- video tiles ---------- */

  function tile(id, options) {
    var node = el('div', 'app-tile');
    if (options.speaking) node.setAttribute('data-speaking', 'true');
    node.appendChild(avatar(id, 'xl', 'app-tile-avatar-lg'));
    node.appendChild(avatar(id, 'md', 'app-tile-avatar-sm'));

    var name = el('span', 'app-tile-name');
    if (options.muted) name.appendChild(icon('microphone-muted', '16'));
    if (options.hand) name.appendChild(icon('hand', '16'));
    name.appendChild(el('span', 'app-tile-name-text', id === ME ? 'You' : person(id).name.split(' ')[0]));
    node.appendChild(name);
    return node;
  }

  /* ---------- chat panel ---------- */

  function panelConfig() {
    if (page === 'main') {
      var tabs = [
        { id: 'chat',        icon: 'chat',          label: 'Group chat' },
        { id: 'qna',         icon: 'question-mark', label: 'Q&A' },
        { id: 'pinned',      icon: 'pin',           label: 'Pinned' },
        { id: 'people',      icon: 'group',         label: 'Participants' },
        { id: 'backchannel', icon: 'lock',          label: 'Back channel' }
      ];
      // Moderators only: read the breakout rooms' chats without leaving the main room.
      if (role === 'moderator') tabs.splice(1, 0, { id: 'rooms', icon: 'breakout', label: 'Breakout rooms' });
      return {
        icon: 'bolt',
        title: 'Live stage',
        subtitle: '',
        closeIcon: 'collapse-menu',
        closeLabel: 'Hide panel',
        iconOnlyTabs: true,
        tabs: tabs
      };
    }
    // In a breakout room only the room's own chat and its participants are available.
    return {
      icon: 'breakout',
      title: state.room.name,
      subtitle: 'Breakout room · ' + state.room.members.length + ' people',
      closeIcon: 'clear',
      closeLabel: 'Close panel',
      iconOnlyTabs: false,
      tabs: [
        { id: 'chat',   icon: 'chat',  label: 'Chat' },
        { id: 'people', icon: 'group', label: 'Participants (' + state.room.members.length + ')' }
      ]
    };
  }

  function renderPanel() {
    var config = panelConfig();
    if (!config.tabs.some(function (t) { return t.id === state.tab; })) state.tab = 'chat';

    panelEl.textContent = '';
    panelEl.setAttribute('aria-label', config.title);

    // Header: where am I chatting
    var header = el('header', 'app-panel-header');
    var badge = el('span', 'app-panel-icon');
    badge.appendChild(icon(config.icon));
    header.appendChild(badge);
    var titles = el('div', 'app-panel-titles');
    titles.appendChild(el('h2', 'app-panel-title', config.title));
    if (config.subtitle) titles.appendChild(el('span', 'app-panel-subtitle', config.subtitle));
    header.appendChild(titles);
    var close = el('button', 'ds-btn ds-btn-md ds-btn-secondary ds-btn-borderless ds-btn-icon');
    close.type = 'button';
    close.setAttribute('aria-label', config.closeLabel);
    close.setAttribute('data-action', 'close-panel');
    close.appendChild(icon(config.closeIcon));
    header.appendChild(close);
    panelEl.appendChild(header);

    var tabsWrap = el('div', 'app-panel-tabs');
    tabsWrap.appendChild(config.iconOnlyTabs ? iconTabs(config.tabs) : textTabs(config.tabs));
    panelEl.appendChild(tabsWrap);

    var body = el('div', 'app-panel-body');
    body.id = 'panel-body';
    panelEl.appendChild(body);
    renderTab();
    syncRoomsUnread();
  }

  // Breakout room: text tabs (DS component; it fires ds-change when the selection changes).
  function textTabs(list) {
    var tabs = el('div', 'ds-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.id = 'panel-tabs';
    list.forEach(function (t) {
      var tab = el('button', 'ds-tab');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(t.id === state.tab));
      tab.setAttribute('data-value', t.id);
      tab.appendChild(icon(t.icon, null, 'ds-tab-icon'));
      tab.appendChild(el('span', '', t.label));
      tabs.appendChild(tab);
    });
    return tabs;
  }

  // Main room: icon-only tabs that share the panel width, so five or six fit on a phone.
  // The DS tabs have a fixed gap and no counter, so this is a prototype-only component.
  function iconTabs(list) {
    var tabs = el('div', 'app-icon-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.id = 'panel-tabs';
    list.forEach(function (t) {
      var selected = t.id === state.tab;
      var tab = el('button', 'app-icon-tab');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
      tab.setAttribute('data-value', t.id);
      tab.setAttribute('aria-label', t.label);
      tab.title = t.label;
      var mark = el('span', 'app-icon-tab-mark');
      mark.appendChild(icon(t.icon));
      if (t.id === 'rooms') {
        // The Breakout rooms tab shows how many room messages are unread.
        tab.id = 'rooms-tab';
        var count = el('span', 'app-count');
        count.id = 'rooms-unread';
        count.setAttribute('aria-hidden', 'true');
        mark.appendChild(count);
      }
      tab.appendChild(mark);
      tabs.appendChild(tab);
    });
    return tabs;
  }

  function selectTab(id) {
    if (id === state.tab) return;
    state.tab = id;
    setParam('tab', state.tab === 'chat' ? '' : state.tab);
    document.querySelectorAll('.app-icon-tab').forEach(function (tab) {
      var selected = tab.getAttribute('data-value') === id;
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('tabindex', selected ? '0' : '-1');
    });
    renderTab();
    syncPanel();
  }

  function renderTab() {
    var body = document.getElementById('panel-body');
    body.textContent = '';
    if (state.tab === 'chat') renderChat(body);
    else if (state.tab === 'rooms') renderRooms(body);
    else if (state.tab === 'people') renderPeople(body);
    else if (state.tab === 'qna') renderQna(body);
    else if (state.tab === 'pinned') renderPinned(body);
    else renderBackchannel(body);
    if (state.tab === 'chat') clearUnread();
  }

  function messageNode(msg, previous) {
    if (msg.system) return el('li', 'app-chat-system', msg.system);

    var follows = previous && !previous.system && previous.from === msg.from;
    var item = el('li', 'app-msg' + (msg.from === ME ? ' app-msg-mine' : '') + (follows ? ' app-msg-follow' : ''));
    item.appendChild(follows ? el('span', 'app-msg-spacer') : avatar(msg.from, 'md'));

    var bubble = el('div', 'app-msg-bubble');
    if (!follows) {
      var author = el('div', 'app-msg-author');
      author.appendChild(el('span', '', msg.from === ME ? 'You' : person(msg.from).name));
      author.appendChild(el('span', 'app-msg-time', msg.time));
      bubble.appendChild(author);
    }
    bubble.appendChild(el('p', 'app-msg-text', msg.text));
    item.appendChild(bubble);
    return item;
  }

  function renderChat(body) {
    var scroll = el('div', 'app-panel-scroll');
    scroll.id = 'chat-scroll';

    // Breakout room: say who can see this chat and how to get the main chat back.
    if (page === 'breakout') {
      var intro = el('div', 'app-chat-intro');
      intro.appendChild(el('span', 'app-chat-intro-title', state.room.name + ' chat'));
      intro.appendChild(el('span', '', 'People in this room and the moderators see these messages. The Live stage chat comes back when you return to the main room.'));
      scroll.appendChild(intro);
    }

    var list = el('ul', 'app-chat-list');
    list.id = 'chat-list';
    state.messages.forEach(function (msg, i) {
      list.appendChild(messageNode(msg, state.messages[i - 1]));
    });
    scroll.appendChild(list);
    body.appendChild(scroll);

    var placeholder = page === 'breakout' ? 'Message ' + state.room.name : 'Message everyone';
    body.appendChild(composer(placeholder, 'send-message'));
    scroll.scrollTop = scroll.scrollHeight;
  }

  function composer(placeholder, action) {
    var form = el('form', 'app-composer');
    form.setAttribute('data-action', action);
    var input = el('input', 'ds-input ds-input-lg');
    input.type = 'text';
    input.placeholder = placeholder;
    input.setAttribute('aria-label', placeholder);
    input.autocomplete = 'off';
    var send = el('button', 'ds-btn ds-btn-lg ds-btn-primary ds-btn-icon');
    send.type = 'submit';
    send.disabled = true;
    send.setAttribute('aria-label', 'Send');
    send.appendChild(icon('arrow-up'));
    form.appendChild(input);
    form.appendChild(send);
    return form;
  }

  function addMessage(msg) {
    state.messages.push(msg);
    var list = document.getElementById('chat-list');
    if (state.tab === 'chat' && list) {
      list.appendChild(messageNode(msg, state.messages[state.messages.length - 2]));
      var scroll = document.getElementById('chat-scroll');
      scroll.scrollTop = scroll.scrollHeight;
    }
  }

  function personRow(id, options) {
    var row = el('li', 'app-person');
    row.appendChild(avatar(id, 'md'));
    row.appendChild(el('span', 'app-person-name', displayName(id)));
    if (person(id).role) row.appendChild(el('span', 'ds-badge ds-badge-sm', person(id).role));
    if (options) {
      var icons = el('span', 'app-person-icons');
      if (options.hand) icons.appendChild(icon('hand', '16'));
      icons.appendChild(icon(options.muted ? 'microphone-muted' : 'microphone', '16'));
      row.appendChild(icons);
    }
    return row;
  }

  function renderPeople(body) {
    var scroll = el('div', 'app-panel-scroll');
    var list = el('ul', 'app-people');

    if (page === 'breakout') {
      scroll.appendChild(el('h3', 'app-list-heading', 'In this room · ' + state.room.members.length));
      state.room.members.forEach(function (id) {
        var isMe = id === 'me';
        list.appendChild(personRow(id, {
          muted: isMe ? state.me.muted : state.room.muted.indexOf(id) >= 0,
          hand: isMe && state.me.hand
        }));
      });
      scroll.appendChild(list);
      scroll.appendChild(el('p', 'app-note', 'People in other rooms and in the main room are not listed here.'));
    } else {
      scroll.appendChild(el('h3', 'app-list-heading', 'In the main room · ' + data.main.participantCount));
      data.main.participants.forEach(function (id) { list.appendChild(personRow(id)); });
      scroll.appendChild(list);
    }
    body.appendChild(scroll);
  }

  function itemCard(entry, trailing) {
    var card = el('div', 'app-item');
    card.appendChild(el('p', 'app-msg-text', entry.text));
    var meta = el('div', 'app-item-meta');
    meta.appendChild(el('span', '', person(entry.from).name + ' · ' + entry.time));
    if (trailing) meta.appendChild(trailing);
    card.appendChild(meta);
    return card;
  }

  function renderQna(body) {
    var scroll = el('div', 'app-panel-scroll');
    data.main.qna.forEach(function (q) {
      var likes = el('span', 'app-item-meta-end');
      likes.appendChild(icon('like-hollow', '16'));
      likes.appendChild(el('span', '', String(q.likes)));
      var card = itemCard(q, likes);
      if (q.answered) card.querySelector('.app-item-meta').insertBefore(el('span', 'ds-badge ds-badge-sm', 'Answered'), likes);
      scroll.appendChild(card);
    });
    body.appendChild(scroll);
    body.appendChild(composer('Ask a question', 'ask-question'));
  }

  function renderPinned(body) {
    var scroll = el('div', 'app-panel-scroll');
    data.main.pinned.forEach(function (p) { scroll.appendChild(itemCard(p)); });
    body.appendChild(scroll);
  }

  function renderBackchannel(body) {
    var empty = el('div', 'app-empty');
    empty.appendChild(icon('lock'));
    empty.appendChild(el('p', 'app-empty-title', 'Back channel'));
    empty.appendChild(el('p', 'app-empty-text', 'A private chat for moderators and speakers.'));
    body.appendChild(empty);
  }

  /* ---------- moderator: the breakout rooms' chats, read from the main room ---------- */

  function roomById(id) {
    return data.breakout.rooms.filter(function (r) { return r.id === id; })[0] || null;
  }

  // The attendee ("me") is listed in every room so the prototype can move them around.
  // The moderator sees them only in the room they are assigned to.
  function membersOf(room) {
    return room.members.filter(function (id) {
      return id !== 'me' || room.id === data.breakout.assignedRoom;
    });
  }

  function timeLeft() {
    return Math.floor(remaining / 60) + ':' + ('0' + (remaining % 60)).slice(-2) + ' left';
  }

  function totalRoomUnread() {
    return Object.keys(state.roomUnread).reduce(function (sum, id) { return sum + state.roomUnread[id]; }, 0);
  }

  function syncRoomsUnread() {
    var badge = document.getElementById('rooms-unread');
    if (!badge) return;
    var total = totalRoomUnread();
    badge.hidden = total === 0;
    badge.textContent = String(total);
    var label = 'Breakout rooms' + (total ? ', ' + total + ' unread messages' : '');
    var tab = document.getElementById('rooms-tab');
    tab.setAttribute('aria-label', label);
    tab.title = label;
  }

  function renderRooms(body) {
    if (state.openRoom) {
      renderRoomChat(body);
      return;
    }

    // All rooms in one list, a divider per room, each with its latest messages.
    var scroll = el('div', 'app-panel-scroll');
    var tools = el('div', 'app-rooms-tools');
    var search = el('input', 'ds-input ds-input-md');
    search.type = 'text';
    search.id = 'rooms-search';
    search.placeholder = 'Find a room';
    search.setAttribute('aria-label', 'Find a room');
    search.autocomplete = 'off';
    search.value = state.roomQuery;
    tools.appendChild(search);

    var people = data.breakout.rooms.reduce(function (sum, room) { return sum + membersOf(room).length; }, 0);
    var summary = el('p', 'app-note');
    summary.appendChild(el('span', '', data.breakout.rooms.length + ' rooms · ' + people + ' people · '));
    var time = el('span', 'app-rooms-time', timeLeft());
    time.id = 'rooms-time';
    summary.appendChild(time);
    tools.appendChild(summary);
    scroll.appendChild(tools);

    var list = el('ul', 'app-rooms');
    list.id = 'rooms-list';
    scroll.appendChild(list);
    body.appendChild(scroll);
    renderRoomList();
  }

  function renderRoomList() {
    var list = document.getElementById('rooms-list');
    if (!list) return;
    list.textContent = '';

    var query = state.roomQuery.trim().toLowerCase();
    var rooms = data.breakout.rooms.filter(function (room) {
      return !query || room.name.toLowerCase().indexOf(query) >= 0;
    });
    if (!rooms.length) {
      list.appendChild(el('li', 'app-note', 'No room matches "' + state.roomQuery.trim() + '".'));
      return;
    }
    rooms.sort(byActivity).forEach(function (room) { list.appendChild(roomGroup(room)); });
  }

  // Order of the rooms: unread first, then the latest message first, quiet rooms last.
  function byActivity(a, b) {
    var unreadA = state.roomUnread[a.id] ? 1 : 0;
    var unreadB = state.roomUnread[b.id] ? 1 : 0;
    if (unreadA !== unreadB) return unreadB - unreadA;
    var lastA = lastActivity(a);
    var lastB = lastActivity(b);
    if (lastA !== lastB) return lastA < lastB ? 1 : -1;
    var arrivedA = state.roomArrived[a.id] || 0;
    var arrivedB = state.roomArrived[b.id] || 0;
    if (arrivedA !== arrivedB) return arrivedB - arrivedA;
    return data.breakout.rooms.indexOf(a) - data.breakout.rooms.indexOf(b);
  }

  // Time of the room's latest message ("13:04"), empty when nobody wrote yet.
  function lastActivity(room) {
    var messages = state.roomChats[room.id];
    return messages.length ? messages[messages.length - 1].time : '';
  }

  // One room in the list: a divider with the room name, then its two latest messages.
  function roomGroup(room) {
    var messages = state.roomChats[room.id];
    var unread = state.roomUnread[room.id] || 0;
    var group = el('li', 'app-rooms-group');

    var head = el('button', 'app-rooms-head');
    head.type = 'button';
    head.setAttribute('data-action', 'open-room');
    head.setAttribute('data-room', room.id);
    head.setAttribute('aria-label', 'Open ' + room.name + ' chat' + (unread ? ', ' + unread + ' unread messages' : ''));
    head.appendChild(el('span', 'app-rooms-name', room.name));
    head.appendChild(el('span', 'app-rooms-meta', membersOf(room).length + ' people'));
    head.appendChild(el('span', 'app-rooms-line'));
    if (unread) head.appendChild(el('span', 'app-count', String(unread)));
    head.appendChild(icon('chevron-right', '16'));
    group.appendChild(head);

    if (!messages.length) {
      group.appendChild(el('p', 'app-note', 'No messages yet.'));
      return group;
    }

    var preview = el('ul', 'app-rooms-preview');
    preview.setAttribute('data-action', 'open-room');
    preview.setAttribute('data-room', room.id);
    if (messages.length > 2) {
      preview.appendChild(el('li', 'app-rooms-more', (messages.length - 2) + ' earlier ' + (messages.length - 2 === 1 ? 'message' : 'messages')));
    }
    messages.slice(-2).forEach(function (msg) {
      var item = el('li', 'app-rooms-msg');
      item.appendChild(avatar(msg.from, 'sm'));
      var content = el('div', 'app-rooms-msg-body');
      var author = el('div', 'app-msg-author');
      author.appendChild(el('span', '', person(msg.from).name));
      author.appendChild(el('span', 'app-msg-time', msg.time));
      content.appendChild(author);
      content.appendChild(el('p', 'app-rooms-msg-text', msg.text));
      item.appendChild(content);
      preview.appendChild(item);
    });
    group.appendChild(preview);
    return group;
  }

  // One room's full chat. The moderator reads it; to write they join the room.
  function renderRoomChat(body) {
    var room = state.openRoom;
    var messages = state.roomChats[room.id];

    var bar = el('div', 'app-rooms-bar');
    var back = el('button', 'ds-btn ds-btn-md ds-btn-secondary ds-btn-borderless ds-btn-icon');
    back.type = 'button';
    back.setAttribute('aria-label', 'Back to all rooms');
    back.setAttribute('data-action', 'close-room');
    back.appendChild(icon('arrow-left'));
    bar.appendChild(back);
    var titles = el('div', 'app-panel-titles');
    titles.appendChild(el('h3', 'app-rooms-bar-title', room.name + ' chat'));
    titles.appendChild(el('span', 'app-panel-subtitle', 'Breakout room · ' + membersOf(room).length + ' people'));
    bar.appendChild(titles);
    body.appendChild(bar);

    if (!messages.length) {
      var empty = el('div', 'app-empty');
      empty.appendChild(icon('chat'));
      empty.appendChild(el('p', 'app-empty-title', 'No messages yet'));
      empty.appendChild(el('p', 'app-empty-text', 'Messages from ' + room.name + ' show up here.'));
      body.appendChild(empty);
    } else {
      var scroll = el('div', 'app-panel-scroll');
      var list = el('ul', 'app-chat-list');
      messages.forEach(function (msg, i) {
        var firstNew = i === state.openRoomNewFrom;
        if (firstNew) list.appendChild(el('li', 'app-chat-system', 'New'));
        list.appendChild(messageNode(msg, firstNew ? null : messages[i - 1]));
      });
      scroll.appendChild(list);
      body.appendChild(scroll);
      scroll.scrollTop = scroll.scrollHeight;
    }

    var foot = el('div', 'app-rooms-foot');
    foot.appendChild(icon('visible'));
    foot.appendChild(el('span', '', 'View only. Join ' + room.name + ' to send a message.'));
    body.appendChild(foot);
  }

  function openRoomChat(id) {
    var room = roomById(id);
    if (!room) return;
    var unread = state.roomUnread[id] || 0;
    state.openRoom = room;
    state.openRoomNewFrom = unread ? state.roomChats[id].length - unread : -1;
    state.roomUnread[id] = 0;
    setParam('room', id);
    renderTab();
    syncRoomsUnread();
  }

  function closeRoomChat() {
    state.openRoom = null;
    setParam('room', '');
    renderTab();
  }

  function initModerator() {
    // The Live stage chat goes on while the rooms are open.
    state.messages.push({ system: 'Breakout rooms are open' });
    state.messages = state.messages.concat(data.moderator.mainChat);

    data.breakout.rooms.forEach(function (room) {
      state.roomChats[room.id] = room.chat.slice();
      state.roomUnread[room.id] = data.moderator.unread[room.id] || 0;
    });

    // A link with tab=rooms&room=2 opens that room's chat directly.
    var linked = state.tab === 'rooms' && roomById(params.get('room'));
    if (linked) {
      var unread = state.roomUnread[linked.id];
      state.openRoom = linked;
      state.openRoomNewFrom = unread ? state.roomChats[linked.id].length - unread : -1;
      state.roomUnread[linked.id] = 0;
    }

    // Messages keep arriving in the rooms while the moderator is in the main room.
    var arrivals = 0;
    data.moderator.incoming.forEach(function (entry) {
      setTimeout(function () {
        state.roomChats[entry.room].push({ from: entry.from, time: entry.time, text: entry.text });
        arrivals += 1;
        state.roomArrived[entry.room] = arrivals;
        var showing = state.panelOpen && state.tab === 'rooms';
        var reading = showing && state.openRoom && state.openRoom.id === entry.room;
        if (!reading) state.roomUnread[entry.room] += 1;
        if (reading) renderTab();
        else if (showing && !state.openRoom) renderRoomList();
        syncRoomsUnread();
      }, entry.after * 1000);
    });

    setInterval(function () {
      if (remaining > 0) remaining -= 1;
      var time = document.getElementById('rooms-time');
      if (time) time.textContent = timeLeft();
    }, 1000);
  }

  /* ---------- unread messages (breakout room) ---------- */

  function clearUnread() {
    state.unread = 0;
    syncUnread();
  }

  function syncUnread() {
    var badge = document.getElementById('chat-unread');
    if (!badge) return;
    badge.hidden = state.unread === 0;
    badge.textContent = String(state.unread);
    badge.setAttribute('aria-label', state.unread + ' unread messages');
  }

  /* ---------- open / close the panel ---------- */

  function setToggle(action, on) {
    var btn = document.querySelector('[data-action="' + action + '"]');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('ds-btn-borderless', !on);
  }

  function syncPanel() {
    panelEl.hidden = !state.panelOpen;
    var room = document.getElementById('room');
    if (room) room.setAttribute('data-panel', state.panelOpen ? 'open' : 'closed');
    setToggle('toggle-chat', state.panelOpen && state.tab === 'chat');
    setToggle('toggle-people', state.panelOpen && state.tab === 'people');
  }

  function openPanel(tab) {
    state.panelOpen = true;
    state.tab = tab || state.tab;
    setParam('tab', state.tab === 'chat' ? '' : state.tab);
    renderPanel();
    syncPanel();
  }

  function closePanel() {
    state.panelOpen = false;
    syncPanel();
  }

  /* ---------- main room ---------- */

  function initMain() {
    document.getElementById('event-name').textContent = data.event.name;
    document.getElementById('me-avatar').textContent = initialsOf(ME);

    var tiles = document.getElementById('stage-tiles');
    data.main.speakers.forEach(function (id, i) {
      tiles.appendChild(tile(id, { speaking: i === 1 }));
    });

    state.messages = data.main.chat.slice();

    // Back from a breakout room: the Live stage chat is shown again, with what was missed.
    var from = params.get('from');
    var fromRoom = from && data.breakout.rooms.filter(function (r) { return r.id === from; })[0];
    if (fromRoom) {
      state.messages.push({ system: 'While you were in ' + fromRoom.name });
      state.messages = state.messages.concat(data.main.chatWhileAway);
      DS.showToast({ type: 'info', message: 'You are back in the main room. Live stage chat is on.' });
    }

    if (role === 'moderator') initModerator();

    renderPanel();
    syncPanel();
  }

  /* ---------- breakout room ---------- */

  var incomingTimers = [];
  var remaining = data.breakout.remainingSeconds;

  function findRoom(id) {
    return data.breakout.rooms.filter(function (r) { return r.id === id; })[0] || data.breakout.rooms[0];
  }

  function renderGrid() {
    var grid = document.getElementById('room-grid');
    grid.textContent = '';
    state.room.members.forEach(function (id) {
      var isMe = id === 'me';
      grid.appendChild(tile(id, {
        speaking: id === state.room.speaking,
        muted: isMe ? state.me.muted : state.room.muted.indexOf(id) >= 0,
        hand: isMe && state.me.hand
      }));
    });
  }

  // The room switcher is a DS select. "Main room" is the only way back to the Live stage chat.
  function renderRoomSelect() {
    var wrapper = document.getElementById('room-select');
    wrapper.querySelector('.ds-select > span').textContent = state.room.name;
    var menu = wrapper.querySelector('.ds-select-menu');
    menu.textContent = '';

    data.breakout.rooms.forEach(function (room) {
      var item = el('button', 'ds-select-item');
      item.type = 'button';
      item.setAttribute('role', 'option');
      item.setAttribute('data-value', room.id);
      item.appendChild(el('span', 'ds-select-item-label', room.name));
      if (room.id === state.room.id) {
        item.setAttribute('aria-selected', 'true');
        item.appendChild(icon('check', '16', 'ds-select-item-trailing'));
      }
      menu.appendChild(item);
    });

    var separator = el('div', 'ds-select-separator');
    separator.appendChild(el('hr', 'ds-select-separator-line'));
    menu.appendChild(separator);

    var main = el('button', 'ds-select-item');
    main.type = 'button';
    main.setAttribute('role', 'option');
    main.setAttribute('data-value', 'main');
    main.appendChild(icon('exit', null, 'ds-select-icon'));
    main.appendChild(el('span', 'ds-select-item-label', 'Return to main room'));
    menu.appendChild(main);
  }

  function renderTime() {
    document.getElementById('room-time').textContent = timeLeft();
  }

  function enterRoom(id, announce) {
    incomingTimers.forEach(clearTimeout);
    incomingTimers = [];

    state.room = findRoom(id);
    // Each room has its own chat. Moving rooms replaces the chat; nothing is carried over.
    // Moved in from another room: the room's earlier messages come first, then the "joined" line.
    var joined = { system: 'You joined ' + state.room.name };
    state.messages = announce ? state.room.chat.concat([joined]) : [joined].concat(state.room.chat);
    state.unread = 0;
    setParam('room', state.room.id);
    document.title = state.room.name + ' - Breakout room chat';

    renderRoomSelect();
    renderGrid();
    renderPanel();
    syncPanel();
    syncUnread();
    document.getElementById('leave-modal-text').textContent =
      'You will leave ' + state.room.name + ' and its chat. The Live stage chat is shown again in the main room.';

    if (announce) DS.showToast({ type: 'info', message: 'You moved to ' + state.room.name + '. The chat now shows ' + state.room.name + '.' });

    state.room.incoming.forEach(function (entry) {
      incomingTimers.push(setTimeout(function () {
        addMessage({ from: entry.from, time: clockNow(), text: entry.text });
        if (!(state.panelOpen && state.tab === 'chat')) {
          state.unread += 1;
          syncUnread();
        }
      }, entry.after * 1000));
    });
  }

  function initBreakout() {
    enterRoom(params.get('room') || data.breakout.assignedRoom, false);
    renderTime();
    setInterval(function () {
      if (remaining > 0) remaining -= 1;
      renderTime();
    }, 1000);
  }

  /* ---------- DS events ---------- */

  document.addEventListener('ds-change', function (e) {
    var target = e.target;

    // Prototype controls
    if (target.id === 'view-switch') {
      state.view = e.detail.value;
      setParam('view', state.view === 'mobile' ? 'mobile' : '');
      applyView();
      return;
    }
    if (target.id === 'role-switch') {
      location.href = pageUrl(e.detail.value === 'moderator' ? 'moderator.html' : 'index.html');
      return;
    }
    if (target.id === 'screen-switch') {
      location.href = e.detail.value === 'breakout'
        ? pageUrl('breakout.html', { room: data.breakout.assignedRoom })
        : pageUrl('index.html');
      return;
    }

    // Chat panel tabs (breakout room)
    if (target.id === 'panel-tabs') {
      selectTab(e.detail.value);
      return;
    }

    // Room switcher (breakout room)
    if (target.id === 'room-select') {
      var value = e.detail.value;
      // Wait for the DS to finish closing the menu before redrawing it.
      setTimeout(function () {
        if (value === 'main') {
          renderRoomSelect(); // the attendee is still in the room until they confirm
          DS.openModal('leave-modal');
        } else if (value !== state.room.id) {
          enterRoom(value, true);
        }
      }, 0);
    }
  });

  /* ---------- clicks ---------- */

  function toggleButton(btn, on, iconName, label) {
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
    btn.querySelector('ds-icon').setAttribute('name', iconName);
  }

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-action]');
    if (!trigger || trigger.tagName === 'FORM') return;
    var action = trigger.getAttribute('data-action');

    if (action === 'close-panel') closePanel();
    if (action === 'open-panel') openPanel();

    // Moderator: open one room's chat from the list of rooms, and go back
    if (action === 'open-room') openRoomChat(trigger.getAttribute('data-room'));
    if (action === 'close-room') closeRoomChat();

    // Main room: join the assigned breakout room, now or later
    if (action === 'join-room') {
      e.preventDefault();
      location.href = pageUrl('breakout.html', { room: data.breakout.assignedRoom });
    }
    if (action === 'join-later') document.getElementById('assign-alert').hidden = false;

    // Breakout room: the toolbar buttons open the panel on their tab
    if (action === 'toggle-chat' || action === 'toggle-people') {
      var tab = action === 'toggle-chat' ? 'chat' : 'people';
      if (state.panelOpen && state.tab === tab) closePanel(); else openPanel(tab);
    }

    if (action === 'toggle-mic') {
      state.me.muted = !state.me.muted;
      toggleButton(trigger, state.me.muted, state.me.muted ? 'microphone-muted' : 'microphone', state.me.muted ? 'Unmute' : 'Mute');
      renderGrid();
      if (state.tab === 'people') renderTab();
    }
    if (action === 'toggle-camera') {
      state.me.cameraOff = !state.me.cameraOff;
      toggleButton(trigger, state.me.cameraOff, state.me.cameraOff ? 'camera-off' : 'camera', state.me.cameraOff ? 'Turn camera on' : 'Turn camera off');
    }
    if (action === 'toggle-hand') {
      state.me.hand = !state.me.hand;
      trigger.setAttribute('aria-pressed', String(state.me.hand));
      trigger.setAttribute('aria-label', state.me.hand ? 'Lower hand' : 'Raise hand');
      trigger.classList.toggle('ds-btn-primary', state.me.hand);
      trigger.classList.toggle('ds-btn-secondary', !state.me.hand);
      renderGrid();
      if (state.tab === 'people') renderTab();
    }

    if (action === 'call-moderator') {
      DS.showToast({ type: 'success', message: 'A moderator was asked to join ' + state.room.name + '.' });
    }

    // Leaving the room is the only way back to the Live stage chat
    if (action === 'confirm-leave') {
      location.href = pageUrl('index.html', { from: state.room.id });
    }
  });

  /* ---------- icon tabs (main room): click and arrow keys ---------- */

  document.addEventListener('click', function (e) {
    var tab = e.target.closest('.app-icon-tab');
    if (tab) selectTab(tab.getAttribute('data-value'));
  });

  document.addEventListener('keydown', function (e) {
    var tab = e.target.closest && e.target.closest('.app-icon-tab');
    if (!tab) return;
    var tabs = Array.prototype.slice.call(tab.parentNode.querySelectorAll('.app-icon-tab'));
    var index = tabs.indexOf(tab);
    var next = null;
    if (e.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
    if (e.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
    if (e.key === 'Home') next = tabs[0];
    if (e.key === 'End') next = tabs[tabs.length - 1];
    if (!next) return;
    e.preventDefault();
    selectTab(next.getAttribute('data-value'));
    next.focus();
  });

  /* ---------- message input ---------- */

  // The send button is enabled only when there is something to send.
  document.addEventListener('input', function (e) {
    if (e.target.id === 'rooms-search') {
      state.roomQuery = e.target.value;
      renderRoomList();
      return;
    }
    var form = e.target.closest('.app-composer');
    if (form) form.querySelector('button[type="submit"]').disabled = !e.target.value.trim();
  });

  document.addEventListener('submit', function (e) {
    var form = e.target.closest('.app-composer');
    if (!form) return;
    e.preventDefault();
    var input = form.querySelector('input');
    var text = input.value.trim();
    if (!text) return;

    if (form.getAttribute('data-action') === 'send-message') {
      addMessage({ from: ME, time: clockNow(), text: text });
    } else {
      DS.showToast({ type: 'success', message: 'Your question was sent to the moderators.' });
    }
    input.value = '';
    form.querySelector('button[type="submit"]').disabled = true;
  });

  /* ---------- start ---------- */

  applyView();
  if (page === 'main') initMain(); else initBreakout();
})();
