// API_BASE_URL is declared in auth.js (loaded first); declaring it again here broke the whole script

// Состояния данных таблиц для живой фильтрации в интерфейсе
let cachedQueueData = [];
let cachedRefundsData = [];

// Общие помощники для форм бронирования
let availableRooms = [];
const moneyFormat = { format: value => hotelI18n.money(value) };
let hotelZone = 'Asia/Almaty';

function toIsoWithZone(localValue) {
  const seconds = localValue.length === 16 ? `${localValue}:00` : localValue;
  const formatter = new Intl.DateTimeFormat('en', { timeZone: hotelZone, timeZoneName: 'longOffset' });
  const offsetAt = value => formatter.formatToParts(new Date(value))
    .find(part => part.type === 'timeZoneName').value.replace('GMT', '') || '+00:00';
  const first = offsetAt(`${seconds}Z`);
  return `${seconds}${offsetAt(seconds + first)}`;
}

function countNights(arrival, departure) {
  const firstDay = Date.parse(arrival.slice(0, 10) + 'T00:00:00Z');
  const lastDay = Date.parse(departure.slice(0, 10) + 'T00:00:00Z');
  return Math.max((lastDay - firstDay) / 86400000, 1);
}

async function readError(response, fallback) {
  try {
    const body = await response.json();
    return hotelI18n.error(body, response.status, fallback);
  } catch {
    return fallback;
  }
}

function formatDateTime(value) {
  return hotelI18n.date(value, { dateStyle: 'medium', timeStyle: 'short', timeZone: hotelZone });
}

// 0. Переключение страниц в боковом меню
function switchTab(tabName) {
  const sections = {
    checkin: ['checkin-section', 'priority-queue-section'],
    registration: ['registration-section'],
    booking: ['booking-section'],
    checkout: ['checkout-section'],
    refunds: ['refunds-section'],
    reviews: ['reviews-section']
  };

  const titles = {
    checkin: 'Front-Desk Operations & Arrival Management',
    registration: 'Guest Registration & Onboarding',
    booking: 'New Reservation & Room Assignment',
    checkout: 'Departures & Check-out',
    refunds: 'Billing & Refund Management',
    reviews: 'Hotel reviews and rating'
  };

  document.querySelectorAll('.nav-item[data-tab]').forEach(item => {
    item.classList.toggle('active', item.dataset.tab === tabName);
  });

  Object.values(sections).flat().forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });

  (sections[tabName] || sections.checkin).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'block';
  });

  document.getElementById('pageTitle').textContent = titles[tabName] || titles.checkin;
  hotelStaff.setSection(titles[tabName] || titles.checkin);
  if (tabName === 'checkout') loadCheckouts();
  if (tabName === 'reviews') window.dispatchEvent(new Event('hotel-reviews-open'));
}

document.querySelectorAll('.nav-item[data-tab]').forEach(link => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    switchTab(link.dataset.tab);
  });
});

// 1. Регистрация нового гостя (POST /api/guests -> сохранение в PostgreSQL)
const registrationForm = document.getElementById('registrationForm');
if (registrationForm) {
  registrationForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const firstName = document.getElementById('regFirstName').value.trim();
    const lastName = document.getElementById('regLastName').value.trim();
    const passportNum = document.getElementById('regPassport').value.trim().toUpperCase();
    const phone = document.getElementById('regPhone').value.trim();
    const regMsg = document.getElementById('registrationMsg');
    const btn = document.getElementById('regSubmitBtn');

    btn.disabled = true;
    btn.textContent = 'Registering...';

    try {
      const response = await hotelAuth.fetch(`${API_BASE_URL}/guests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName,
          lastName,
          passportNum,
          phoneNum: phone
        })
      });

      if (response.ok) {
        const created = await response.json();
        regMsg.textContent = `✓ Guest ${created.firstName} ${created.lastName} (Passport: ${created.passportNum}) registered successfully.`;
        regMsg.className = 'msg success';
        registrationForm.reset();
        // The new guest can get a personal-account login right away
        const loginPassport = document.getElementById('loginGuestPassport');
        if (loginPassport) loginPassport.value = created.passportNum;
        loadPriorityQueue();
      } else {
        regMsg.textContent = `❌ Registration failed (${response.status}): ${await readError(response, 'Check the entered data.')}`;
        regMsg.className = 'msg error';
      }
    } catch (err) {
      regMsg.textContent = '❌ Could not connect. Try again.';
      regMsg.className = 'msg error';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Register Guest';
    }
  });
}

// 1a. Логин личного кабинета для зарегистрированного гостя (POST /api/guest-accounts)
const guestLoginForm = document.getElementById('guestLoginForm');
if (guestLoginForm) {
  guestLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passportNum = document.getElementById('loginGuestPassport').value.trim().toUpperCase();
    const username = document.getElementById('loginGuestUsername').value.trim();
    const password = document.getElementById('loginGuestPassword').value;
    const msg = document.getElementById('guestLoginMsg');
    const btn = document.getElementById('guestLoginSubmitBtn');

    btn.disabled = true;
    btn.textContent = 'Creating...';
    try {
      const response = await hotelAuth.fetch(`${API_BASE_URL}/guest-accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passportNum, username, password })
      });
      if (response.ok) {
        const profile = await response.json();
        msg.textContent = `✓ ${profile.firstName} ${profile.lastName} can now sign in to the personal account as "${profile.username}".`;
        msg.className = 'msg success';
        guestLoginForm.reset();
      } else {
        msg.textContent = `❌ Could not create the login (${response.status}): ${await readError(response, 'Check the entered data.')}`;
        msg.className = 'msg error';
      }
    } catch (err) {
      msg.textContent = '❌ Could not connect. Try again.';
      msg.className = 'msg error';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Create Login';
    }
  });
}

