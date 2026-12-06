(() => {
  const byId = id => document.getElementById(id);
  const filter = byId('housekeeping-filters');
  const list = byId('housekeeping-rooms');
  const notice = byId('housekeeping-message');
  const states = ['DIRTY', 'CLEANING', 'CLEANED'];
  let loadId = 0;

  function say(text = '', tone = '') {
    notice.textContent = text;
    notice.dataset.tone = tone;
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }

  function showRoom(room) {
    const row = element('article');
    row.className = 'role-item';
    const info = element('div');
    const name = element('p', room.hotelName);
    name.setAttribute('translate', 'no');
    info.append(element('strong', hotelI18n.t('Room {number}', { number: room.roomNumber })), name);
    info.append(element('p', `${hotelI18n.status(room.roomType)} · ${hotelI18n.status(room.cleaningState)}`));
    const form = element('form');
    const state = element('select');
    state.setAttribute('aria-label', 'Cleaning state');
    state.append(...states.map(value => new Option(hotelI18n.status(value), value)));
    state.value = room.cleaningState;
    const update = element('button', 'Update state');
    update.className = 'btn btn-primary';
    update.type = 'submit';
    update.disabled = true;
    state.addEventListener('change', () => { update.disabled = state.value === room.cleaningState; });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (update.disabled) return;
      update.disabled = true;
      state.disabled = true;
      try {
        await hotelAuth.request(`/housekeeping/rooms/${room.roomId}`, {
          method: 'PATCH', body: { cleaningState: state.value }
        });
        await loadRooms('Room cleaning state updated.');
      } catch (error) {
        say(error.message, 'error');
      } finally {
        state.disabled = false;
        update.disabled = state.value === room.cleaningState;
      }
    });
    form.append(state, update);
    row.append(info, form);
    return row;
  }

  async function loadRooms(success = '') {
    const requestId = ++loadId;
    const query = new URLSearchParams([...new FormData(filter)].filter(([, value]) => value));
    say('Loading rooms…');
    try {
      const rooms = await hotelAuth.request('/housekeeping/rooms?' + query);
      if (requestId !== loadId) return;
      list.replaceChildren(...rooms.map(showRoom));
      const text = [success, rooms.length ? '' : 'No rooms match the selected filters.'].filter(Boolean);
      say(text.join(' '), success ? 'success' : '');
    } catch (error) {
      if (requestId === loadId) say(error.message, 'error');
    }
  }

  filter.addEventListener('submit', event => { event.preventDefault(); loadRooms(); });
  byId('housekeeping-logout').addEventListener('click', hotelAuth.logout);
  window.addEventListener('hotel-auth-required', hotelAuth.logout);

  async function initialize() {
    if (!hotelAuth.getCredentials()) { hotelAuth.logout(); return; }
    const account = await hotelAuth.getAccount();
    if (hotelAuth.role(account) !== 'HOUSEKEEPING') { hotelAuth.redirect(account); return; }
    byId('housekeeping-access').hidden = true;
    byId('housekeeping-app').hidden = false;
    byId('housekeeping-logout').hidden = false;
    const hotels = await hotelAuth.request('/public/hotels', { anonymous: true });
    filter.elements.hotelId.append(...hotels.map(hotel => {
      const option = new Option(hotel.name, hotel.hotelId);
      option.setAttribute('translate', 'no');
      return option;
    }));
    await loadRooms();
  }

  initialize().catch(error => {
    byId('housekeeping-access').hidden = false;
    byId('housekeeping-access').textContent = error.message;
    byId('housekeeping-logout').hidden = false;
  });
})();
