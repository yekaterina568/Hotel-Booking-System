(() => {
  const byId = id => document.getElementById(id);
  const { request } = hotelAuth;
  const { t, date, dateRange, number, money, status } = hotelI18n;
  const query = new URLSearchParams(location.search);
  const views = ['overview', 'bookings', 'booking', 'profile', 'password', 'reviews'];
  const scopes = ['all', 'upcoming', 'past', 'cancelled'];
  const oldSections = { '#guest-stays': 'bookings', '#guest-profile': 'profile', '#guest-reviews': 'reviews' };
  const id = query.get('bookingId');
  const requestedView = query.get('section') || oldSections[location.hash] || (id ? 'booking' : 'overview');
  const view = views.includes(requestedView) ? requestedView : 'overview';
  const scope = scopes.includes(query.get('scope')) ? query.get('scope') : 'all';
  const page = Math.max(1, Number(query.get('page')) || 1);
  const pageSize = 8;
  const bookingPath = /^\d{1,18}$/u.test(id || '') ? `/me/bookings/${id}` : null;
  const dialog = byId('guest-cancel-dialog');
  const confirm = byId('guest-cancel-confirm');
  let zone = 'Asia/Almaty';
  let dialogRequest = 0;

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
    node.hidden = !text;
  }

  function link(label, href, className = 'account-button quiet') {
    const anchor = element('a', label, className);
    anchor.href = href;
    return anchor;
  }

  function accountUrl(section, values = {}) {
    const parameters = new URLSearchParams({ section, ...values });
    return 'guest.html?' + parameters;
  }

  function detailUrl(bookingId, count = 1) {
    return accountUrl('booking', { bookingId, scope, page: count });
  }

  function tableRows(container, rows) {
    container.replaceChildren(...rows.flatMap(([label, value]) => [
      element('dt', label), element('dd', value ?? '—')
    ]));
  }

  function updateIdentity(profile) {
    byId('guest-name').textContent = `${profile.firstName} ${profile.lastName}`;
    byId('guest-avatar').textContent = [profile.firstName, profile.lastName]
      .map(part => (part || '').trim().slice(0, 1).toLocaleUpperCase()).join('');
  }

  function showProfile(profile) {
    const form = byId('guest-profile-form');
    for (const field of ['firstName', 'lastName', 'phoneNum']) form.elements[field].value = profile[field] || '';
    byId('guest-profile-summary').textContent = t('Username: {username} · Passport: {passport}', {
      username: profile.username, passport: profile.passportMasked
    });
  }

  function badge(key, node = element('span', null, 'account-status')) {
    node.textContent = status(key);
    node.dataset.status = key.toLowerCase();
    node.hidden = false;
    return node;
  }

  function tripCard(booking, actionLabel = 'View details', count = 1, addBalance = false) {
    const card = element('article', null, 'account-trip');
    const body = element('div', null, 'account-trip-copy');
    const title = element('h3', booking.hotel.name);
    title.translate = false;
    const reference = element('p', t('Booking #{id}', { id: booking.bookingId }), 'account-help');
    const stay = dateRange(new Date(booking.expectedArrival), new Date(booking.expectedDeparture),
      { dateStyle: 'medium', timeZone: zone });
    body.append(reference, title, element('p', `${stay} · ${status(booking.room.roomType)}`));
    if (addBalance) {
      const balance = element('p', 'Loading balance…', 'account-help');
      body.append(balance);
      request(`/me/bookings/${booking.bookingId}/finance`).then(finance => {
        balance.textContent = t('Balance due: {amount}', { amount: money(finance.balanceDue) });
      }).catch(() => { balance.textContent = 'Balance unavailable'; });
    }
    const side = element('div', null, 'account-trip-side');
    side.append(badge(booking.state), element('strong', money(booking.totalPrice)),
      link(actionLabel, detailUrl(booking.bookingId, count)));
    card.append(body, side);
    return card;
  }

  async function loadOverview() {
    const summary = await request('/me/summary');
    byId('guest-summary').textContent = t('Welcome, {name}.', { name: summary.firstName });
    const candidate = summary.currentStay || summary.nextStay;
    byId('guest-next-stay').replaceChildren(candidate ? tripCard(candidate) : element('p', 'You have no upcoming stays.'));
    const metrics = [
      ['Upcoming stays', summary.upcomingStays], ['Completed stays', summary.completedStays], ['Nights stayed', summary.nightsStayed]
    ];
    byId('guest-metrics').replaceChildren(...metrics.map(([label, value]) => {
      const group = element('div');
      group.append(element('dt', label), element('dd', number(value)));
      return group;
    }));
  }

  async function loadBookings() {
    message('guest-stays-message', 'Loading bookings…');
    try {
      const bookings = await request('/me/bookings?' + new URLSearchParams({ scope }));
      const pages = Math.max(1, Math.ceil(bookings.length / pageSize));
      const current = Math.min(Math.floor(page), pages);
      const first = (current - 1) * pageSize;
      byId('guest-stay-list').replaceChildren(...bookings.slice(first, first + pageSize)
        .map(booking => tripCard(booking, 'View details', current, true)));
      const navigation = byId('guest-booking-pages');
      navigation.replaceChildren();
      if (pages > 1) {
        if (current > 1) navigation.append(link('Previous', accountUrl('bookings', { scope, page: current - 1 })));
        navigation.append(element('span', t('Page {current} of {total}', { current: number(current), total: number(pages) })));
        if (current < pages) navigation.append(link('Next', accountUrl('bookings', { scope, page: current + 1 })));
      }
      message('guest-stays-message', bookings.length ? '' : 'No bookings in this view.');
    } catch (error) {
      message('guest-stays-message', error.message, 'error');
    }
  }

  async function loadReviews() {
    message('guest-reviews-message', 'Loading reviews…');
    try {
      const [reviews, summary] = await Promise.all([request('/me/reviews'), request('/me/summary')]);
      byId('guest-awaiting-review').replaceChildren(...summary.awaitingReview.map(booking => tripCard(booking, 'Write a review')));
      byId('guest-review-list').replaceChildren(...reviews.map(review => {
        const card = element('article', null, 'account-card account-review');
        const hotel = element('h2', review.hotelName);
        hotel.translate = false;
        const comment = element('p', review.comment);
        comment.translate = false;
        card.append(hotel, badge(review.status), comment,
          element('p', `${number(review.rating)}/5 · ${date(review.createdAt, { dateStyle: 'medium', timeZone: zone })}`, 'account-help'));
        return card;
      }));
      message('guest-reviews-message', reviews.length ? '' : 'You have no reviews yet.');
    } catch (error) {
      message('guest-reviews-message', error.message, 'error');
    }
  }

  function refundPreview(preview) {
    return t('Refund policy: {percent}% · Available refund: {amount}', {
      percent: number(preview.refundPercent), amount: money(preview.refundAmount)
    });
  }

  async function loadDetail(success = '') {
    if (!bookingPath) {
      message('guest-detail-message', 'The requested record was not found.', 'error');
      return;
    }
    message('guest-detail-message', 'Loading booking…');
    try {
      const { booking, history, cancellation, keycardActive } = await request(bookingPath);
      byId('guest-detail-heading').textContent = t('Booking #{id}', { id: booking.bookingId });
      byId('guest-detail-place').textContent = [booking.hotel.name, booking.hotel.city, booking.hotel.address].filter(Boolean).join(' · ');
      badge(booking.state, byId('guest-detail-status'));
      const hotelDate = dateTime => date(dateTime, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone });
      const room = t('Room {number} · {type}', { number: number(booking.room.roomNumber), type: status(booking.room.roomType) });
      tableRows(byId('guest-detail-values'), [
        ['Room', room], ['Expected arrival', hotelDate(booking.expectedArrival)],
        ['Expected departure', hotelDate(booking.expectedDeparture)], ['Nights', number(booking.nights)],
        ['Room key', keycardActive ? 'Active' : 'Inactive']
      ]);
      byId('guest-history-section').hidden = !history.length;
      byId('guest-history').replaceChildren(...history.map(entry => element('li',
        `${status(entry.from)} → ${status(entry.to)} · ${hotelDate(entry.changedAt)}`)));
      byId('guest-cancel-section').hidden = !cancellation;
      if (cancellation) {
        byId('guest-cancel-preview').textContent = refundPreview(cancellation);
        byId('guest-cancel-rule').textContent = hotelI18n.reason(cancellation.rule);
      }
      byId('guest-review-form').hidden = !booking.canReview;
      message('guest-detail-message', success, success ? 'success' : '');
      const finance = await window.hotelFinance.load(bookingPath + '/finance', byId('guest-finance'));
      byId('guest-finance-section').hidden = false;
      tableRows(byId('guest-payment-summary'), [
        ['Agreed booking total', money(finance?.bookingTotal ?? booking.totalPrice)],
        ['Completed payments', money(finance?.completedPayments)],
        ['Completed refunds', money(finance?.completedRefunds)],
        ['Balance due', money(finance?.balanceDue)]
      ]);
    } catch (error) {
      message('guest-detail-message', error.message, 'error');
    }
  }

  function submit(form, target, callback, enable = () => true) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('[type="submit"]');
      if (button.disabled) return;
      button.disabled = true;
      try {
        const text = await callback(Object.fromEntries(new FormData(form)));
        if (text) message(target, text, 'success');
      } catch (error) {
        message(target, error.message, 'error');
      } finally {
        button.disabled = !enable();
      }
    });
  }

  byId('guest-cancel-open').addEventListener('click', async () => {
    const refresh = ++dialogRequest;
    confirm.disabled = true;
    byId('cancel-dialog-copy').textContent = 'Checking cancellation terms…';
    message('cancel-dialog-error');
    dialog.showModal();
    try {
      const { cancellation } = await request(bookingPath);
      if (refresh !== dialogRequest) return;
      byId('cancel-dialog-copy').textContent = cancellation ? refundPreview(cancellation) : 'This booking can no longer be cancelled.';
      confirm.disabled = !cancellation;
    } catch (error) {
      if (refresh === dialogRequest) message('cancel-dialog-error', error.message, 'error');
    }
  });
  byId('guest-cancel-dismiss').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { dialogRequest++; });
  submit(byId('guest-cancel-form'), 'cancel-dialog-error', async () => {
    const result = await request(bookingPath + '/cancel', { method: 'POST' });
    dialog.close();
    await loadDetail(t('Booking cancelled. Available refund: {amount}', { amount: money(result.refund?.refundAmount) }));
  }, () => dialog.open);

  submit(byId('guest-profile-form'), 'guest-profile-message', async fields => {
    const profile = await request('/me/profile', { method: 'PUT', body: fields });
    showProfile(profile);
    updateIdentity(profile);
    return 'Your profile was updated.';
  });
  submit(byId('guest-password-form'), 'guest-password-message', async fields => {
    const { username } = hotelAuth.getCredentials();
    await request('/me/password', { method: 'POST', body: fields });
    hotelAuth.setCredentials({ username, password: fields.newPassword });
    byId('guest-password-form').reset();
    return 'Your password was changed.';
  });
  submit(byId('guest-review-form'), 'guest-detail-message', async fields => {
    await request('/me/reviews', { method: 'POST', body: { bookingId: Number(id), rating: Number(fields.rating), comment: fields.comment } });
    byId('guest-review-form').reset();
    await loadDetail('Review submitted for moderation.');
  });
  byId('guest-scope').value = scope;
  byId('guest-booking-filters').addEventListener('submit', event => event.preventDefault());
  byId('guest-scope').addEventListener('change', event => {
    location.assign(accountUrl('bookings', { scope: event.target.value }));
  });
  byId('booking-back').href = accountUrl('bookings', { scope, page: Math.floor(page) });
  byId('guest-logout').addEventListener('click', hotelAuth.logout);

  function requireSignIn() {
    location.replace(hotelAuth.signInLink(location.pathname + location.search));
  }
  window.addEventListener('hotel-auth-required', requireSignIn);

  async function initialize() {
    if (!hotelAuth.getCredentials()) { requireSignIn(); return; }
    const account = await hotelAuth.getAccount();
    if (hotelAuth.role(account) !== 'GUEST') { hotelAuth.redirect(account); return; }
    const [profile, timing] = await Promise.all([
      request('/me/profile'), request('/public/stay-settings', { anonymous: true })
    ]);
    zone = timing.zone;
    updateIdentity(profile);
    byId('guest-access').hidden = true;
    byId('guest-app').hidden = false;
    document.querySelector(`[data-account-view="${view}"]`).hidden = false;
    document.querySelector(`[data-account-section="${view === 'booking' ? 'bookings' : view}"]`)
      .setAttribute('aria-current', 'page');
    if (view === 'overview') await loadOverview();
    if (view === 'bookings') await loadBookings();
    if (view === 'booking') await loadDetail();
    if (view === 'profile') showProfile(profile);
    if (view === 'reviews') await loadReviews();
  }

  initialize().catch(error => message('guest-access', error.message, 'error'));
})();