// 2. Загрузка списка комнат для формы создания бронирования
async function loadBookingOptions() {
  const select = document.getElementById('bookingRoomId');
  const arrival = document.getElementById('bookingExpectedArrival').value;
  const departure = document.getElementById('bookingExpectedDeparture').value;
  const roomType = document.getElementById('bookingRoomType').value;
  if (!select) return;

  availableRooms = [];
  updateBookingSummary();

  if (!arrival || !departure) {
    select.innerHTML = '<option value="">Choose check-in and check-out dates first</option>';
    return;
  }
  if (new Date(departure) <= new Date(arrival)) {
    select.innerHTML = '<option value="">Check-out must be after check-in</option>';
    return;
  }

  select.innerHTML = '<option value="">Searching free rooms...</option>';
  const params = new URLSearchParams({ from: toIsoWithZone(arrival), to: toIsoWithZone(departure) });
  if (roomType) params.append('roomType', roomType);

  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/rooms/available?${params}`);
    if (response.ok) {
      availableRooms = await response.json();
      if (availableRooms.length === 0) {
        select.innerHTML = '<option value="">No free rooms for these dates</option>';
        return;
      }
      select.innerHTML = `<option value="">${availableRooms.length} free room(s) — select one...</option>`;
      availableRooms.forEach(room => {
        const option = document.createElement('option');
        option.value = room.roomId;
        const price = room.pricePerNight == null ? '' : ` · ${moneyFormat.format(room.pricePerNight)}/night`;
        const hotel = room.hotelId == null ? '' : ` · Hotel #${room.hotelId}`;
        option.textContent = `Room ${room.roomNumber} (${room.roomType || 'Standard'})${hotel}${price}`;
        select.appendChild(option);
      });
      return;
    }
  } catch (err) {
    console.warn('Could not load free rooms:', err);
  }
  select.innerHTML = '<option value="">Could not load rooms — is the backend running?</option>';
}

const loadAvailableRooms = loadBookingOptions;

function updateBookingSummary() {
  const summary = document.getElementById('bookingSummary');
  if (!summary) return;
  const arrival = document.getElementById('bookingExpectedArrival').value;
  const departure = document.getElementById('bookingExpectedDeparture').value;
  const roomId = Number(document.getElementById('bookingRoomId').value);
  const room = availableRooms.find(r => r.roomId === roomId);

  if (!arrival || !departure || new Date(departure) <= new Date(arrival)) {
    summary.textContent = '';
    return;
  }
  const nights = countNights(arrival, departure);
  if (room && room.pricePerNight != null) {
    summary.textContent = `${nights} night(s) × ${moneyFormat.format(room.pricePerNight)} = ${moneyFormat.format(nights * room.pricePerNight)}`;
  } else {
    summary.textContent = `${nights} night(s)`;
  }
}

