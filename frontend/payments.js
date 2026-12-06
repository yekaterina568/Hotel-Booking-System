(() => {
  const byId = id => document.getElementById(id);
  const t = (label, variables) => hotelI18n.t(label, variables);
  const filter = byId('payments-filter');
  const bookingForm = byId('payment-booking');
  const createForm = byId('payment-create');
  const rateForm = byId('payment-rate');
  const financePanel = byId('payment-finance');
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
      booking.append(button(`#${payment.bookingId}`, () => openBooking(payment.bookingId)));
      const actions = document.createElement('td');
      if (payment.state === 'PENDING') {
        const complete = button('Complete', () => changeState(payment, 'COMPLETED'));
        const fail = button('Mark failed', () => changeState(payment, 'FAILED'));
        complete.disabled = fail.disabled = working.has(payment.paymentId);
        actions.append(complete, fail);
      }
      row.append(cell(`#${payment.paymentId}`), booking, cell(hotelI18n.money(payment.amount)),
        cell(hotelI18n.status(payment.method)), cell(hotelI18n.status(payment.state)),
        cell(hotelI18n.date(payment.createdAt, { dateStyle: 'medium', timeStyle: 'short' })), actions);
      return row;
    }));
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
      renderList();
    } catch (error) {
      if (request === listRequest) listMessage.textContent = error.message || t('Could not load payments.');
    }
  }

  async function openBooking(id, clearFeedback = true) {
    const request = ++bookingRequest;
    bookingId = Number(id);
    bookingForm.elements.bookingId.value = bookingId;
    createForm.hidden = rateForm.hidden = true;
    if (clearFeedback) feedback.textContent = '';
    const finance = await hotelFinance.load(`/bookings/${bookingId}/finance`, financePanel);
    if (request !== bookingRequest || !finance) return;
    createForm.hidden = !finance.acceptsPayments;
    if (finance.acceptsPayments) createForm.elements.amount.max = finance.balanceDue;
    rateForm.hidden = accountRole !== 'ADMIN' || finance.priceStatus !== 'LEGACY_UNKNOWN';
  }

  async function changeState(payment, state) {
    const id = payment.paymentId;
    if (working.has(id)) return;
    working.add(id);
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

  async function initialize() {
    try {
      if (!hotelAuth.getCredentials()) {
        byId('payments-access').textContent = t('Sign in with a staff account to manage payments.');
        return;
      }
      accountRole = hotelAuth.role(await hotelAuth.getAccount());
      if (!['ADMIN', 'RECEPTIONIST'].includes(accountRole)) {
        byId('payments-access').textContent = t('Your account does not have access to payments.');
        return;
      }
      const home = byId('payments-home');
      home.href = accountRole === 'ADMIN' ? 'admin.html' : 'reception.html';
      home.textContent = t(accountRole === 'ADMIN' ? 'Administration' : 'Receptionist Panel');
      byId('payments-logout').hidden = false;
      byId('payments-workspace').hidden = false;
      const requested = new URLSearchParams(location.search).get('bookingId');
      if (requested && /^\d+$/.test(requested) && Number.isSafeInteger(Number(requested)) && Number(requested) > 0) {
        filter.elements.bookingId.value = requested;
        filtersFromForm();
        openBooking(requested);
      } else {
        loadPayments();
      }
    } catch (error) {
      byId('payments-access').textContent = error.message || t('Could not open payments.');
    }
  }

  initialize();
})();
