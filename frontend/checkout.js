(() => {
  const { element, link, url, positiveId, nights, dateLabel, cleanParams } = hotelSite;
  const params = cleanParams();
  const query = new URLSearchParams(location.search);
  const chosen = { hotelId: params.hotelId, roomId: params.roomId, from: params.from, to: params.to, q: params.q, city: params.city };
  const duration = nights(params.from, params.to);
  const hotelPage = url('hotel.html', { hotelId: params.hotelId, from: params.from, to: params.to, q: params.q, city: params.city });
  const changeLink = params.hotelId ? hotelPage : url('hotels.html', { q: params.q, city: params.city, from: params.from, to: params.to });
  const status = document.querySelector('[data-checkout-status]');
  const layout = document.querySelector('[data-checkout-layout]');
  const success = document.querySelector('[data-checkout-success]');
  const profileState = document.querySelector('[data-checkout-profile-state]');
  const signIn = document.querySelector('[data-checkout-sign-in]');
  const profileView = document.querySelector('[data-checkout-profile]');
  const warning = document.querySelector('[data-checkout-error]');
  const form = document.querySelector('[data-checkout-submit]');
  const submit = form.querySelector('button[type="submit"]');
  const submitLabel = form.querySelector('[data-confirm-label]');
  const availabilityUrl = url('/public/hotels/' + params.hotelId + '/availability', { from: params.from, to: params.to });
  const conflict = 'This room is no longer available for the selected dates. Choose another room or change your dates.';
  let hotel;
  let room;
  let profile;
  let schedule;
  let receipt;
  let storageKey;
  let attempt;
  let busy = false;

  function historyUrl(step, bookingId = '') {
    return url('checkout.html', { ...chosen, step: step > 1 ? step : '', bookingId });
  }

  const returnTo = historyUrl(2);
  document.querySelector('[data-checkout-login]').href = url('sign-in.html', { returnTo });
  document.querySelector('[data-checkout-register]').href = url('sign-in.html', { mode: 'register', returnTo });
  document.querySelectorAll('[data-checkout-hotel-link]').forEach(anchor => { anchor.href = changeLink; });

  function message(node, text, type = '', action) {
    node.replaceChildren(element('span', text));
    node.dataset.kind = type;
    node.hidden = !text;
    if (action) node.append(action);
  }

  function backToHotel() {
    return link('Change room or dates', changeLink, 'site-button secondary');
  }

  function details(rows) {
    const list = element('dl', null, 'site-definition');
    for (const [label, description, raw] of rows) {
      const row = element('div');
      row.append(element('dt', label), element('dd', description, null, raw));
      list.append(row);
    }
    return list;
  }

  function inHotelDate(value) {
    if (!value) return '';
    const parts = new Intl.DateTimeFormat('en', {
      timeZone: schedule?.zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date(value));
    return ['year', 'month', 'day'].map(key => parts.find(part => part.type === key).value).join('-');
  }

  function readAttempt() {
    if (!storageKey) return null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      return saved?.operationKey ? saved : null;
    } catch {
      return null;
    }
  }

  function saveAttempt(value) {
    attempt = value;
    if (!storageKey) return;
    try {
      if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
      else sessionStorage.removeItem(storageKey);
    }
    catch { /* The current page still keeps the operation key for retries. */ }
  }

  async function loadProfile() {
    if (!hotelAuth.getCredentials()) return null;
    const account = await hotelAuth.getAccount();
    if (hotelAuth.role(account) !== 'GUEST') return null;
    const value = await hotelAuth.request('/me/profile');
    storageKey = 'hotelCheckoutV2:' + [value.username, params.hotelId, params.roomId, params.from, params.to].join('|');
    attempt = readAttempt();
    return value;
  }

  function renderProfile() {
    profileState.textContent = '';
    signIn.hidden = !!profile;
    profileView.hidden = !profile;
    if (!profile) return;
    document.querySelector('[data-checkout-guest-dl]').replaceChildren(details([
      ['Name', [profile.firstName, profile.lastName].filter(Boolean).join(' '), true],
      ['Phone', profile.phoneNum || '—', true]
    ]));
  }

  function stepFromUrl() {
    const step = Number(new URLSearchParams(location.search).get('step'));
    return (step === 3 && profile) ? 3 : (step >= 2) ? 2 : 1;
  }

  function renderStep(step, focus = false) {
    if (!hotel || !room) return;
    if (step === 3 && !profile) step = 2;
    success.hidden = true;
    layout.hidden = false;
    for (const panel of document.querySelectorAll('[data-checkout-step]')) {
      panel.hidden = Number(panel.dataset.checkoutStep) !== step;
      if (!panel.hidden && focus) panel.querySelector('h2').focus();
    }
    for (const item of document.querySelectorAll('[data-progress]')) {
      const position = Number(item.dataset.progress);
      if (position === step) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.dataset.complete = String(position < step);
    }
  }

  function navigateStep(step) {
    if (busy) return;
    if (step === 3 && !profile) step = 2;
    history.pushState(null, '', historyUrl(step));
    renderStep(step, true);
  }

  function renderSelection() {
    const roomType = hotelI18n.status(room.roomType);
    const date = value => dateLabel(value);
    const estimated = room.pricePerNight == null ? '—' : hotelI18n.money(room.pricePerNight * duration);
    const preview = document.querySelector('[data-selection-preview]');
    const description = element('div', null, 'site-selection-preview');
    const icon = element('span', null, 'site-room-symbol');
    icon.setAttribute('aria-hidden', 'true');
    const labels = element('div');
    labels.append(element('strong', roomType),
      element('p', hotelI18n.t('Room {room}', { room: room.roomNumber }), 'site-muted'),
      element('p', hotel.name, null, true));
    description.append(icon, labels);
    preview.replaceChildren(description);
    const summary = document.querySelector('[data-checkout-summary]');
    summary.replaceChildren(element('h3', hotel.name, null, true), details([
      ['Check-in', date(params.from)],
      ['Check-out', date(params.to)],
      ['Room type', roomType],
      ['Nights', hotelI18n.number(duration)],
      ['Estimated total', estimated]
    ]));
    const stayTimes = document.querySelector('[data-checkout-terms]');
    stayTimes.replaceChildren(details([
      ['Check-in', date(params.from) + (schedule?.checkInTime ? ' · ' + schedule.checkInTime.slice(0, 5) : '')],
      ['Check-out', date(params.to) + (schedule?.checkOutTime ? ' · ' + schedule.checkOutTime.slice(0, 5) : '')]
    ]));
  }

  function renderReceipt(receipt, focus = false) {
    layout.hidden = true;
    status.hidden = true;
    success.hidden = false;
    const cancelled = receipt.stage === 'CANCELLED' || receipt.state === 'CANCELLED';
    success.querySelector('h2').textContent = cancelled ? 'Booking cancelled' : 'Booking confirmed';
    success.querySelector('.site-success-mark').hidden = cancelled;
    const id = receipt.bookingId;
    document.querySelector('[data-confirmed-reference]').textContent = hotelI18n.t('Booking {number} is in your account.', { number: '#' + id });
    document.querySelector('[data-confirmed-details]').replaceChildren(...details([
      ['Hotel', receipt.hotel?.name || hotel?.name || '—', true],
      ['Check-in', dateLabel(inHotelDate(receipt.expectedArrival) || params.from)],
      ['Check-out', dateLabel(inHotelDate(receipt.expectedDeparture) || params.to)],
      ['Confirmed total', hotelI18n.money(receipt.totalPrice)]
    ]).children);
    document.querySelector('[data-confirmed-booking]').href = url('guest.html', { section: 'booking', bookingId: id });
    if (focus) success.querySelector('h2').focus();
  }

  async function resumeReceipt(id) {
    if (!id || !profile) return false;
    try {
      const result = (await hotelAuth.request('/me/bookings/' + id)).booking;
      if (String(result.hotel.hotelId) !== params.hotelId || String(result.room.roomId) !== params.roomId ||
          inHotelDate(result.expectedArrival) !== params.from || inHotelDate(result.expectedDeparture) !== params.to) return false;
      receipt = result;
      if (attempt?.bookingId === id) history.replaceState(null, '', historyUrl(3, id));
      renderReceipt(receipt);
      return true;
    } catch {
      return false;
    }
  }

  async function load() {
    if (!params.hotelId || !params.roomId || duration < 1) {
      message(status, 'Select a hotel, room and dates before booking.', 'error', backToHotel());
      return;
    }
    message(status, 'Checking your selection…');
    try {
      const inventoryResult = hotelAuth.request(availabilityUrl, { anonymous: true })
        .then(inventory => ({ inventory }), error => ({ error }));
      const [hotels, staySettings, accountProfile] = await Promise.all([
        hotelAuth.request('/public/hotels', { anonymous: true }),
        hotelAuth.request('/public/stay-settings', { anonymous: true }).catch(() => null),
        loadProfile().catch(() => null)
      ]);
      profile = accountProfile;
      hotel = hotels.find(item => String(item.hotelId) === params.hotelId);
      schedule = staySettings;
      if (!hotel) {
        message(status, 'Hotel not found.', 'error', backToHotel());
        return;
      }
      const existingReceipt = positiveId(query.get('bookingId'));
      if (await resumeReceipt(existingReceipt)) return;
      if (attempt?.bookingId) saveAttempt(null);
      const { inventory, error } = await inventoryResult;
      if (error) throw error;
      schedule = inventory;
      room = inventory.rooms.find(item => String(item.roomId) === params.roomId);
      if (!room && attempt?.sent) room = attempt.room;
      if (!room) {
        message(status, conflict, 'error', backToHotel());
        return;
      }
      status.hidden = true;
      renderSelection();
      renderProfile();
      renderStep(stepFromUrl());
    } catch (error) {
      const button = element('button', 'Try again', 'site-button secondary');
      button.type = 'button';
      button.addEventListener('click', load);
      const text = error.status && error.status < 500 ? error.message : 'Could not check availability.';
      message(status, text, 'error', button);
    }
  }

  document.querySelectorAll('[data-checkout-next]').forEach(button => {
    button.addEventListener('click', () => navigateStep(Number(button.dataset.checkoutNext)));
  });

  window.addEventListener('popstate', async () => {
    const id = positiveId(new URLSearchParams(location.search).get('bookingId'));
    if (id && String(receipt?.bookingId) === id) renderReceipt(receipt, true);
    else if (!id || !(await resumeReceipt(id))) renderStep(stepFromUrl(), true);
  });

  window.addEventListener('hotel-auth-required', () => {
    profile = null;
    storageKey = undefined;
    renderProfile();
    if (!layout.hidden) renderStep(2, true);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !profile || !room) return;
    if (receipt) {
      history.pushState(null, '', historyUrl(3, receipt.bookingId));
      renderReceipt(receipt, true);
      return;
    }
    busy = true;
    submit.disabled = true;
    submit.setAttribute('aria-busy', 'true');
    submitLabel.textContent = 'Confirming booking…';
    warning.hidden = true;
    let started = false;
    try {
      if (!attempt?.sent) {
        const latest = await hotelAuth.request(availabilityUrl, { anonymous: true });
        const available = latest.rooms.find(item => String(item.roomId) === params.roomId);
        if (!available) {
          message(warning, conflict, 'error', backToHotel());
          return;
        }
        if (Number(available.pricePerNight) !== Number(room.pricePerNight)) {
          room = available;
          renderSelection();
          message(warning, 'The room rate changed. Review the updated estimate before confirming.', 'error');
          return;
        }
      }
      const key = attempt?.operationKey || crypto.randomUUID();
      const roomSnapshot = { roomId: room.roomId, roomNumber: room.roomNumber, roomType: room.roomType, pricePerNight: room.pricePerNight };
      saveAttempt({ operationKey: key, room: roomSnapshot, sent: true });
      started = true;
      const booking = await hotelAuth.request('/me/bookings', {
        method: 'POST', body: { roomId: Number(params.roomId), arrivalDate: params.from, departureDate: params.to, operationKey: key }
      });
      if (!booking?.bookingId) throw new Error('Could not confirm the booking. You can retry.');
      receipt = booking;
      saveAttempt({ ...attempt, bookingId: String(booking.bookingId) });
      history.pushState(null, '', historyUrl(3, booking.bookingId));
      renderReceipt(receipt, true);
    } catch (error) {
      if (started && error.status && error.status < 500 && ![401, 408, 429].includes(error.status)) {
        saveAttempt({ ...attempt, sent: false });
      }
      const text = error.status === 409 ? conflict :
        (error.status && error.status < 500 ? error.message : 'Could not confirm the booking. You can retry.');
      message(warning, text, 'error', error.status === 409 ? backToHotel() : undefined);
    } finally {
      busy = false;
      submit.disabled = false;
      submit.removeAttribute('aria-busy');
      submitLabel.textContent = 'Confirm booking';
    }
  });

  load();
})();