['bookingExpectedArrival', 'bookingExpectedDeparture', 'bookingRoomType'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('change', loadAvailableRooms);
});
const bookingRoomSelect = document.getElementById('bookingRoomId');
if (bookingRoomSelect) bookingRoomSelect.addEventListener('change', updateBookingSummary);

// Обработчик создания новой брони (New Booking)
const bookingForm = document.getElementById('bookingForm');
if (bookingForm) {
  bookingForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passport = document.getElementById('bookingGuestPassport').value.trim().toUpperCase();
    const roomId = Number(document.getElementById('bookingRoomId').value);
    const arrival = document.getElementById('bookingExpectedArrival').value;
    const departure = document.getElementById('bookingExpectedDeparture').value;
    const bookingMsg = document.getElementById('bookingMsg');

    if (new Date(departure) <= new Date(arrival)) {
      bookingMsg.textContent = '❌ Check-out must be after check-in.';
      bookingMsg.className = 'feedback-banner error';
      return;
    }

    try {
      const guestsRes = await hotelAuth.fetch(`${API_BASE_URL}/guests`);
      const guests = guestsRes.ok ? await guestsRes.json() : [];
      const guest = guests.find(g => g.passportNum === passport);

      if (!guest) {
        bookingMsg.textContent = `❌ Guest with passport ${passport} not found. Register guest first.`;
        bookingMsg.className = 'msg error';
        return;
      }

      const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guest: { guestId: guest.guestId },
          room: { roomId: roomId },
          expectedArrival: toIsoWithZone(arrival),
          expectedDeparture: toIsoWithZone(departure)
        })
      });

      if (response.ok) {
        const booking = await response.json();
        const room = availableRooms.find(r => r.roomId === roomId);
        const nights = booking.nights ?? countNights(arrival, departure);
        bookingMsg.textContent = `✓ Booking #${booking.bookingId} created for ${guest.firstName} ${guest.lastName}: ` +
          `Room ${room ? room.roomNumber : roomId}, ${nights} night(s).`;
        bookingMsg.className = 'feedback-banner success';
        bookingForm.reset();
        loadAvailableRooms();
        loadPriorityQueue();
        return;
      }

      bookingMsg.textContent = `❌ ${await readError(response, 'Failed to create booking.')}`;
      bookingMsg.className = 'feedback-banner error';
      if (response.status === 409) loadAvailableRooms();
      return;
    } catch (err) {
      console.warn('Booking error:', err);
    }

    bookingMsg.textContent = '❌ Failed to create booking. Check backend connection.';
    bookingMsg.className = 'feedback-banner error';
  });
}

// Отрисовка и фильтрация очереди раннего заселения
function renderPriorityQueueTable(filterText = '') {
  const tbody = document.getElementById('queueTbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  const query = filterText.trim().toLowerCase();

  const filtered = cachedQueueData.filter(b =>
    String(b.booking_id).includes(query) ||
    b.full_name.toLowerCase().includes(query) ||
    String(b.room_number).includes(query)
  );

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#888;">No matching arrivals found.</td></tr>';
    return;
  }

  filtered.forEach(b => {
    const row = tbody.insertRow();
    row.insertCell().textContent = `#${b.booking_id}`;
    const guest = row.insertCell();
    guest.translate = false;
    guest.textContent = b.full_name;
    row.insertCell().textContent = b.room_number;
    row.insertCell().textContent = formatDateTime(b.expected_arrival);
    row.insertCell().textContent = hotelI18n.status(b.cleaning_status);
    const action = row.insertCell();
    action.className = 'text-right';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn-assign';
    button.textContent = 'Auto Check-in';
    button.addEventListener('click', () => autoAssign(b.booking_id, b.room_number));
    button.disabled = b.cleaning_status !== 'CLEANED';
    if (button.disabled) button.title = 'The room must be cleaned before check-in.';
    action.append(button);
  });
}

const queueSearchInput = document.getElementById('queueSearchInput');
if (queueSearchInput) {
  queueSearchInput.addEventListener('input', (e) => {
    renderPriorityQueueTable(e.target.value);
  });
}

