(() => {
  const byId = id => document.getElementById(id);
  const t = (label, variables) => hotelI18n.t(label, variables);
  const filter = byId('payments-filter');
  const bookingForm = byId('payment-booking');
  const createForm = byId('payment-create');
  const rateForm = byId('payment-rate');
  const financePanel = byId('payment-ledger');
  const balanceSummary = byId('payment-summary');
  const feedback = byId('payment-message');
  const listMessage = byId('payments-list-message');
  const pageSize = 12;
  const working = new Set();
  const operationKeys = new Map();
  let accountRole;
  let bookingId;
  let result;
  let page = 0;
  let search = new URLSearchParams();
  let listRequest = 0;
  let bookingRequest = 0;

  function cell(value) {
    const td = document.createElement('td');
    td.textContent = value;
    return td;
  }

  function button(label, click) {
    const element = document.createElement('button');
    element.className = 'reception-button';
    element.type = 'button';
    element.textContent = t(label);
    element.addEventListener('click', click);
    return element;
  }

  function renderList() {
    if (!result) return;
    const total = result.totalPages ?? result.page?.totalPages ?? 0;
    const data = result.content;
    listMessage.textContent = data.length ? '' : t('No payments match these filters.');
    byId('payments-page').textContent = total ? t('Page {current} of {total}', {
      current: hotelI18n.number(page + 1), total: hotelI18n.number(total)
    }) : '';
    byId('payments-previous').disabled = page === 0;
    byId('payments-next').disabled = page + 1 >= total;

    byId('payments-rows').replaceChildren(...data.map(payment => {
      const row = document.createElement('tr');
      const booking = document.createElement('td');
      const lookup = button(`#${payment.bookingId}`, () => openBooking(payment.bookingId, true, true));
      lookup.className = 'staff-id-action';
      booking.append(lookup);
      const actions = document.createElement('td');
      if (payment.state === 'PENDING') {
        const complete = button('Complete', () => changeState(payment, 'COMPLETED'));
        const fail = button('Mark failed', () => changeState(payment, 'FAILED'));
        complete.disabled = fail.disabled = working.has(payment.paymentId);
        actions.append(complete, fail);
      }
      row.append(cell(`#${payment.paymentId}`), booking, cell(hotelI18n.money(payment.amount)),
        cell(hotelI18n.status(payment.method)), statusCell(payment.state),
        cell(hotelI18n.date(payment.createdAt, { dateStyle: 'medium', timeStyle: 'short' })), actions);
      return row;
    }));
  }

  function statusCell(state) {
    const td = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'staff-status';
    badge.dataset.state = state;
    badge.textContent = hotelI18n.status(state);
    td.append(badge);
    return td;
  }

  function saveView() {
    const url = new URL(location.href);
    if (bookingId) url.searchParams.set('bookingId', bookingId);
    if (search.has('bookingId') || bookingId) url.searchParams.set('filterBookingId', search.get('bookingId') || '');
    else url.searchParams.delete('filterBookingId');
    if (search.has('state')) url.searchParams.set('state', search.get('state'));
    else url.searchParams.delete('state');
    if (page > 0) url.searchParams.set('page', page);
    else url.searchParams.delete('page');
    history.replaceState(history.state, '', url);
  }

  function showBalance(finance) {
    balanceSummary.replaceChildren(...[
      ['Agreed booking total', finance.bookingTotal], ['Completed payments', finance.completedPayments],
      ['Completed refunds', finance.completedRefunds], ['Amount to settle', finance.balanceDue, 'staff-balance']
    ].map(([title, value, className]) => {
      const box = document.createElement('div');
      if (className) box.className = className;
      const heading = document.createElement('dt');
      heading.textContent = title;
      const amount = document.createElement('dd');
      amount.textContent = value == null ? '—' : hotelI18n.money(value);
      box.append(heading, amount);
      return box;
    }));
    balanceSummary.hidden = false;
  }

  async function loadPayments(nextPage = page) {
    const request = ++listRequest;
    const params = new URLSearchParams(search);
    params.set('page', nextPage);
    params.set('size', pageSize);
    byId('payments-previous').disabled = byId('payments-next').disabled = true;
    listMessage.textContent = t('Loading payments…');
    try {
      const response = await hotelAuth.request(`/payments?${params}`);
      if (request !== listRequest) return;
      page = nextPage;
      result = response;
      saveView();
      renderList();
    } catch (error) {
      if (request === listRequest) listMessage.textContent = error.message || t('Could not load payments.');
    }
  }

  async function openBooking(id, clearFeedback = true, reveal = false) {
    const request = ++bookingRequest;
    bookingId = Number(id);
    bookingForm.elements.bookingId.value = bookingId;
    createForm.hidden = rateForm.hidden = true;
    byId('payment-booking-placeholder').hidden = true;
    balanceSummary.hidden = true;
    byId('payment-ledger-panel').hidden = false;
    if (clearFeedback) feedback.textContent = '';
    const finance = await hotelFinance.load(`/bookings/${bookingId}/finance`, financePanel);
    if (request !== bookingRequest) return;
    if (!finance) {
      byId('payment-ledger-panel').open = true;
      return;
    }
    saveView();
    showBalance(finance);
    createForm.hidden = !finance.acceptsPayments;
    if (finance.acceptsPayments) createForm.elements.amount.max = finance.balanceDue;
    rateForm.hidden = accountRole !== 'ADMIN' || finance.priceStatus !== 'LEGACY_UNKNOWN';
    if (reveal) {
      bookingForm.elements.bookingId.focus();
    }
  }

  async function changeState(payment, state) {
    const id = payment.paymentId;
    if (working.has(id)) return;
    working.add(id);
    const failed = state === 'FAILED';
    const title = failed ? 'Mark payment as failed?' : 'Confirm payment completion';
    const confirmation = failed ? 'Mark the {amount} payment for booking #{id} as failed?' :
      'Record {amount} as received for booking #{id}?';
    const message = t(confirmation, { amount: hotelI18n.money(payment.amount), id: payment.bookingId });
    const confirmed = await hotelStaff.confirm(title, message, failed ? 'Mark failed' : 'Complete', { danger: failed });
    if (!confirmed) {
      working.delete(id);
      return;
    }
    renderList();
    try {
      await hotelAuth.request(`/payments/${id}/status`, { method: 'PATCH', body: { state } });
      await Promise.all([loadPayments(), payment.bookingId === bookingId && openBooking(bookingId, false)]);
      listMessage.textContent = t(state === 'COMPLETED' ? 'Payment completed.' : 'Payment marked failed.');
    } catch (error) {
      listMessage.textContent = error.message || t('Could not update the payment.');
    } finally {
      working.delete(id);
      if (result) {
        const message = listMessage.textContent;
        renderList();
        listMessage.textContent = message;
      }
    }
  }

  function filtersFromForm() {
    search = new URLSearchParams([...new FormData(filter)].filter(([, value]) => value !== ''));
    loadPayments(0);
  }

  filter.addEventListener('submit', event => {
    event.preventDefault();
    filtersFromForm();
  });
  filter.addEventListener('reset', () => queueMicrotask(filtersFromForm));
  byId('payments-previous').addEventListener('click', () => loadPayments(page - 1));
  byId('payments-next').addEventListener('click', () => loadPayments(page + 1));
  bookingForm.addEventListener('submit', event => {
    event.preventDefault();
    openBooking(bookingForm.elements.bookingId.value);
  });

  createForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = createForm.querySelector('[type=submit]');
    if (submit.disabled) return;
    const id = bookingId;
    const { amount, method } = Object.fromEntries(new FormData(createForm));
    const operation = JSON.stringify([id, Number(amount), method]);
    if (!operationKeys.has(operation)) operationKeys.set(operation, crypto.randomUUID());
    submit.disabled = true;
    try {
      await hotelAuth.request('/payments', {
        method: 'POST', body: { bookingId: id, amount: Number(amount), method, idempotencyKey: operationKeys.get(operation) }
      });
      operationKeys.delete(operation);
      createForm.reset();
      await Promise.all([loadPayments(0), id === bookingId && openBooking(id, false)]);
      feedback.textContent = t('Pending payment recorded.');
    } catch (error) {
      feedback.textContent = error.message || t('Could not record the payment.');
    } finally {
      submit.disabled = false;
    }
  });

  rateForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = rateForm.querySelector('[type=submit]');
    if (submit.disabled) return;
    const id = bookingId;
    submit.disabled = true;
    const rate = Object.fromEntries(new FormData(rateForm));
    try {
      await hotelAuth.request(`/admin/bookings/${id}/rate`, { method: 'PATCH', body: rate });
      rateForm.reset();
      if (id === bookingId) await openBooking(id, false);
      feedback.textContent = t('Booking rate confirmed.');
    } catch (error) {
      feedback.textContent = error.message || t('Could not confirm the rate.');
    } finally {
      submit.disabled = false;
    }
  });

  window.addEventListener('hotel-language-change', renderList);
  window.addEventListener('hotel-auth-required', hotelAuth.logout);
  byId('payments-logout').addEventListener('click', hotelAuth.logout);

  function bookingOrigin(target) {
    if (!target) return '';
    try {
      const url = new URL(target, location.href);
      if (url.origin !== location.origin || url.username || url.password) return '';
      const routes = accountRole === 'ADMIN' ? ['admin.html', 'reception.html', 'front-desk.html'] : ['reception.html'];
      return routes.some(route => new URL(route, location.href).pathname === url.pathname) ? url.href : '';
    } catch {
      return '';
    }
  }

  async function initialize() {
    try {
      if (!hotelAuth.getCredentials()) {
        byId('payments-access').textContent = t('Sign in with a staff account to manage payments.');
        return;
      }
      const account = await hotelAuth.getAccount();
      accountRole = hotelAuth.role(account);
      if (!['ADMIN', 'RECEPTIONIST'].includes(accountRole)) {
        byId('payments-access').textContent = t('Your account does not have access to payments.');
        return;
      }
      hotelStaff.setAccount(account);
      const params = new URLSearchParams(location.search);
      const previousBooking = bookingOrigin(params.get('returnTo'));
      const home = byId('payments-home');
      home.href = previousBooking || (accountRole === 'ADMIN' ? 'admin.html' : 'reception.html');
      home.textContent = t(previousBooking ? 'Back to booking' : 'Back to workspace');
      byId('payments-logout').hidden = false;
      byId('payments-workspace').hidden = false;
      const requested = hotelStaff.selectedBooking();
      const filteredBooking = params.has('filterBookingId') ? params.get('filterBookingId') : requested;
      if (filteredBooking && /^\d+$/.test(filteredBooking)) filter.elements.bookingId.value = filteredBooking;
      if (['PENDING', 'COMPLETED', 'FAILED'].includes(params.get('state'))) filter.elements.state.value = params.get('state');
      search = new URLSearchParams([...new FormData(filter)].filter(([, value]) => value !== ''));
      const savedPage = Number(params.get('page'));
      loadPayments(Number.isSafeInteger(savedPage) && savedPage >= 0 && savedPage < 10000 ? savedPage : 0);
      if (requested) openBooking(requested);
    } catch (error) {
      byId('payments-access').textContent = error.message || t('Could not open payments.');
    }
  }

  initialize();
})();
