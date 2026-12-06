(() => {
  const byId = id => document.getElementById(id);
  const filter = byId('housekeeping-filters');
  const list = byId('housekeeping-rooms');
  const notice = byId('housekeeping-message');
  const summary = byId('housekeeping-summary');
  const states = ['DIRTY', 'CLEANING', 'CLEANED'];
  let inventory = [];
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

  function statusBadge(state) {
    const badge = element('span', hotelI18n.status(state));
    badge.className = 'staff-status';
    badge.dataset.state = state;
    return badge;
  }

  function showRoom(room) {
    const row = element('article');
    row.className = 'staff-room-card';
    const info = element('div');
    const heading = element('header');
    heading.append(element('strong', hotelI18n.t('Room {number}', { number: room.roomNumber })), statusBadge(room.cleaningState));
    const hotel = element('p', room.hotelName);
    hotel.translate = false;
    info.append(heading, hotel, element('p', hotelI18n.status(room.roomType)));

    const form = element('form');
    const label = element('label', 'Cleaning state');
    const state = element('select');
    state.append(...states.map(value => new Option(hotelI18n.status(value), value)));
    state.value = room.cleaningState;
    label.append(state);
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
        await loadRooms('Room cleaning state updated.', room.roomId);
      } catch (error) {
        say(error.message, 'error');
      } finally {
        state.disabled = false;
        update.disabled = state.value === room.cleaningState;
      }
    });
    form.append(label, update);
    row.append(info, form);
    row.dataset.roomId = room.roomId;
    return row;
  }

  function renderInventory(success = '', focusRoom = 0) {
    const selectedState = filter.elements.state.value;
    const counts = { DIRTY: 0, CLEANING: 0, CLEANED: 0 };
    inventory.forEach(room => { counts[room.cleaningState]++; });
    summary.replaceChildren(...states.map(state => {
      const control = element('button');
      control.type = 'button';
      control.setAttribute('aria-pressed', String(selectedState === state));
      control.append(element('strong', hotelI18n.number(counts[state])), statusBadge(state));
      control.addEventListener('click', () => {
        filter.elements.state.value = selectedState === state ? '' : state;
        hotelStaff.remember('housekeeping', { hotelId: filter.elements.hotelId.value, state: filter.elements.state.value });
        renderInventory();
        summary.querySelector(`[data-state="${state}"]`)?.parentElement.focus();
      });
      return control;
    }));
    const rooms = selectedState ? inventory.filter(room => room.cleaningState === selectedState) : inventory;
    list.replaceChildren(...rooms.map(showRoom));
    const scope = filter.elements.hotelId.value ? 'Showing all rooms for the selected hotel.' : 'Showing all rooms across hotels.';
    byId('housekeeping-count-scope').textContent = scope;
    const text = [success, rooms.length ? '' : 'No rooms match the selected filters.'].filter(Boolean);
    say(text.join(' '), success ? 'success' : '');
    if (focusRoom) (list.querySelector(`[data-room-id="${focusRoom}"] select`) || filter.elements.state).focus();
  }

  async function loadRooms(success = '', focusRoom = 0) {
    const requestId = ++loadId;
    const hotelId = filter.elements.hotelId.value;
    const state = filter.elements.state.value;
    const query = new URLSearchParams(hotelId ? { hotelId } : {});
    hotelStaff.remember('housekeeping', { hotelId, state });
    say('Loading rooms…');
    try {
      const rooms = await hotelAuth.request('/housekeeping/rooms?' + query);
      if (requestId !== loadId) return;
      inventory = rooms;
      renderInventory(success, focusRoom);
    } catch (error) {
      if (requestId === loadId) say(error.message, 'error');
    }
  }

  filter.addEventListener('submit', event => { event.preventDefault(); loadRooms(); });
  byId('housekeeping-logout').addEventListener('click', hotelAuth.logout);
  window.addEventListener('hotel-auth-required', hotelAuth.logout);

  async function initialize() {
    if (!hotelAuth.getCredentials()) {
      location.replace('sign-in.html?mode=staff');
      return;
    }
    const account = await hotelAuth.getAccount();
    if (hotelAuth.role(account) !== 'HOUSEKEEPING') { hotelAuth.redirect(account); return; }
    hotelStaff.setAccount(account);
    byId('housekeeping-access').hidden = true;
    byId('housekeeping-app').hidden = false;
    byId('housekeeping-logout').hidden = false;
    const hotels = await hotelAuth.request('/public/hotels', { anonymous: true });
    filter.elements.hotelId.append(...hotels.map(hotel => {
      const option = new Option(hotel.name, hotel.hotelId);
      option.translate = false;
      return option;
    }));
    const saved = hotelStaff.remember('housekeeping');
    if (saved && [...filter.elements.hotelId.options].some(option => option.value === saved.hotelId)) {
      filter.elements.hotelId.value = saved.hotelId;
      filter.elements.state.value = saved.state;
    }
    await loadRooms();
  }

  initialize().catch(error => {
    byId('housekeeping-access').hidden = false;
    byId('housekeeping-access').textContent = error.message;
    byId('housekeeping-logout').hidden = false;
  });
})();