// 3. Загрузка очереди раннего заселения из БД
async function loadPriorityQueue() {
  const tbody = document.getElementById('queueTbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  try {
    const [bookingsResponse, roomsResponse, guestsResponse] = await Promise.all([
      hotelAuth.fetch(`${API_BASE_URL}/bookings`),
      hotelAuth.fetch(`${API_BASE_URL}/rooms`),
      hotelAuth.fetch(`${API_BASE_URL}/guests`)
    ]);

    if (bookingsResponse.ok && roomsResponse.ok && guestsResponse.ok) {
      const [bookings, rooms, guests] = await Promise.all([
        bookingsResponse.json(),
        roomsResponse.json(),
        guestsResponse.json()
      ]);

      cachedQueueData = bookings
        .filter(booking => booking.state === 'CONFIRMED')
        .map(booking => {
          const room = rooms.find(item => item.roomId === booking.roomId);
          const guest = guests.find(item => item.guestId === booking.guestId);
          if (!room || !guest) return null;

          return {
            booking_id: booking.bookingId,
            full_name: `${guest.firstName} ${guest.lastName}`,
            room_number: room.roomNumber,
            expected_arrival: booking.expectedArrival,
            cleaning_status: room.cleaningState
          };
        })
        .filter(Boolean);

      renderPriorityQueueTable(queueSearchInput ? queueSearchInput.value : '');
      return;
    }
  } catch (err) {
    console.warn('Backend offline:', err);
  }

  const row = tbody.insertRow();
  const cell = row.insertCell();
  cell.colSpan = 6;
  cell.textContent = 'Could not load the arrival queue. Try again.';
}

// 4. Автоматическое заселение
async function autoAssign(bookingId, roomNumber) {
  const fallback = 'Could not complete check-in.';
  const notice = document.getElementById('arrivalQueueFeedback');
  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${bookingId}/check-in`, { method: 'POST' });
    if (response.ok) {
      notice.textContent = hotelI18n.t('Booking #{booking} checked into room {room}.', { booking: bookingId, room: roomNumber });
      notice.className = 'feedback-banner success';
      loadPriorityQueue();
      return;
    }
    notice.textContent = await readError(response, fallback);
    if (response.status === 409) loadPriorityQueue();
  } catch {
    notice.textContent = fallback;
  }
  notice.className = 'feedback-banner error';
}

// 5. Проверка паспорта по таблице guests в БД
const validateBtn = document.getElementById('validateBtn');
if (validateBtn) {
  validateBtn.addEventListener('click', async () => {
    const passportVal = document.getElementById('passportInput').value.trim().toUpperCase();
    const msg = document.getElementById('validationMsg');
    const passportRegex = /^[A-Z0-9]{6,20}$/;

    if (!passportRegex.test(passportVal)) {
      msg.textContent = '❌ Error: Invalid passport format. Expected 6 to 20 Latin letters and digits.';
      msg.className = 'feedback-banner error';
      return;
    }

    try {
      const response = await hotelAuth.fetch(`${API_BASE_URL}/guests`);
      if (response.ok) {
        const guests = await response.json();
        const guest = guests.find(item => item.passportNum === passportVal);
        if (!guest) {
          msg.textContent = `❌ Passport ${passportVal} was not found in the database.`;
          msg.className = 'feedback-banner error';
          return;
        }

        msg.textContent = `✓ Verified in DB: Guest ${guest.firstName} ${guest.lastName} (Passport: ${passportVal})`;
        msg.className = 'feedback-banner success';
        return;
      }
    } catch (err) {
      console.warn('Validation error:', err);
    }

    msg.textContent = '❌ Server connection error during passport lookup.';
    msg.className = 'msg error';
  });
}

// Отрисовка и фильтрация таблицы возвратов (Refunds)
function renderRefundsTable(filterText = '') {
  const tbody = document.getElementById('refundsTbody');
  if (!tbody) return;
  tbody.innerHTML = '';
  const query = filterText.trim().toLowerCase();

  const filtered = cachedRefundsData.filter(r => {
    const bId = String(r.booking?.bookingId ?? r.bookingId ?? r.booking_id ?? '');
    const reason = String(r.refundReason ?? r.refund_reason ?? '').toLowerCase();
    return bId.includes(query) || reason.includes(query);
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#888;">No matching refunds found.</td></tr>';
    return;
  }

  filtered.forEach(r => {
    const id = r.refundId ?? r.refund_id;
    const bId = r.booking?.bookingId ?? r.bookingId ?? r.booking_id;
    const amt = r.amount;
    const reason = r.refundReason ?? r.refund_reason;
    const st = r.state ?? r.status ?? 'COMPLETED';

    const row = tbody.insertRow();
    row.insertCell().textContent = `#${id}`;
    row.insertCell().textContent = `#${bId}`;
    row.insertCell().textContent = hotelI18n.money(amt);
    const reasonCell = row.insertCell();
    reasonCell.translate = false;
    reasonCell.textContent = reason;
    row.insertCell().textContent = hotelI18n.status(st);
    const action = row.insertCell();
    action.className = 'text-right';
    if (st === 'PENDING') {
      for (const [state, label, style] of [
        ['COMPLETED', 'Complete', 'btn-primary'],
        ['FAILED', 'Mark failed', 'btn-danger']
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `btn ${style}`;
        button.textContent = label;
        button.addEventListener('click', () => updateRefund(id, state));
        action.append(button);
      }
    }
  });
}

