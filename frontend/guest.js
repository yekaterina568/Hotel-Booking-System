(() => {
  const byId = id => document.getElementById(id);
  const request = hotelAuth.request;
  const { date, money, status, t } = hotelI18n;
  const detail = byId('guest-detail');
  const search = byId('guest-search');
  const scope = byId('guest-scope');
  const profile = byId('guest-profile-form');
  const cancel = byId('guest-cancel-form');
  const review = byId('guest-review-form');
  let zone;
  let bookingRequest = 0;
  let listRequest = 0;
  let searchRequest = 0;
  let selectedBooking;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function message(target, text = '', tone = '') {
    const node = byId(target);
    node.textContent = text;
    node.dataset.tone = tone;
  }

  function action(text, handler) {
    const button = element('button', text, 'btn btn-secondary');
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  }

  function item(heading, description, control) {
    const card = element('article', null, 'role-item');
    const copy = element('div');
    copy.append(element('strong', heading), element('p', description, 'role-muted'));
    card.append(copy);
    if (control) card.append(control);
    return card;
  }

  function hotelDate(value, includeTime = false) {
    return date(value, { dateStyle: 'medium', timeZone: zone, ...(includeTime ? { timeStyle: 'short' } : {}) });
  }

  function nextDay(value) {
    const day = new Date(value + 'T00:00:00Z');
    day.setUTCDate(day.getUTCDate() + 1);
    return day.toISOString().slice(0, 10);
  }

  function setDates(today) {
    const { from, to } = search.elements;
    from.min = today;
    from.value ||= today;
    to.min = nextDay(from.value);
    to.value ||= to.min;
  }

  function loadHotels(hotels) {
    const select = search.elements.hotelId;
    select.replaceChildren(...hotels.map(hotel => {
      const option = new Option(hotel.name, hotel.hotelId);
      option.translate = false;
      return option;
    }));
    if (!hotels.length) message('guest-book-message', 'No hotels are available.');
  }

  function showProfile(current) {
    for (const key of ['firstName', 'lastName', 'phoneNum']) profile.elements[key].value = current[key];
    byId('guest-profile-summary').textContent = t('Username: {username} · Passport: {passport}', {
      username: current.username, passport: current.passportMasked
    });
  }

  async function refreshSummary() {
    const summary = await request('/me/summary');
    byId('guest-summary').textContent = t('Welcome, {name}. Upcoming stays: {upcoming} · Completed stays: {completed}', {
      name: summary.firstName, upcoming: summary.upcomingStays, completed: summary.completedStays
    });
  }

  async function loadBookings() {
    const loadId = ++listRequest;
    message('guest-stays-message', 'Loading bookings…');
    byId('guest-stay-list').replaceChildren();
    try {
      const bookings = await request('/me/bookings?' + new URLSearchParams({ scope: scope.value }));
      if (loadId !== listRequest) return;
      byId('guest-stay-list').replaceChildren(...bookings.map(booking => item(
        `${booking.hotel.name} · #${booking.bookingId}`,
        `${status(booking.state)} · ${hotelDate(booking.expectedArrival)} – ${hotelDate(booking.expectedDeparture)}`,
        action('View details', () => openBooking(booking.bookingId))
      )));
      message('guest-stays-message', bookings.length ? '' : 'No bookings in this view.');
    } catch (error) {
      if (loadId === listRequest) message('guest-stays-message', error.message, 'error');
    }
  }

  async function loadReviews() {
    try {
      const reviews = await request('/me/reviews');
      byId('guest-review-list').replaceChildren(...reviews.map(entry => {
        const card = item(entry.hotelName, `${status(entry.status)} · ${entry.rating}/5 · ${hotelDate(entry.createdAt)}`);
        const comment = element('p', entry.comment);
        comment.setAttribute('translate', 'no');
        card.firstChild.append(comment);
        return card;
      }));
      message('guest-reviews-message', reviews.length ? '' : 'You have no reviews yet.');
    } catch (error) {
      message('guest-reviews-message', error.message, 'error');
    }
  }

  function resetDetails() {
    cancel.hidden = true;
    review.hidden = true;
    byId('guest-history-section').hidden = true;
    byId('guest-detail-values').replaceChildren();
    byId('guest-history').replaceChildren();
    byId('guest-finance').replaceChildren();
  }

  async function openBooking(id, success = '') {
    const loadId = ++bookingRequest;
    selectedBooking = id;
    resetDetails();
    message('guest-detail-message', 'Loading booking…');
    if (!detail.open) detail.showModal();
    try {
      const result = await request(`/me/bookings/${id}`);
      if (loadId !== bookingRequest) return;
      const { booking } = result;
      byId('guest-detail-heading').textContent = t('Booking #{id}', { id });
      byId('guest-detail-values').append(...[
        ['Hotel', booking.hotel.name], ['Room number', booking.room.roomNumber], ['Room type', status(booking.room.roomType)],
        ['Status', status(booking.state)], ['Expected arrival', hotelDate(booking.expectedArrival, true)],
        ['Expected departure', hotelDate(booking.expectedDeparture, true)], ['Nights', booking.nights]
      ].flatMap(([label, value]) => [element('dt', label), element('dd', value ?? '—')]));
      window.hotelFinance.load(`/me/bookings/${id}/finance`, byId('guest-finance'));
      byId('guest-history-section').hidden = false;
      byId('guest-history').append(...result.history.map(event => element('li',
        `${status(event.from)} → ${status(event.to)} · ${hotelDate(event.changedAt, true)}`)));
      if (!result.history.length) byId('guest-history').append(element('li', 'No recorded status changes.'));
      if (result.cancellation) {
        const { refundPercent, refundAmount, rule } = result.cancellation;
        byId('guest-cancel-preview').textContent = t('Refund policy: {percent}% · Available refund: {amount}', {
          percent: refundPercent, amount: refundAmount == null ? '—' : money(refundAmount)
        });
        byId('guest-cancel-rule').textContent = hotelI18n.reason(rule);
        cancel.hidden = false;
      }
      review.hidden = !booking.canReview;
      message('guest-detail-message', success, success ? 'success' : '');
    } catch (error) {
      if (loadId === bookingRequest) message('guest-detail-message', error.message, 'error');
    }
  }

  async function registerBooking(room, dates) {
    if (!confirm(t('Book room {roomNumber} for these dates?', { roomNumber: room.roomNumber }))) return;
    byId('guest-rooms').querySelectorAll('button').forEach(button => { button.disabled = true; });
    try {
      await request('/me/bookings', {
        method: 'POST', body: { roomId: room.roomId, arrivalDate: dates.from, departureDate: dates.to }
      });
      byId('guest-rooms').replaceChildren();
      message('guest-book-message', 'Booking created. You can find it in My bookings.', 'success');
      scope.value = 'all';
      await Promise.all([loadBookings(), refreshSummary()]);
    } catch (error) {
      message('guest-book-message', error.message, 'error');
    } finally {
      byId('guest-rooms').querySelectorAll('button').forEach(button => { button.disabled = false; });
    }
  }

  function submit(form, target, handle) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      if (button.disabled) return;
      button.disabled = true;
      message(target);
      try {
        await handle(Object.fromEntries(new FormData(form)));
      } catch (error) {
        message(target, error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
  }

  submit(search, 'guest-book-message', async fields => {
    const loadId = ++searchRequest;
    byId('guest-rooms').replaceChildren();
    message('guest-book-message', 'Loading available rooms…');
    const parameters = new URLSearchParams(Object.entries(fields).filter(([, value]) => value));
    const result = await request('/me/availability?' + parameters);
    if (loadId !== searchRequest) return;
    zone = result.zone;
    const nights = Math.round((new Date(fields.to) - new Date(fields.from)) / 86400000);
    byId('guest-rooms').replaceChildren(...result.rooms.map(room => item(
      t('Room {number} · {type}', { number: room.roomNumber, type: status(room.roomType) }),
      t('{rate} per night · Estimated total {total}', { rate: money(room.pricePerNight), total: money(room.pricePerNight * nights) }),
      action('Book this room', () => registerBooking(room, fields))
    )));
    message('guest-book-message', result.rooms.length ? '' : 'No rooms are available for these filters.');
  });
  search.addEventListener('change', event => {
    if (event.target === search.elements.from && search.elements.from.value) {
      const { from, to } = search.elements;
      to.min = nextDay(from.value);
      if (!to.value || to.value < to.min) to.value = to.min;
    }
    byId('guest-rooms').replaceChildren();
    searchRequest++;
    message('guest-book-message');
  });
  submit(profile, 'guest-profile-message', async fields => {
    showProfile(await request('/me/profile', { method: 'PUT', body: fields }));
    message('guest-profile-message', 'Your profile was updated.', 'success');
    await refreshSummary();
  });
  submit(byId('guest-password-form'), 'guest-password-message', async fields => {
    await request('/me/password', { method: 'POST', body: fields });
    const { username } = hotelAuth.getCredentials();
    hotelAuth.setCredentials({ username, password: fields.newPassword });
    byId('guest-password-form').reset();
    message('guest-password-message', 'Your password was changed.', 'success');
  });
  submit(cancel, 'guest-detail-message', async () => {
    const id = selectedBooking;
    if (!confirm(t('Cancel this booking?'))) return;
    const result = await request(`/me/bookings/${id}/cancel`, { method: 'POST' });
    if (detail.open && selectedBooking === id) {
      await openBooking(id, t('Booking cancelled. Available refund: {amount}', {
        amount: result.refund?.refundAmount == null ? '—' : money(result.refund.refundAmount)
      }));
    }
    await Promise.all([loadBookings(), refreshSummary()]);
  });
  submit(review, 'guest-detail-message', async fields => {
    const id = selectedBooking;
    await request('/me/reviews', {
      method: 'POST', body: { bookingId: id, rating: Number(fields.rating), comment: fields.comment }
    });
    review.reset();
    if (detail.open && selectedBooking === id) await openBooking(id, 'Review submitted for moderation.');
    await Promise.all([loadReviews(), loadBookings()]);
  });
  scope.addEventListener('change', loadBookings);
  detail.querySelector('[data-close]').addEventListener('click', () => detail.close());
  detail.addEventListener('close', () => { bookingRequest++; review.reset(); });
  byId('guest-logout').addEventListener('click', hotelAuth.logout);
  window.addEventListener('hotel-auth-required', hotelAuth.logout);

  async function initialize() {
    if (!hotelAuth.getCredentials()) { hotelAuth.logout(); return; }
    const account = await hotelAuth.getAccount();
    if (hotelAuth.role(account) !== 'GUEST') { hotelAuth.redirect(account); return; }
    const [current, hotels, timing] = await Promise.all([
      request('/me/profile'), request('/me/hotels'), request('/me/availability')
    ]);
    zone = timing.zone;
    setDates(timing.today);
    showProfile(current);
    loadHotels(hotels);
    byId('guest-access').hidden = true;
    byId('guest-app').hidden = false;
    byId('guest-logout').hidden = false;
    await Promise.all([refreshSummary(), loadBookings(), loadReviews()]);
  }

  initialize().catch(error => {
    byId('guest-access').hidden = false;
    message('guest-access', error.message, 'error');
    byId('guest-logout').hidden = false;
  });
})();
