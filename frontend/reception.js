(() => {
  const byId = id => document.getElementById(id);
  const view = byId('reception-view');
  const notice = byId('reception-notice');
  const detail = byId('reservation-detail');
  const create = byId('create-reservation');
  const register = byId('register-guest');
  const guestAccount = byId('reception-guest-account');
  const bookingForm = byId('create-reservation-form');
  const actionForm = byId('reservation-action');
  const statuses = {
    CONFIRMED: 'Confirmed', CHECKEDIN: 'Checked in', CHECKEDOUT: 'Checked out',
    CANCELLED: 'Cancelled', ARCHIVED: 'Archived'
  };
  const sections = {
    overview: ['Overview', 'Today’s arrivals, departures, and room inventory'],
    calendar: ['Reservation Calendar', 'View stays by room and select an open date to make a reservation.'],
    reservations: ['Reservations', 'Find reservations and manage individual stays.'],
    arrivals: ['Arrivals', 'Expected arrivals and check-in for the selected date.'],
    departures: ['Departures', 'Expected departures, overdue stays, and checkout.'],
    rooms: ['Rooms', 'Check availability for a stay and see each room’s occupancy and cleaning status.'],
    guests: ['Guests', 'Find registered guests or register a new guest.']
  };
  const dateOnly = {
    format: value => hotelI18n.date(value, { timeZone: 'UTC', dateStyle: 'medium' }),
    formatRange: (from, to) => hotelI18n.dateRange(from, to, { timeZone: 'UTC', dateStyle: 'medium' })
  };
  const weekday = { format: value => hotelI18n.date(value, { timeZone: 'UTC', weekday: 'short' }) };
  const currency = { format: hotelI18n.money };
  const compactCalendar = matchMedia('(max-width: 500px)');
  const DAY_MS = 86_400_000;
  let metadata;
  let currentSection;
  let refreshView;
  let viewRequest;
  let bookingRequest;
  let guestRequest;
  let detailRequest;
  let roomsForBooking = [];
  let draftGuest;
  let bookingAction;
  let calendarMode = 'week';
  let calendarStart;
  let calendarEnd;
  const filtersBySection = new Map();

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(text, handler, className = '') {
    const node = element('button', text, ('reception-button ' + className).trim());
    node.type = 'button';
    node.addEventListener('click', handler);
    return node;
  }

  function report(node, text = '', tone = '') {
    node.textContent = text;
    node.dataset.tone = tone;
  }

  async function request(path, { signal, method = 'GET', data } = {}) {
    const response = await hotelAuth.fetch(API_BASE_URL + path, {
      method, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
      ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) {
      const fallback = response.status === 403 ? 'This account does not have access to that operation.' :
        'Request failed (HTTP ' + response.status + ').';
      throw new Error(hotelI18n.error(result, response.status, fallback));
    }
    return result;
  }

  function query(path, values) {
    const args = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) {
      if (value != null && value !== '') args.set(key, value);
    }
    return path + '?' + args;
  }

  function dateObject(date) { return new Date(date + 'T00:00:00Z'); }
  function addDays(date, days) { return new Date(+dateObject(date) + days * DAY_MS).toISOString().slice(0, 10); }
  function daysBetween(from, to) { return (+dateObject(to) - +dateObject(from)) / DAY_MS; }
  function monthStart(date, months) {
    const start = dateObject(date.slice(0, 7) + '-01');
    start.setUTCMonth(start.getUTCMonth() + months);
    return start.toISOString().slice(0, 10);
  }
  function timeLabel(timestamp) {
    if (!timestamp) return '—';
    return hotelI18n.date(timestamp, { timeZone: metadata.zone, dateStyle: 'medium', timeStyle: 'short' });
  }

  function timeInHotelZone(date, time) {
    const local = date + 'T' + time.slice(0, 5) + ':00';
    const formatter = new Intl.DateTimeFormat('en', { timeZone: metadata.zone, timeZoneName: 'longOffset' });
    const offsetAt = timestamp => formatter.formatToParts(new Date(timestamp))
      .find(part => part.type === 'timeZoneName').value.slice(3) || '+00:00';
    const offset = offsetAt(local + 'Z');
    return local + offsetAt(local + offset);
  }

  function hotelDate(timestamp) {
    const parts = new Intl.DateTimeFormat('en', { timeZone: metadata.zone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date(timestamp));
    return ['year', 'month', 'day'].map(unit => parts.find(part => part.type === unit).value).join('-');
  }

  function titleCase(text) { return hotelI18n.status(text); }

  function setOptions(select, options, selectedValue) {
    select.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
    if (selectedValue != null && options.some(([value]) => String(value) === String(selectedValue))) {
      select.value = selectedValue;
    }
  }

  function filterField(name, label, options) {
    const wrapper = element('label', label);
    const input = element(options ? 'select' : 'input');
    input.name = name;
    input.setAttribute('aria-label', label);
    if (options) setOptions(input, options);
    wrapper.append(input);
    return wrapper;
  }

  function hotelOptions() {
    return [['', 'All hotels'], ...metadata.hotels.map(hotel => [hotel.hotelId, hotel.name])];
  }

  function statusOptions(placeholder) {
    return [['', placeholder], ...metadata.states.map(state => [state, statuses[state]])];
  }

  function bookingStatus(state, text = statuses[state], tag = 'span') {
    const badge = element(tag, text, 'booking-status');
    badge.dataset.state = state;
    return badge;
  }

  function surface() { return element('section', null, 'reception-surface'); }

  function filterForm(container, fields, selected, submit, label = 'Apply filters') {
    const form = element('form', null, 'reception-filters');
    const apply = element('button', label, 'reception-button');
    apply.type = 'submit';
    form.append(...fields, apply);
    for (const field of fields) {
      const input = field.lastElementChild;
      if (selected[input.name] != null) input.value = selected[input.name];
    }
    const canClear = fields.some(field => field.lastElementChild.type !== 'date');
    if (canClear) {
      const clear = button('Clear filters', () => {
        for (const field of fields) {
          const input = field.lastElementChild;
          if (input.type !== 'date') input.value = '';
        }
        form.requestSubmit();
      });
      form.append(clear);
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      submit(Object.fromEntries(new FormData(form)));
      rememberWorkspace();
    });
    container.append(form);
    return form;
  }

  const hotelField = () => filterField('hotelId', 'Hotel', hotelOptions());
  const typeField = () => filterField('roomType', 'Room type',
    [['', 'All room types'], ...metadata.roomTypes.map(type => [type, titleCase(type)])]);
  function roomNumberField() {
    const field = filterField('roomNumber', 'Room number');
    const input = field.lastElementChild;
    input.type = 'number';
    input.min = 1;
    input.placeholder = 'Any';
    return field;
  }

  function inputField(name, label, type, placeholder) {
    const field = filterField(name, label);
    const input = field.lastElementChild;
    input.type = type;
    if (type === 'date') input.required = true;
    if (placeholder) input.placeholder = placeholder;
    input.maxLength = 100;
    return field;
  }

  function buildResultLoader(container, load, draw) {
    const status = element('p');
    const result = element('div');
    status.setAttribute('role', 'status');
    container.append(status, result);
    return async function refresh() {
      viewRequest?.abort();
      const controller = new AbortController();
      viewRequest = controller;
      report(status, 'Loading…');
      result.setAttribute('aria-busy', 'true');
      result.inert = true;
      try {
        const data = await load(controller.signal);
        if (controller.signal.aborted) return;
        if (data === null) throw new Error('The server returned an invalid response.');
        draw(result, data);
        report(status);
      } catch (error) {
        if (controller.signal.aborted) return;
        result.replaceChildren(button('Retry', refresh));
        report(status, error.message, 'error');
      } finally {
        if (!controller.signal.aborted) {
          result.removeAttribute('aria-busy');
          result.inert = false;
        }
      }
    };
  }

  function renderCalendar(container, filters) {
    const toolbar = element('div', null, 'reception-toolbar');
    const rangeTitle = element('h2');
    const navigation = element('div', null, 'reception-actions');
    const modes = element('div', null, 'reception-actions');
    const modeButtons = new Map();
    const setMode = (mode, date) => {
      calendarMode = mode;
      calendarStart = mode === 'month' ? monthStart(date, 0) : date;
      if (mode === 'month') calendarEnd = monthStart(calendarStart, 1);
      if (mode === 'week' || mode === 'two-weeks') calendarEnd = addDays(calendarStart, mode === 'week' ? 7 : 14);
    };
    function move(direction) {
      if (calendarMode === 'custom') {
        const length = daysBetween(calendarStart, calendarEnd);
        calendarStart = addDays(calendarStart, direction * length);
        calendarEnd = addDays(calendarEnd, direction * length);
      } else {
        const next = calendarMode === 'month' ? monthStart(calendarStart, direction) :
          addDays(calendarStart, direction * daysBetween(calendarStart, calendarEnd));
        setMode(calendarMode, next);
      }
      syncPeriod();
    }
    const previous = button('‹', () => move(-1));
    previous.setAttribute('aria-label', 'Previous period');
    const next = button('›', () => move(1));
    next.setAttribute('aria-label', 'Next period');
    navigation.append(previous, button('Today', () => {
      const length = daysBetween(calendarStart, calendarEnd);
      setMode(calendarMode, metadata.today);
      if (calendarMode === 'custom') calendarEnd = addDays(calendarStart, length);
      syncPeriod();
    }), next);
    for (const [mode, label] of [['week', 'Week'], ['two-weeks', 'Two weeks'], ['month', 'Month']]) {
      const control = button(label, () => { setMode(mode, calendarStart); syncPeriod(); });
      modeButtons.set(mode, control);
      modes.append(control);
    }
    toolbar.append(rangeTitle, navigation, modes);
    container.append(toolbar);
    const filterGroup = element('details', null, 'calendar-filters');
    filterGroup.open = !compactCalendar.matches;
    filterGroup.append(element('summary', 'Calendar filters'));
    container.append(filterGroup);
    const form = filterForm(filterGroup, [
      hotelField(), typeField(), roomNumberField(), filterField('state', 'Booking status', statusOptions('Active & checked out')),
      inputField('from', 'From', 'date'), inputField('through', 'Through', 'date')
    ], filters, values => {
      const length = daysBetween(values.from, values.through) + 1;
      if (!Number.isFinite(length) || length < 1 || length > metadata.maxCalendarDays || values.through >= '9999-12-31') {
        form.elements.through.setCustomValidity(hotelI18n.t('Select 1 to {days} calendar days.', { days: metadata.maxCalendarDays }));
        form.reportValidity();
        return;
      }
      if (values.from !== calendarStart || values.through !== addDays(calendarEnd, -1)) {
        calendarMode = 'custom';
        calendarStart = values.from;
        calendarEnd = addDays(values.through, 1);
      }
      const { hotelId, roomType, roomNumber, state } = values;
      Object.assign(filters, { hotelId, roomType, roomNumber, state });
      syncPeriod();
    });
    for (const field of [form.elements.from, form.elements.through]) {
      field.addEventListener('input', () => form.elements.through.setCustomValidity(''));
    }
    const legend = element('ul', null, 'reception-legend');
    legend.setAttribute('aria-label', 'Booking status legend');
    for (const state of metadata.states) {
      const item = element('li');
      item.append(bookingStatus(state));
      legend.append(item);
    }
    container.append(legend);
    const load = buildResultLoader(container, signal => request(query('/reception/calendar', {
      ...filters, from: calendarStart, to: calendarEnd
    }), { signal }), drawCalendar);

    function syncPeriod() {
      const through = addDays(calendarEnd, -1);
      rangeTitle.textContent = dateOnly.formatRange(dateObject(calendarStart), dateObject(through));
      form.elements.from.value = calendarStart;
      form.elements.through.value = through;
      form.elements.through.setCustomValidity('');
      for (const [mode, control] of modeButtons) control.setAttribute('aria-pressed', mode === calendarMode);
      rememberWorkspace();
      return load();
    }
    if (!calendarStart) setMode('week', metadata.today);
    syncPeriod();
    return load;
  }

  function drawCalendar(root, data) {
    if (data.rooms.length === 0) {
      root.replaceChildren(element('p', 'No rooms match these filters.'));
      return;
    }
    const previous = root.querySelector('.calendar-scroll');
    const scroll = element('div', null, 'calendar-scroll');
    scroll.tabIndex = 0;
    scroll.setAttribute('role', 'region');
    scroll.setAttribute('aria-label', 'Room reservation timeline');
    const inner = element('div', null, 'calendar-inner');
    const dates = Array.from({ length: daysBetween(data.from, data.to) }, (_, index) => addDays(data.from, index));
    inner.style.setProperty('--days', dates.length);
    const header = element('div', null, 'calendar-line calendar-header');
    header.append(element('div', 'Room', 'calendar-room-label'));
    for (const date of dates) {
      const cell = element('div', weekday.format(dateObject(date)), 'calendar-day');
      if (date === data.today) {
        cell.classList.add('today');
        cell.setAttribute('aria-current', 'date');
      }
      cell.append(element('strong', hotelI18n.date(dateObject(date), { timeZone: 'UTC', day: 'numeric', month: 'short' })));
      header.append(cell);
    }
    inner.append(header);
    const byRoom = Map.groupBy(data.stays, stay => stay.reservation.roomId);
    for (const [hotel, rooms] of Map.groupBy(data.rooms, item => item.room.hotelId)) {
      const group = element('div', null, 'calendar-group');
      const hotelName = element('h3', rooms[0].room.hotel);
      hotelName.translate = false;
      group.append(hotelName);
      group.dataset.hotelId = hotel;
      inner.append(group);
      for (const room of rooms) inner.append(calendarRow(room, byRoom.get(room.room.roomId) || [], dates, data));
    }
    scroll.append(inner);
    if (data.stays.length === 0) root.replaceChildren(element('p', 'No reservations match this period and status.'), scroll);
    else root.replaceChildren(scroll);
    if (previous?.dataset.range === data.from) {
      scroll.scrollLeft = previous.scrollLeft;
      scroll.scrollTop = previous.scrollTop;
    }
    scroll.dataset.range = data.from;
  }

  function calendarRow({ room, unavailableDates }, stays, dates, data) {
    const row = element('div', null, 'calendar-line calendar-row');
    row.dataset.roomId = room.roomId;
    const label = element('div', null, 'calendar-room-label');
    label.append(element('strong', 'Room ' + room.roomNumber), element('small', titleCase(room.roomType)));
    const bars = [];
    const laneEnds = [];
    for (const stay of stays) {
      const { reservation, startDate, endDate } = stay;
      const start = Math.max(0, daysBetween(data.from, startDate));
      const end = Math.min(dates.length, daysBetween(data.from, endDate));
      let lane = laneEnds.findIndex(previousEnd => previousEnd <= start);
      if (lane === -1) lane = laneEnds.length;
      laneEnds[lane] = end;
      const bar = bookingStatus(reservation.state, reservation.guest, 'button');
      bar.translate = false;
      bar.classList.add('calendar-bar');
      bar.classList.toggle('clipped-start', startDate < data.from);
      bar.classList.toggle('clipped-end', endDate > data.to);
      bar.type = 'button';
      bar.dataset.bookingId = reservation.bookingId;
      bar.style.gridColumn = (start + 2) + ' / ' + (end + 2);
      bar.style.gridRow = lane + 1;
      const name = reservation.guest + ' · ' + statuses[reservation.state] + ' · reservation #' + reservation.bookingId;
      bar.setAttribute('aria-label', name);
      bar.title = name;
      bar.addEventListener('click', () => openDetail(reservation.bookingId));
      bars.push(bar);
    }
    const rows = Math.max(1, laneEnds.length);
    label.style.gridRow = '1 / ' + (rows + 1);
    row.append(label);
    const busy = new Set(unavailableDates);
    for (const [index, date] of dates.entries()) {
      const available = date >= data.today && !busy.has(date);
      const slot = element(available ? 'button' : 'span', null, 'calendar-slot');
      slot.classList.toggle('today', date === data.today);
      slot.classList.toggle('busy', busy.has(date));
      slot.classList.toggle('weekend', [0, 6].includes(dateObject(date).getUTCDay()));
      slot.style.gridArea = '1 / ' + (index + 2) + ' / ' + (rows + 1);
      if (available) {
        slot.type = 'button';
        slot.setAttribute('aria-label', 'Book ' + room.hotel + ', room ' + room.roomNumber + ', ' + dateOnly.format(dateObject(date)));
        const plus = element('span', '+', 'calendar-plus');
        plus.setAttribute('aria-hidden', 'true');
        slot.append(plus);
        slot.addEventListener('click', () => openBooking(room, date));
      }
      row.append(slot);
    }
    row.append(...bars);
    return row;
  }

  function table(columns, rows, emptyMessage) {
    if (rows.length === 0) return element('p', emptyMessage, 'reception-muted');
    const wrap = element('div', null, 'reception-table-wrap');
    const grid = element('table', null, 'reception-table');
    const head = grid.createTHead().insertRow();
    for (const label of columns) {
      const cell = element('th', label);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = grid.createTBody();
    for (const row of rows) {
      const tr = body.insertRow();
      row.forEach((value, index) => {
        const cell = tr.insertCell();
        if (['Guest', 'Name', 'Hotel', 'Hotel / room'].includes(columns[index])) cell.translate = false;
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
      });
    }
    wrap.append(grid);
    return wrap;
  }

  function reservationTable(items, empty) {
    return table(['Reservation', 'Guest', 'Hotel / room', 'Arrival', 'Departure', 'Status', 'Actions'],
      items.map(({ reservation: booking, overdue }) => {
        const state = element('div');
        state.append(bookingStatus(booking.state));
        if (overdue) state.append(element('span', 'Overdue', 'overdue'));
        const actions = element('div', null, 'reception-actions');
        actions.append(button('View details', () => openDetail(booking.bookingId)));
        if (currentSection === 'arrivals' && booking.state === 'CONFIRMED') {
          actions.append(button('Check in', () => openDetail(booking.bookingId, 'check-in')));
        }
        if (currentSection === 'departures' && booking.state === 'CHECKEDIN') {
          actions.append(button('Check out', () => openDetail(booking.bookingId, 'check-out')));
        }
        return ['#' + booking.bookingId, booking.guest, booking.hotel + ' / ' + booking.roomNumber,
          timeLabel(booking.expectedArrival), timeLabel(booking.expectedDeparture), state, actions];
      }), empty);
  }

  function pagination(data, move) {
    const nav = element('div', null, 'reception-actions reception-pagination');
    const previous = button('Previous', () => move(data.page - 1));
    const next = button('Next', () => move(data.page + 1));
    previous.disabled = data.page < 2;
    next.disabled = !data.hasNext;
    nav.append(previous, element('span', 'Page ' + data.page), next);
    return nav;
  }

  function renderOperations(container, filters, section) {
    let page = filters.page ?? 1;
    const fields = [];
    let submitLabel = 'Apply filters';
    if (section === 'reservations' || section === 'guests') {
      fields.push(inputField('search', 'Search', 'search', section === 'guests' ? 'Name or guest ID' : 'Guest, booking ID, or room'));
      submitLabel = 'Search';
    }
    if (section !== 'guests') fields.push(hotelField());
    if (section === 'reservations') fields.push(typeField(), roomNumberField(),
      filterField('state', 'Booking status', statusOptions('All statuses')));
    if (section === 'arrivals' || section === 'departures') {
      filters.date ??= metadata.today;
      fields.unshift(inputField('date', 'Date', 'date'));
    }
    filterForm(container, fields, filters, values => {
      Object.assign(filters, values);
      page = 1;
      filters.page = page;
      refresh();
    }, submitLabel);
    if (section === 'guests') {
      const controls = element('div', null, 'reception-actions');
      controls.append(button('Register guest', () => openRegistration(false)),
        button('Create guest login', openGuestAccount));
      container.append(controls);
    }
    const refresh = buildResultLoader(container, signal =>
      request(query('/reception/' + section, { ...filters, page }), { signal }), (result, data) => {
      const rows = section === 'guests'
        ? table(['Guest ID', 'Name'], data.rows.map(guest => ['#' + guest.guestId, guest.firstName + ' ' + guest.lastName]),
          'No guests match your search.')
        : reservationTable(section === 'reservations' ? data.rows.map(reservation => ({ reservation })) : data.rows,
          'No ' + section + ' match these filters.');
      result.replaceChildren(rows);
      if (data.hasNext || data.page > 1) result.append(pagination(data, nextPage => {
        page = nextPage;
        filters.page = page;
        rememberWorkspace();
        refresh();
      }));
    });
    refresh();
    return refresh;
  }

  function renderRooms(container, filters) {
    filters.from ??= metadata.today;
    filters.to ??= addDays(metadata.today, 1);
    filterForm(container, [inputField('from', 'Arrival', 'date'), inputField('to', 'Departure', 'date'),
      hotelField(), typeField(), roomNumberField()], filters, values => {
      Object.assign(filters, values);
      refresh();
    }, 'Find rooms');
    const availabilityOnly = element('input');
    availabilityOnly.type = 'checkbox';
    availabilityOnly.style.width = 'auto';
    const toggle = element('label', 'Available rooms only');
    toggle.style.display = 'inline-flex';
    toggle.prepend(availabilityOnly);
    container.append(toggle);
    const refresh = buildResultLoader(container, signal => request(query('/reception/rooms', filters), { signal }),
      (result, rooms) => {
        function draw() {
          const shown = availabilityOnly.checked ? rooms.filter(room => room.availableForStay) : rooms;
          result.replaceChildren(table(['Hotel', 'Room', 'Type', 'Stay availability', 'Current occupancy', 'Cleaning', 'Nightly rate', 'Actions'],
            shown.map(room => [room.hotel, room.roomNumber, titleCase(room.roomType),
              room.availableForStay ? 'Available' : 'Reserved', room.occupied ? 'Occupied' : 'Vacant',
              titleCase(room.cleaningState), currency.format(room.nightlyRate),
              room.availableForStay && filters.from >= metadata.today ?
                button('Reserve', () => openBooking(room, filters.from, filters.to)) : '—']),
            'No rooms match these filters.'));
        }
        availabilityOnly.onchange = draw;
        draw();
      });
    refresh();
    return refresh;
  }

  function renderOverview(container, filters) {
    filterForm(container, [hotelField()], filters, values => { Object.assign(filters, values); refresh(); });
    const refresh = buildResultLoader(container, signal => request(query('/reception/overview', filters), { signal }),
      (result, data) => {
        const metrics = element('dl', null, 'reception-metrics');
        for (const [key, label] of Object.entries({
          arrivals: 'Expected arrivals today', departures: 'Expected departures today', checkedInGuests: 'Checked-in guests',
          availableRooms: 'Available tonight', occupiedRooms: 'Occupied rooms', dirtyRooms: 'Rooms requiring cleaning'
        })) {
          const metric = element('div', null, 'reception-metric');
          metric.append(element('dt', label), element('dd', data[key]));
          metrics.append(metric);
        }
        const quick = element('div', null, 'reception-actions reception-quick');
        for (const [section, label, dates] of [
          ['arrivals', 'Show today’s arrivals', { date: data.today }],
          ['departures', 'Show today’s departures', { date: data.today }],
          ['rooms', 'Find available rooms', { from: data.today, to: addDays(data.today, 1) }]
        ]) {
          quick.append(button(label, () => {
            filtersBySection.set(section, { hotelId: filters.hotelId, ...dates });
            location.hash = section;
          }));
        }
        result.replaceChildren(metrics, quick, element('h2', 'Upcoming reservations'),
          reservationTable(data.upcoming.map(reservation => ({ reservation })), 'No upcoming reservations.'));
      });
    refresh();
    return refresh;
  }

  function rememberWorkspace() {
    hotelStaff.remember('reception', {
      filters: Object.fromEntries(filtersBySection),
      calendarMode, calendarStart, calendarEnd
    });
  }

  function navigate(moveFocus = false) {
    if (!metadata) return;
    const hash = location.hash.slice(1);
    currentSection = Object.hasOwn(sections, hash) ? hash : 'calendar';
    for (const link of byId('reception-nav').querySelectorAll('a')) {
      if (link.hash === '#' + currentSection) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    const [heading, subtitle] = sections[currentSection];
    byId('reception-heading').textContent = heading;
    hotelStaff.setSection(heading);
    byId('reception-subtitle').textContent = subtitle;
    if (moveFocus) byId('reception-heading').focus();
    report(notice);
    const container = surface();
    view.replaceChildren(container);
    if (!filtersBySection.has(currentSection)) filtersBySection.set(currentSection, {});
    const filters = filtersBySection.get(currentSection);
    switch (currentSection) {
      case 'calendar': refreshView = renderCalendar(container, filters); break;
      case 'rooms': refreshView = renderRooms(container, filters); break;
      case 'overview': refreshView = renderOverview(container, filters); break;
      default: refreshView = renderOperations(container, filters, currentSection);
    }
  }

  const operations = {
    'check-in': ['Check in', 'Mark this guest as checked in?'],
    'check-out': ['Check out', 'Check out this guest, deactivate their keycards, and mark the room dirty?'],
    extend: ['Extend stay', 'Select a later departure date. The server checks room availability and the stay limit.'],
    cancel: ['Cancel reservation', 'Cancel this reservation and release the room for these dates?']
  };

  function showAction(booking, action, title, description) {
    bookingAction = { booking, action };
    byId('reservation-action-heading').textContent = title;
    byId('reservation-action-description').textContent = description;
    byId('confirm-action').textContent = title;
    byId('confirm-action').classList.toggle('danger', ['cancel', 'check-out', 'refund'].includes(action));
    byId('confirm-action').classList.toggle('primary', !['cancel', 'check-out', 'refund'].includes(action));
    const field = actionForm.elements.departure;
    const extending = action === 'extend';
    byId('extension-field').hidden = !extending;
    field.disabled = !extending;
    field.required = extending;
    field.value = '';
    if (extending) {
      field.min = [metadata.today, addDays(hotelDate(booking.expectedDeparture), 1)].sort().at(-1);
      field.max = addDays(hotelDate(booking.expectedArrival), metadata.maxStayNights);
    }
    actionForm.hidden = false;
    byId('reservation-detail-actions').hidden = true;
    report(byId('reservation-detail-message'));
    (extending ? field : byId('dismiss-action')).focus();
  }

  function drawDetail(booking, actions, readyToCheckIn) {
    byId('reservation-title').textContent = 'Reservation #' + booking.bookingId;
    const info = element('dl', null, 'reception-details');
    for (const [label, value] of [
      ['Guest', booking.guest], ['Hotel', booking.hotel], ['Room', booking.roomNumber + ' · ' + titleCase(booking.roomType)],
      ['Expected arrival', timeLabel(booking.expectedArrival)], ['Expected departure', timeLabel(booking.expectedDeparture)],
      ['Status', bookingStatus(booking.state)], ['Nights', hotelI18n.number(booking.nights)]
    ]) {
      const data = element('dd');
      if (value instanceof Node) data.append(value);
      else data.textContent = value;
      info.append(element('dt', label), data);
    }
    if (booking.checkedOutAt) info.append(element('dt', 'Checked out at'), element('dd', timeLabel(booking.checkedOutAt)));
    if (booking.cancelledAt) info.append(element('dt', 'Cancelled at'), element('dd', timeLabel(booking.cancelledAt)));
    const controls = element('div', null, 'reception-actions');
    controls.id = 'reservation-detail-actions';
    for (const action of actions) {
      const [title, description] = operations[action];
      controls.append(button(title, () => showAction(booking, action, title, description)));
    }
    if (readyToCheckIn === false) controls.append(element('p', 'The room must be cleaned before check-in.', 'reception-muted'));
    const payment = element('a', 'Open payment workspace', 'reception-button');
    payment.href = hotelStaff.paymentLink(booking.bookingId);
    controls.append(payment);
    const finance = element('section', null, 'reception-finance');
    byId('reservation-detail-content').replaceChildren(info, controls, finance);
    window.hotelFinance.load(`/bookings/${booking.bookingId}/finance`, finance);
    return controls;
  }

  async function openDetail(id, initialAction) {
    hotelStaff.setBooking(id);
    detailRequest?.abort();
    const controller = new AbortController();
    detailRequest = controller;
    actionForm.hidden = true;
    bookingAction = null;
    byId('reservation-title').textContent = 'Reservation details';
    byId('reservation-detail-content').replaceChildren();
    const message = byId('reservation-detail-message');
    report(message, 'Loading reservation…');
    if (!detail.open) detail.showModal();
    try {
      const booking = await request('/reception/reservations/' + id, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const actions = [];
      let readyToCheckIn;
      if (booking.state === 'CONFIRMED') {
        const room = await request(`/rooms/${booking.roomId}`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        readyToCheckIn = room.cleaningState === 'CLEANED';
        if (readyToCheckIn) actions.push('check-in');
        actions.push('cancel');
      }
      if (booking.state === 'CHECKEDIN') actions.push('check-out');
      const extensionLimit = addDays(hotelDate(booking.expectedArrival), metadata.maxStayNights);
      if (['CONFIRMED', 'CHECKEDIN'].includes(booking.state) && extensionLimit >= metadata.today &&
          extensionLimit > hotelDate(booking.expectedDeparture)) actions.push('extend');
      const controls = drawDetail(booking, actions, readyToCheckIn);
      report(message);
      if (actions.includes(initialAction)) showAction(booking, initialAction, ...operations[initialAction]);
      if (booking.state === 'CANCELLED') {
        const quote = await request('/bookings/' + id + '/refund/quote', { signal: controller.signal });
        if (controller.signal.aborted) return;
        if (quote.eligible) controls.append(button('Issue refund', () => showAction(booking, 'refund',
          'Issue refund', hotelI18n.t('Record a refund of {amount} under the current cancellation policy?', { amount: currency.format(quote.refundAmount) }))));
        else report(message, hotelI18n.reason(quote.message));
      }
    } catch (error) {
      if (!controller.signal.aborted) report(message, error.message, 'error');
    }
  }

  function submitForm(form, message, operation) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (form.dataset.pending) return;
      const submit = form.querySelector('[type="submit"]');
      const wasDisabled = submit.disabled;
      if (wasDisabled) return;
      form.dataset.pending = 'true';
      submit.disabled = true;
      report(message);
      try {
        await operation(new FormData(form));
      } catch (error) {
        report(message, error.message, 'error');
      } finally {
        delete form.dataset.pending;
        submit.disabled = wasDisabled;
      }
    });
  }

  submitForm(actionForm, byId('reservation-detail-message'), async data => {
    const { booking, action } = bookingAction;
    let body;
    if (action === 'extend') body = { newDeparture: timeInHotelZone(data.get('departure'), metadata.checkOutTime) };
    if (action === 'refund') body = {};
    await request('/bookings/' + booking.bookingId + '/' + action, { method: 'POST', data: body });
    detail.close();
    const messages = { 'check-in': 'Guest checked in.', 'check-out': 'Guest checked out.', extend: 'Stay extended.',
      cancel: 'Reservation cancelled.', refund: 'Refund recorded.' };
    report(notice, messages[action], 'success');
    await refreshView();
  });

  byId('dismiss-action').addEventListener('click', () => {
    if (actionForm.dataset.pending) return;
    actionForm.hidden = true;
    const controls = byId('reservation-detail-actions');
    controls.hidden = false;
    controls.querySelector('button')?.focus();
  });

  const bookingMessage = byId('create-reservation-message');
  const guestSelect = byId('booking-guest');
  const guestSearch = byId('booking-guest-search');

  function updateEstimate() {
    const room = roomsForBooking.find(room => String(room.roomId) === bookingForm.elements.roomId.value);
    const { from, to } = bookingForm.elements;
    const nights = daysBetween(from.value, to.value);
    const label = room && nights > 0
      ? hotelI18n.t('{count} nights · Estimated total {total}', { count: nights, total: currency.format(nights * room.nightlyRate) })
      : '';
    byId('create-estimate').textContent = label;
  }

  async function loadAvailableRooms(preferredRoom) {
    bookingRequest?.abort();
    const controller = new AbortController();
    bookingRequest = controller;
    const submit = bookingForm.querySelector('[type="submit"]');
    const { from, to, hotelId, roomId } = bookingForm.elements;
    from.min = metadata.today;
    to.min = from.value ? addDays(from.value, 1) : addDays(metadata.today, 1);
    to.max = from.value ? addDays(from.value, metadata.maxStayNights) : '';
    roomsForBooking = [];
    submit.disabled = true;
    roomId.disabled = true;
    setOptions(roomId, [['', 'Searching for rooms…']]);
    updateEstimate();
    if (!from.value || !to.value || !from.validity.valid || !to.validity.valid) {
      setOptions(roomId, [['', 'Choose a valid stay first']]);
      report(bookingMessage, 'Select dates within the ' + metadata.maxStayNights + '-night limit.', 'error');
      return;
    }
    report(bookingMessage);
    try {
      const rooms = await request(query('/reception/rooms', { from: from.value, to: to.value, hotelId: hotelId.value }),
        { signal: controller.signal });
      if (controller.signal.aborted) return;
      roomsForBooking = rooms.filter(room => room.availableForStay);
      roomId.disabled = false;
      const options = roomsForBooking.map(room => [room.roomId,
        room.hotel + ' / ' + room.roomNumber + ' · ' + titleCase(room.roomType)]);
      setOptions(roomId, [['', options.length ? 'Select a room' : 'No available rooms'], ...options], preferredRoom);
      submit.disabled = options.length === 0;
      updateEstimate();
    } catch (error) {
      if (!controller.signal.aborted) {
        setOptions(roomId, [['', 'Could not load rooms']]);
        report(bookingMessage, error.message, 'error');
      }
    }
  }

  async function loadGuests(selectedGuest = draftGuest) {
    guestRequest?.abort();
    const controller = new AbortController();
    guestRequest = controller;
    const selectedId = selectedGuest?.guestId ?? guestSelect.value;
    guestSelect.disabled = true;
    setOptions(guestSelect, [['', 'Loading guests…']]);
    try {
      const data = await request(query('/reception/guests', { search: guestSearch.value }), { signal: controller.signal });
      if (controller.signal.aborted) return;
      const guests = data.rows;
      if (selectedGuest && !guests.some(guest => guest.guestId === selectedGuest.guestId)) guests.unshift(selectedGuest);
      const options = guests.map(guest => [guest.guestId, guest.firstName + ' ' + guest.lastName + ' · #' + guest.guestId]);
      setOptions(guestSelect, [['', options.length ? 'Select a guest' : 'No matching guests'], ...options], selectedId);
    } catch (error) {
      if (!controller.signal.aborted) {
        setOptions(guestSelect, [['', 'Could not load guests']]);
        report(bookingMessage, error.message, 'error');
      }
    } finally {
      if (!controller.signal.aborted) guestSelect.disabled = false;
    }
  }

  function openBooking(room, from = metadata.today, to = addDays(from, 1)) {
    bookingForm.reset();
    draftGuest = null;
    bookingForm.elements.from.value = from;
    bookingForm.elements.to.value = to;
    setOptions(bookingForm.elements.hotelId, hotelOptions(), room?.hotelId ?? filtersBySection.get(currentSection)?.hotelId);
    byId('standard-times').textContent = hotelI18n.t('Check-in {arrival} · Check-out {departure} ({zone})', {
      arrival: metadata.checkInTime.slice(0, 5), departure: metadata.checkOutTime.slice(0, 5), zone: metadata.zone
    });
    create.showModal();
    loadAvailableRooms(room?.roomId);
    loadGuests();
  }

  for (const field of ['from', 'to', 'hotelId']) {
    bookingForm.elements[field].addEventListener('change', event => {
      const { from, to, roomId } = bookingForm.elements;
      if (event.target === from && from.value && (!to.value || to.value <= from.value)) {
        to.value = addDays(from.value, 1);
      }
      loadAvailableRooms(roomId.value);
    });
  }
  bookingForm.elements.roomId.addEventListener('change', updateEstimate);
  let guestTimer;
  guestSearch.addEventListener('input', () => {
    draftGuest = null;
    clearTimeout(guestTimer);
    guestTimer = setTimeout(loadGuests, 180);
  });

  submitForm(bookingForm, bookingMessage, async data => {
    const guestId = Number(data.get('guestId'));
    const roomId = Number(data.get('roomId'));
    if (!guestId || !roomId) throw new Error('Select an available room and a guest.');
    const created = await request('/bookings', { method: 'POST', data: {
      guest: { guestId }, room: { roomId },
      expectedArrival: timeInHotelZone(data.get('from'), metadata.checkInTime),
      expectedDeparture: timeInHotelZone(data.get('to'), metadata.checkOutTime)
    } });
    create.close();
    report(notice, 'Reservation #' + created.bookingId + ' created.', 'success');
    await refreshView();
  });

  let fromBooking;
  function openRegistration(inBooking) {
    fromBooking = inBooking;
    byId('register-guest-form').reset();
    report(byId('register-guest-message'));
    register.showModal();
  }

  byId('register-from-booking').addEventListener('click', () => openRegistration(true));
  submitForm(byId('register-guest-form'), byId('register-guest-message'), async fields => {
    const guest = await request('/guests', { method: 'POST', data: Object.fromEntries(fields) });
    register.close();
    if (fromBooking && create.open) {
      guestSearch.value = '';
      draftGuest = guest;
      await loadGuests(guest);
      report(bookingMessage, 'Guest registered and selected.', 'success');
    } else {
      report(notice, 'Guest registered.', 'success');
      await refreshView();
    }
  });

  const guestAccountForm = byId('reception-guest-account-form');
  function openGuestAccount() {
    guestAccountForm.reset();
    report(byId('reception-guest-account-message'));
    guestAccount.showModal();
  }
  submitForm(guestAccountForm, byId('reception-guest-account-message'), async fields => {
    await request('/guest-accounts', { method: 'POST', data: Object.fromEntries(fields) });
    guestAccountForm.reset();
    guestAccount.close();
    report(notice, 'Guest login created.', 'success');
  });

  for (const dialog of [detail, create, register, guestAccount]) {
    dialog.addEventListener('cancel', event => {
      if (dialog.querySelector('form[data-pending]')) event.preventDefault();
    });
    for (const close of dialog.querySelectorAll('[data-close]')) {
      close.addEventListener('click', () => {
        if (!dialog.querySelector('form[data-pending]')) dialog.close();
      });
    }
  }
  detail.addEventListener('close', () => {
    detailRequest?.abort();
    hotelStaff.setBooking();
  });
  create.addEventListener('close', () => {
    bookingRequest?.abort();
    guestRequest?.abort();
    clearTimeout(guestTimer);
  });

  const loginMessage = byId('reception-login-message');

  function showLogin(message = '') {
    hotelAuth.clearCredentials();
    metadata = null;
    calendarMode = 'week';
    calendarStart = null;
    calendarEnd = null;
    filtersBySection.clear();
    hotelStaff.remember('reception', null);
    viewRequest?.abort();
    for (const dialog of [register, create, detail, guestAccount]) if (dialog.open) dialog.close();
    byId('reception-app').hidden = true;
    view.replaceChildren();
    byId('reception-sign-in').hidden = false;
    report(loginMessage, message, message ? 'error' : '');
  }

  async function enterWorkspace() {
    const account = await hotelAuth.getAccount();
    if (!account.roles.some(role => ['ADMIN', 'RECEPTIONIST'].includes(role))) {
      showLogin('This account does not have access to the Receptionist Panel.');
      return;
    }
    metadata = await request('/reception/metadata');
    hotelStaff.setAccount(account);
    const saved = hotelStaff.remember('reception');
    if (saved) {
      for (const [section, filters] of Object.entries(saved.filters ?? {})) {
        if (Object.hasOwn(sections, section)) filtersBySection.set(section, filters);
      }
      calendarMode = saved.calendarMode || 'week';
      calendarStart = saved.calendarStart;
      calendarEnd = saved.calendarEnd;
    }
    byId('reception-username').textContent = account.username;
    byId('reception-username').translate = false;
    const admin = account.roles.includes('ADMIN');
    byId('reception-role').textContent = admin ? 'Administrator' : 'Receptionist';
    byId('reception-admin-link').hidden = !admin;
    byId('reception-sign-in').hidden = true;
    byId('reception-app').hidden = false;
    navigate(true);
    const booking = hotelStaff.selectedBooking();
    if (booking) openDetail(booking);
  }

  const loginForm = byId('reception-login');
  submitForm(loginForm, loginMessage, async fields => {
    await hotelAuth.authenticate(fields.get('username'), fields.get('password'));
    loginForm.reset();
    await enterWorkspace();
  });

  byId('reception-new').addEventListener('click', () => openBooking());
  byId('reception-logout').addEventListener('click', () => {
    showLogin('Signed out.');
    loginForm.elements.username.focus();
  });
  window.addEventListener('hashchange', () => navigate(true));
  window.addEventListener('hotel-auth-required', () => showLogin('Sign in again to continue.'));
  compactCalendar.addEventListener('change', event => {
    const filters = view.querySelector('.calendar-filters');
    if (filters) filters.open = !event.matches;
  });
  if (hotelAuth.getCredentials()) enterWorkspace().catch(error => showLogin(error.message));
})();