const refundSearchInput = document.getElementById('refundSearchInput');
if (refundSearchInput) {
  refundSearchInput.addEventListener('input', (e) => {
    renderRefundsTable(e.target.value);
  });
}

// 6. Загрузка списка возвратов из БД
async function loadRefunds() {
  const tbody = document.getElementById('refundsTbody');
  if (!tbody) return;
  tbody.innerHTML = '';

  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/refunds`);
    if (response.ok) {
      cachedRefundsData = await response.json();
      renderRefundsTable(refundSearchInput ? refundSearchInput.value : '');
      return;
    }
  } catch (err) {
    console.warn('Refunds load error:', err);
  }

  tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color:#b91c1c;">Could not load refunds from database.</td></tr>';
}

// 7. Возврат по правилам отмены
async function loadRefundQuote() {
  const bookingId = Number(document.getElementById('refundBookingId').value);
  const amountInput = document.getElementById('refundAmount');
  const refundMsg = document.getElementById('refundMsg');
  amountInput.value = '';
  if (!bookingId) {
    refundMsg.textContent = '❌ Enter a booking ID first.';
    refundMsg.className = 'feedback-banner error';
    return null;
  }

  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${bookingId}/refund/quote`);
    if (!response.ok) {
      refundMsg.textContent = `❌ ${await readError(response, `Booking #${bookingId} not found.`)}`;
      refundMsg.className = 'feedback-banner error';
      return null;
    }
    const quote = await response.json();
    amountInput.value = Number(quote.refundAmount).toFixed(2);
    const total = quote.bookingTotal == null ? '—' : moneyFormat.format(quote.bookingTotal);
    const terms = hotelI18n.t('Booking #{id} ({status}): total {total}, policy limit {percent}%, available refund {amount}.', {
      id: bookingId, status: hotelI18n.status(quote.bookingState), total,
      percent: quote.refundPercent, amount: moneyFormat.format(quote.refundAmount)
    });
    refundMsg.textContent = `${terms} ${hotelI18n.reason(quote.message)}`;
    refundMsg.className = `feedback-banner ${quote.eligible ? 'success' : 'error'}`;
    return quote;
  } catch (err) {
    refundMsg.textContent = '❌ Could not connect. Try again.';
    refundMsg.className = 'feedback-banner error';
    return null;
  }
}

const refundQuoteBtn = document.getElementById('refundQuoteBtn');
if (refundQuoteBtn) refundQuoteBtn.addEventListener('click', loadRefundQuote);

const refundForm = document.getElementById('refundForm');
if (refundForm) {
  refundForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const bookingId = Number(document.getElementById('refundBookingId').value);
    const reason = document.getElementById('refundReason').value.trim();
    const refundMsg = document.getElementById('refundMsg');
    const btn = document.getElementById('refundSubmitBtn');

    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const quote = await loadRefundQuote();
      if (!quote?.eligible) return;
      const details = hotelI18n.t('Record refund of {amount} for booking #{id}?', {
        amount: moneyFormat.format(quote.refundAmount), id: bookingId
      });
      if (!await hotelStaff.confirm('Confirm refund', details, 'Issue Refund', { danger: true })) return;
      btn.textContent = 'Saving...';
      const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${bookingId}/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      });

      if (response.ok) {
        const refund = await response.json();
        refundMsg.textContent = hotelI18n.t('Refund #{id} recorded for booking #{booking}: {amount}.', {
          id: refund.refundId, booking: bookingId, amount: moneyFormat.format(refund.amount)
        });
        refundMsg.className = 'feedback-banner success';
        refundForm.reset();
        loadRefunds();
      } else {
        refundMsg.textContent = `❌ ${await readError(response, 'Refund was not issued.')}`;
        refundMsg.className = 'feedback-banner error';
      }
    } catch (err) {
      refundMsg.textContent = '❌ Could not connect. Try again.';
      refundMsg.className = 'feedback-banner error';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Issue Refund';
    }
  });
}

