(() => {
  hotelI18n.register?.({
    'Staff workspace': 'Рабочая панель',
    'Staff menu': 'Меню сотрудника',
    'Menu': 'Меню',
    'Skip to content': 'К содержимому',
    'Guest website': 'Сайт для гостей',
    'Operations': 'Операции',
    'Property': 'Отель',
    'Management': 'Управление',
    'Finance': 'Финансы',
    'Back to booking': 'К бронированию',
    'Back to workspace': 'К рабочей панели',
    'Booking payment details': 'Оплата бронирования',
    'Confirm payment completion': 'Подтвердите завершение платежа',
    'Mark payment as failed?': 'Отметить платёж как неуспешный?',
    'Record {amount} as received for booking #{id}?': 'Подтвердить получение {amount} по бронированию №{id}?',
    'Mark the {amount} payment for booking #{id} as failed?': 'Отметить платёж {amount} по бронированию №{id} как неуспешный?',
    'Amount to settle': 'Остаток к оплате',
    'Booking summary': 'Сводка бронирования',
    'Open payment workspace': 'Открыть платежи',
    'Choose a booking to view its balance and transaction history.': 'Выберите бронирование, чтобы посмотреть остаток и историю операций.',
    'Search rooms by hotel or readiness and update their cleaning state.': 'Найдите номера по отелю или готовности и обновите их состояние.',
    'Cleaning summary': 'Сводка уборки',
    'Room readiness': 'Готовность номеров',
    'Room list': 'Список номеров',
    'Showing all rooms for the selected hotel.': 'Сводка по всем номерам выбранного отеля.',
    'Showing all rooms across hotels.': 'Сводка по всем номерам отелей.',
    'Review this change before continuing.': 'Проверьте изменение перед подтверждением.',
    'Monitor room inventory, booking activity and guest feedback.': 'Следите за номерным фондом, бронированиями и отзывами гостей.',
    'Manage properties in the guest catalogue.': 'Управляйте отелями в гостевом каталоге.',
    'Manage room types, readiness and nightly rates.': 'Управляйте типами, готовностью и тарифами номеров.',
    'Find guest profiles and contact details.': 'Находите профили гостей и контактные данные.',
    'Find current stays and review their details.': 'Находите текущие бронирования и проверяйте их детали.',
    'Review archived stays and booking history.': 'Просматривайте архив и историю бронирований.',
    'Review and moderate guest feedback.': 'Проверяйте и модерируйте отзывы гостей.',
    'Review recorded refunds and their status.': 'Просматривайте возвраты и их статусы.',
    'Review issued keycards and access status.': 'Проверяйте выданные ключ-карты и право доступа.',
    'Preview, export or print hotel reports.': 'Просматривайте, выгружайте или печатайте отчёты отеля.',
    'Confirm check-out': 'Подтвердите выезд',
    'Confirm refund': 'Подтвердите возврат',
    'Could not load the arrival queue. Try again.': 'Не удалось загрузить список заездов. Попробуйте ещё раз.',
    'Could not connect. Try again.': 'Не удалось подключиться. Попробуйте ещё раз.',
    'Create a guest profile for passport verification and reservations.': 'Создайте профиль гостя для проверки паспорта и бронирования.',
    '✓ Guest {name} (Passport: {passport}) registered successfully.': '✓ Гость {name} (паспорт: {passport}) успешно зарегистрирован.'
  });

  const navItems = [
    ['reception.html#overview', 'Overview', 'dashboard', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#calendar', 'Reservation Calendar', 'calendar', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#reservations', 'Reservations', 'bookings', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#arrivals', 'Arrivals', 'arrivals', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#departures', 'Departures', 'departures', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#rooms', 'Rooms', 'rooms', ['ADMIN', 'RECEPTIONIST']],
    ['reception.html#guests', 'Guests', 'guests', ['ADMIN', 'RECEPTIONIST']],
    ['payments.html', 'Payments', 'payments', ['ADMIN', 'RECEPTIONIST']],
    ['housekeeping.html', 'Housekeeping', 'clean', ['HOUSEKEEPING']],
    ['admin.html', 'Administration', 'admin', ['ADMIN']]
  ];

  const icons = {
    dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
    calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2',
    bookings: 'M6 4h12v16H6z M9 8h6m-6 4h6m-6 4h3',
    arrivals: 'M15 4h5v16h-5m-12-8h12M9 6l6 6-6 6',
    departures: 'M9 4H4v16h5m12-8H9m6-6-6 6 6 6',
    rooms: 'M3 5v14m18-2v2M3 15h18v-3a2 2 0 0 0-2-2H9v5M3 10h6',
    guests: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m17 0v-2a4 4 0 0 0-3-4 M13 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm3-3a3 3 0 0 1 0 6',
    payments: 'M3 6h18v12H3z M3 10h18m-14 4h3',
    clean: 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z M19 15v5m-2-2h5',
    admin: 'M4 6h16M4 12h16M4 18h16 M9 4v4m6 2v4m-5 2v4',
    hotels: 'M4 21h16M6 21V4h12v17M9 8h1m4 0h1m-6 4h1m4 0h1m-4 9v-4h2v4',
    archive: 'M4 4h16v4H4zm2 4v12h12V8m-9 4h6',
    refunds: 'M8 8l-4 4 4 4m-4-4h12a4 4 0 0 1 0 8',
    keycards: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zm2 5h4v3H7z',
    reviews: 'M4 5h16v12H9l-5 4zm4 5h8m-8 3h5',
    reports: 'M5 4h14v16H5zm4 12v-3m3 3v-6m3 6V8',
    desk: 'M3 8h18v3H3zm2 3v9m14-9v9M8 8V5h8v3',
    website: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M3 12h18M12 3c-4 4-4 14 0 18 4-4 4-14 0-18'
  };

  function icon(name) {
    const namespace = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(namespace, 'svg');
    const path = document.createElementNS(namespace, 'path');
    svg.classList.add('staff-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', icons[name]);
    svg.append(path);
    return svg;
  }

  function decorateLinks(root) {
    root.querySelectorAll('[data-icon]').forEach(link => {
      if (!link.querySelector('svg')) link.prepend(icon(link.dataset.icon));
    });
  }

  function setAccount(account) {
    const role = account && hotelAuth.role(account);
    for (const identity of document.querySelectorAll('[data-staff-identity]')) {
      identity.hidden = !role;
      if (!role) continue;
      identity.querySelector('[data-staff-name]').textContent = account.username;
      identity.querySelector('[data-staff-role]').textContent = hotelI18n.status(role);
    }
    for (const nav of document.querySelectorAll('[data-staff-shared-nav]')) {
      nav.replaceChildren();
      for (const [href, label, symbol, roles] of navItems) {
        if (!roles.includes(role)) continue;
        const link = document.createElement('a');
        link.href = href;
        link.className = 'staff-nav-item';
        link.textContent = label;
        link.dataset.icon = symbol;
        if (new URL(href, location.href).pathname === location.pathname && !href.includes('#')) {
          link.setAttribute('aria-current', 'page');
        }
        nav.append(link);
      }
      decorateLinks(nav);
    }
  }

  function setSection(label) {
    document.querySelectorAll('[data-staff-section]').forEach(node => { node.textContent = label; });
  }

  function remember(section, fields) {
    const name = 'hotel.staff.' + section;
    try {
      if (fields === null) return sessionStorage.removeItem(name);
      if (fields !== undefined) return sessionStorage.setItem(name, JSON.stringify(fields));
      return JSON.parse(sessionStorage.getItem(name));
    } catch {
      return null;
    }
  }

  function setBooking(id) {
    const url = new URL(location.href);
    if (id) url.searchParams.set('bookingId', id);
    else url.searchParams.delete('bookingId');
    history.replaceState(history.state, '', url);
  }

  function selectedBooking() {
    const value = new URLSearchParams(location.search).get('bookingId');
    return value && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
  }

  function paymentLink(id) {
    const current = new URL(location.href);
    const local = current.pathname.split('/').pop() + current.search + current.hash;
    return 'payments.html?' + new URLSearchParams({ bookingId: id, returnTo: local });
  }

  function confirm(title, message, confirmLabel, { danger = false } = {}) {
    if (document.querySelector('.staff-confirm[open]')) return Promise.resolve(false);
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'staff-confirm';
      dialog.setAttribute('aria-labelledby', 'staff-confirm-title');
      dialog.setAttribute('aria-describedby', 'staff-confirm-message');
      const heading = document.createElement('h2');
      heading.id = 'staff-confirm-title';
      heading.textContent = title;
      const description = document.createElement('p');
      description.id = 'staff-confirm-message';
      description.textContent = message;
      const form = document.createElement('form');
      form.method = 'dialog';
      const dismiss = document.createElement('button');
      dismiss.value = 'cancel';
      dismiss.className = 'btn btn-secondary';
      dismiss.textContent = 'Back';
      dismiss.autofocus = true;
      const accept = document.createElement('button');
      accept.value = 'confirm';
      accept.className = danger ? 'btn btn-danger' : 'btn btn-primary';
      accept.textContent = confirmLabel;
      form.append(dismiss, accept);
      dialog.append(heading, description, form);
      dialog.addEventListener('close', () => {
        const confirmed = dialog.returnValue === 'confirm';
        dialog.remove();
        resolve(confirmed);
      }, { once: true });
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  decorateLinks(document);
  document.querySelectorAll('[data-staff-menu]').forEach(toggle => {
    const nav = document.getElementById(toggle.getAttribute('aria-controls'));
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      nav.toggleAttribute('data-expanded', open);
    });
  });

  const narrow = matchMedia('(max-width: 760px)');
  function placeGuestLink() {
    document.querySelectorAll('.staff-sidebar').forEach(sidebar => {
      const link = sidebar.querySelector('.staff-public-link');
      const menu = sidebar.querySelector('[data-staff-menu]');
      if (!link || !menu) return;
      if (narrow.matches && link.parentElement !== menu.parentElement) menu.before(link);
      if (!narrow.matches && link.parentElement !== sidebar) sidebar.append(link);
    });
  }
  placeGuestLink();
  narrow.addEventListener('change', placeGuestLink);

  window.hotelStaff = { setAccount, setSection, remember, setBooking, selectedBooking, paymentLink, confirm };
})();