// 7a. Управление существующей бронью: просмотр, продление, отмена
function manageMessage(text, ok) {
  const el = document.getElementById('manageBookingMsg');
  el.textContent = text;
  el.className = `feedback-banner ${ok ? 'success' : 'error'}`;
}

function manageBookingId() {
  const id = Number(document.getElementById('manageBookingId').value);
  if (!id) manageMessage('❌ Enter a booking ID.', false);
  return id;
}

function describeBooking(b) {
  const total = b.totalPrice == null ? '' : `, total ${moneyFormat.format(b.totalPrice)}`;
  return `Booking #${b.bookingId} (${b.state}): room ID ${b.roomId}, ` +
    `${formatDateTime(b.expectedArrival)} → ${formatDateTime(b.expectedDeparture)}, ${b.nights} night(s)${total}`;
}

function showBookingFinance(id) {
  const link = document.getElementById('managePayments');
  hotelStaff.setBooking(id);
  link.href = hotelStaff.paymentLink(id);
  link.hidden = false;
  return hotelFinance.load(`/bookings/${id}/finance`, document.getElementById('manageFinance'));
}

async function lookUpBooking() {
  const id = manageBookingId();
  if (!id) return;
  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${id}`);
    if (!response.ok) {
      manageMessage(`❌ ${await readError(response, `Booking #${id} not found.`)}`, false);
      return;
    }
    manageMessage(`ℹ ${describeBooking(await response.json())}`, true);
    showBookingFinance(id);
  } catch {
    manageMessage('❌ Server connection error.', false);
  }
}

async function extendBooking() {
  const id = manageBookingId();
  if (!id) return;
  const newDeparture = document.getElementById('extendDeparture').value;
  if (!newDeparture) {
    manageMessage('❌ Choose the new check-out date and time.', false);
    return;
  }
  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${id}/extend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newDeparture: toIsoWithZone(newDeparture) })
    });
    if (!response.ok) {
      manageMessage(`❌ ${await readError(response, 'The stay could not be extended.')}`, false);
      return;
    }
    manageMessage(`✓ Extended. ${describeBooking(await response.json())}`, true);
    showBookingFinance(id);
    loadPriorityQueue();
  } catch {
    manageMessage('❌ Server connection error.', false);
  }
}

async function cancelBooking() {
  const id = manageBookingId();
  if (!id) return;
  const details = hotelI18n.t('Cancel booking #{id}? The refund depends on how early it is cancelled.', { id });
  if (!await hotelStaff.confirm('Cancel booking?', details, 'Cancel booking', { danger: true })) return;
  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${id}/cancel`, { method: 'POST' });
    if (!response.ok) {
      manageMessage(`❌ ${await readError(response, 'The booking could not be cancelled.')}`, false);
      return;
    }
    manageMessage(`✓ Cancelled. ${describeBooking(await response.json())}. Issue the refund in Billing & Refunds.`, true);
    showBookingFinance(id);
    document.getElementById('refundBookingId').value = id;
    loadPriorityQueue();
  } catch {
    manageMessage('❌ Server connection error.', false);
  }
}

[['manageLookupBtn', lookUpBooking], ['manageExtendBtn', extendBooking], ['manageCancelBtn', cancelBooking]]
  .forEach(([id, handler]) => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', handler);
  });

async function loadCheckouts() {
  const table = document.getElementById('checkoutTbody');
  if (!table) return;
  function showState(message) {
    table.replaceChildren();
    const cell = table.insertRow().insertCell();
    cell.colSpan = 8;
    cell.textContent = message;
  }

  showState('Loading checked-in guests…');
  try {
    const responses = await Promise.all(['/bookings', '/rooms', '/guests']
      .map(path => hotelAuth.fetch(API_BASE_URL + path)));
    if (responses.some(response => !response.ok)) throw new Error('Could not load checked-in guests.');
    const [bookings, rooms, guests] = await Promise.all(responses.map(response => response.json()));
    const inHouse = bookings.filter(booking => booking.state === 'CHECKEDIN')
      .sort((left, right) => new Date(left.expectedDeparture) - new Date(right.expectedDeparture));
    if (!inHouse.length) {
      showState('No checked-in guests right now.');
      return;
    }

    const roomsById = new Map(rooms.map(room => [room.roomId, room]));
    const guestsById = new Map(guests.map(guest => [guest.guestId, guest]));
    const today = new Date();
    table.replaceChildren();
    for (const booking of inHouse) {
      const room = roomsById.get(booking.roomId);
      const guest = guestsById.get(booking.guestId);
      const roomLabel = room ? `${room.roomNumber} · Hotel #${room.hotelId}` : String(booking.roomId);
      const guestName = guest ? `${guest.firstName} ${guest.lastName}` : `Guest #${booking.guestId}`;
      const row = table.insertRow();
      const values = [`#${booking.bookingId}`, guestName, roomLabel, formatDateTime(booking.expectedArrival),
        formatDateTime(booking.expectedDeparture), booking.nights ?? '—',
        booking.totalPrice == null ? '—' : moneyFormat.format(booking.totalPrice)];
      for (const value of values) row.insertCell().textContent = value;

      const departure = new Date(booking.expectedDeparture);
      if (booking.expectedDeparture && (departure < today || departure.toDateString() === today.toDateString())) {
        const badge = document.createElement('span');
        badge.className = departure < today ? 'badge badge-overdue' : 'badge badge-today';
        badge.textContent = departure < today ? 'Overdue' : 'Today';
        row.cells[4].append(badge);
      }

      const cell = row.insertCell();
      cell.className = 'text-right';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn-assign';
      button.textContent = 'Check-out';
      button.addEventListener('click', () => checkOutBooking(booking.bookingId, roomLabel));
      cell.append(button);
    }
  } catch {
    showState('Could not connect. Try again.');
  }
}

async function checkOutBooking(bookingId, roomLabel) {
  const details = hotelI18n.t('Check out booking #{id} from room {room}?', { id: bookingId, room: roomLabel });
  if (!await hotelStaff.confirm('Confirm check-out', details, 'Check-out', { danger: true })) return;
  const message = document.getElementById('checkoutMsg');
  try {
    const response = await hotelAuth.fetch(`${API_BASE_URL}/bookings/${bookingId}/check-out`, { method: 'POST' });
    if (!response.ok) throw new Error(await readError(response, 'Check-out failed.'));
    message.textContent = `Booking #${bookingId} checked out. Room ${roomLabel} marked Dirty and keycards deactivated.`;
    message.className = 'feedback-banner success';
    loadCheckouts();
    loadPriorityQueue();
  } catch (error) {
    message.textContent = error.message;
    message.className = 'feedback-banner error';
  }
}

const refreshCheckoutsBtn = document.getElementById('refreshCheckoutsBtn');
if (refreshCheckoutsBtn) refreshCheckoutsBtn.addEventListener('click', loadCheckouts);

async function updateRefund(refundId, state) {
  const completed = state === 'COMPLETED';
  const prompt = completed ? 'Mark refund #{id} as completed?' : 'Mark refund #{id} as failed?';
  if (!await hotelStaff.confirm('Confirm refund', hotelI18n.t(prompt, { id: refundId }),
    completed ? 'Complete' : 'Mark failed', { danger: !completed })) return;

  const refundMsg = document.getElementById('refundMsg');
  try {
    await hotelAuth.request(`/refunds/${refundId}/status`, { method: 'PATCH', body: { state } });
    const message = completed ? 'Refund #{id} marked completed.' : 'Refund #{id} marked failed.';
    refundMsg.textContent = hotelI18n.t(message, { id: refundId });
    refundMsg.className = 'feedback-banner success';
    loadRefunds();
  } catch (error) {
    refundMsg.textContent = error.message || hotelI18n.t('Could not update the refund.');
    refundMsg.className = 'msg error';
  }
}

async function initializeFrontDesk() {
  try {
    const metadata = await hotelAuth.request('/reception/metadata');
    hotelZone = metadata.zone;
  } catch {
    // The installation's default zone is available while metadata is unavailable.
  }
  loadBookingOptions();
  loadPriorityQueue();
  loadRefunds();
  const selected = hotelStaff.selectedBooking();
  if (selected) {
    switchTab('booking');
    document.getElementById('manageBookingId').value = selected;
    lookUpBooking();
  }
}

window.addEventListener('hotel-authenticated', initializeFrontDesk);
if (!document.getElementById('appLayout').hidden) initializeFrontDesk();
