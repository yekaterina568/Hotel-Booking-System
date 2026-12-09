(() => {
  const { element, link, url, nights, dateRange, cleanParams, reviewCard } = hotelSite;
  const params = cleanParams();
  const search = new URLSearchParams(location.search);
  const roomTypes = ['SINGLE', 'DOUBLE', 'TWIN', 'TRIPLE', 'FAMILY', 'SUITE', 'DELUXE', 'PRESIDENTIAL'];
  const roomType = roomTypes.includes(search.get('roomType')) ? search.get('roomType') : '';
  const dateForms = [...document.querySelectorAll('[data-date-form]')];
  const filterContext = { q: params.q, city: params.city, from: params.from, to: params.to };
  let settings;
  const request = path => hotelAuth.request(path, { anonymous: true });
  const stayLength = (from, to) => nights(from, to);

  function showStatus(node, text, action, kind = '') {
    node.replaceChildren(element('p', text));
    node.dataset.kind = kind;
    node.hidden = false;
    if (action) node.append(action);
  }

  function retry(callback) {
    const button = element('button', 'Try again', 'site-button secondary');
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }

  function configureDates(form) {
    const { from, to } = form.elements;
    if (settings?.today) from.min = settings.today;
    if (from.value) to.min = from.value;
    else if (settings?.today) to.min = settings.today;
  }

  function validateDates(form) {
    const { from, to } = form.elements;
    if (!from.value && !to.value) return '';
    if (!from.value || !to.value) return 'Choose both check-in and check-out dates.';
    const count = stayLength(from.value, to.value);
    if (settings?.today && from.value < settings.today) return 'Choose a check-in date from today onward.';
    if (count < 1) return 'Check-out must be later than check-in.';
    if (settings?.maxStayNights && count > settings.maxStayNights) {
      return hotelI18n.t('The maximum stay is {count} nights.', { count: settings.maxStayNights });
    }
    return '';
  }

  for (const form of dateForms) {
    const { from, to } = form.elements;
    const message = form.querySelector('[data-date-message]');
    from.value = params.from;
    to.value = params.to;
    from.addEventListener('change', () => configureDates(form));
    form.addEventListener('input', () => {
      message.hidden = true;
      message.textContent = '';
    });
    form.addEventListener('submit', event => {
      const warning = validateDates(form);
      if (!warning) return;
      event.preventDefault();
      message.textContent = warning;
      message.hidden = false;
      (!from.value || from.value < (settings?.today || '') ? from : to).focus();
    });
  }

  function setSettings(value) {
    settings = value;
    dateForms.forEach(configureDates);
    for (const [attribute, time] of [['[data-check-in]', value.checkInTime], ['[data-check-out]', value.checkOutTime]]) {
      const node = document.querySelector(attribute);
      if (node && time) node.textContent = time.slice(0, 5);
    }
  }

  function propertyArt(index, variant = '') {
    const art = element('div', null, ['site-card-art', variant].filter(Boolean).join(' '));
    art.dataset.art = String(index % 3);
    art.setAttribute('aria-hidden', 'true');
    return art;
  }

  function hotelCard(hotel, index) {
    const card = element('article', null, 'site-hotel-card');
    card.dataset.testid = 'hotel-card';
    const detailLink = url('hotel.html', { ...filterContext, hotelId: hotel.hotelId });
    const title = element('h3');
    const titleLink = link(hotel.name, detailLink, 'site-hotel-title');
    titleLink.translate = false;
    title.append(titleLink);
    const content = element('div', null, 'site-hotel-card-copy');
    if (hotel.city) content.append(element('p', hotel.city, 'site-hotel-city', true));
    content.append(title);
    if (hotel.address) content.append(element('p', hotel.address, 'site-hotel-address', true));
    if (hotel.description) content.append(element('p', hotel.description, 'site-hotel-description', true));
    const action = link('Open hotel', detailLink, 'site-text-link');
    action.append(element('span', '→'));
    action.lastElementChild.setAttribute('aria-hidden', 'true');
    content.append(action);
    card.append(propertyArt(index), content);
    return card;
  }

  async function loadCatalog(home) {
    const result = document.querySelector('[data-hotel-results]');
    const status = document.querySelector('[data-hotel-status]');
    const count = document.querySelector('[data-hotel-count]');
    showStatus(status, 'Loading hotels…');
    result.replaceChildren();
    try {
      const allHotels = await request('/public/hotels');
      const cityFilter = document.querySelector('[data-city-filter]');
      if (cityFilter) {
        const cities = [...new Set(allHotels.map(hotel => hotel.city).filter(Boolean))].sort();
        cityFilter.replaceChildren(new Option('All cities', ''), ...cities.map(city => {
          const option = new Option(city, city);
          option.translate = false;
          return option;
        }));
        cityFilter.value = params.city;
        if (cityFilter.selectedIndex < 0) cityFilter.selectedIndex = 0;
      }

      const datalist = document.getElementById('home-destinations');
      if (datalist) {
        const suggestions = [...new Set(allHotels.flatMap(hotel => [hotel.name, hotel.city]).filter(Boolean))].sort();
        datalist.replaceChildren(...suggestions.map(item => {
          const option = new Option(item, item);
          option.translate = false;
          return option;
        }));
      }

      const query = params.q.toLocaleLowerCase();
      const indexed = allHotels.map((hotel, index) => ({ hotel, index }));
      const matching = home ? indexed.slice(0, 3) : indexed.filter(({ hotel }) =>
        (!params.city || params.city === hotel.city) &&
        [hotel.name, hotel.address, hotel.city, hotel.description].some(value => value?.toLocaleLowerCase().includes(query))
      );
      if (count) count.textContent = hotelI18n.t('{count} hotels found', { count: hotelI18n.number(matching.length) });
      if (!matching.length) {
        showStatus(status, allHotels.length ? 'No hotels match your search.' : 'No hotels are listed yet.',
          !home && allHotels.length ? link('Clear filters', url('hotels.html', { from: params.from, to: params.to }), 'site-button secondary') : null);
        return;
      }
      status.hidden = true;
      result.replaceChildren(...matching.map(({ hotel, index }) => hotelCard(hotel, index)));
    } catch {
      if (count) count.textContent = '';
      showStatus(status, 'Could not load hotels.', retry(() => loadCatalog(home)), 'error');
    }
  }

  function roomCard(room) {
    const card = element('article', null, 'site-room-card');
    card.dataset.testid = 'room-card';
    const info = element('div', null, 'site-room-info');
    const icon = element('span', null, 'site-room-symbol');
    icon.setAttribute('aria-hidden', 'true');
    const details = element('div', null, 'site-room-details');
    details.append(element('h3', hotelI18n.status(room.roomType)),
      element('p', hotelI18n.t('Room {room}', { room: room.roomNumber })),
      element('p', dateRange(params.from, params.to), 'site-muted'));
    info.append(icon, details);
    const actions = element('div', null, 'site-room-actions');
    const duration = stayLength(params.from, params.to);
    const price = element('div', null, 'site-room-price');
    if (room.pricePerNight != null) {
      price.append(element('strong', hotelI18n.money(room.pricePerNight)), element('span', 'Price per night'));
      const estimated = element('div', null, 'site-room-estimate');
      estimated.append(element('span', duration === 1 ? '1 night' : hotelI18n.t('{count} nights', { count: duration })),
        element('span', 'Estimated total'),
        element('strong', hotelI18n.money(room.pricePerNight * duration)));
      actions.append(price, estimated);
    }
    const choose = link('Choose room', url('checkout.html', {
      hotelId: params.hotelId, roomId: room.roomId, from: params.from, to: params.to, q: params.q, city: params.city
    }), 'site-button primary');
    choose.dataset.testid = 'choose-room';
    actions.append(choose);
    const availability = element('span', 'Available for these dates', 'site-availability');
    card.append(info, actions, availability);
    return card;
  }

  async function loadRooms() {
    const status = document.querySelector('[data-room-status]');
    const list = document.querySelector('[data-room-results]');
    const count = document.querySelector('[data-room-count]');
    showStatus(status, 'Checking available rooms…');
    list.replaceChildren();
    count.textContent = '';
    const query = params.from && params.to ? { from: params.from, to: params.to, roomType } : {};
    try {
      const data = await request(url('/public/hotels/' + params.hotelId + '/availability', query));
      setSettings(data);
      if (!query.from) {
        showStatus(status, 'Choose your dates to see availability.');
        return;
      }
      if (!data.rooms.length) {
        showStatus(status, 'No rooms match these dates and filters.');
        return;
      }
      status.hidden = true;
      count.textContent = hotelI18n.t('{count} rooms available', { count: hotelI18n.number(data.rooms.length) });
      list.replaceChildren(...data.rooms.map(roomCard));
    } catch (error) {
      const message = error.status && error.status < 500 ? error.message : 'Could not check availability.';
      showStatus(status, message, retry(loadRooms), 'error');
    }
  }

  async function loadHotelReviews() {
    const reviews = document.querySelector('[data-hotel-review-list]');
    const status = document.querySelector('[data-hotel-review-status]');
    const average = document.querySelector('[data-property-rating]');
    const allReviews = document.querySelector('[data-all-hotel-reviews]');
    showStatus(status, 'Loading reviews…');
    try {
      const result = await request('/public/hotels/' + params.hotelId + '/reviews');
      if (!result.totalCount || result.averageRating == null) {
        average.hidden = true;
        allReviews.hidden = true;
        showStatus(status, 'No published reviews.');
        return;
      }
      const rating = hotelI18n.number(result.averageRating, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const total = result.totalCount === 1 ? '1 published review' : hotelI18n.t('{count} published reviews', { count: hotelI18n.number(result.totalCount) });
      const star = element('span', '★ ');
      star.setAttribute('aria-hidden', 'true');
      const value = element('strong');
      value.append(star, element('span', rating));
      average.replaceChildren(value, element('span', total));
      average.hidden = false;
      allReviews.href = url('reviews.html', { hotelId: params.hotelId, from: params.from, to: params.to });
      allReviews.hidden = false;
      status.hidden = true;
      reviews.replaceChildren(...result.reviews.slice(0, 3).map(review => reviewCard(review, settings?.zone)));
    } catch {
      showStatus(status, 'Could not load hotel reviews.', retry(loadHotelReviews), 'error');
    }
  }

  async function loadHotel() {
    const alert = document.querySelector('[data-hotel-detail-status]');
    const detail = document.querySelector('[data-hotel-detail]');
    const catalog = url('hotels.html', filterContext);
    document.querySelector('[data-hotel-back]').href = catalog;
    if (!params.hotelId) {
      showStatus(alert, 'Hotel not found.', link('Back to hotels', catalog, 'site-button secondary'), 'error');
      return;
    }
    try {
      const list = await request('/public/hotels');
      const selected = list.find(hotel => String(hotel.hotelId) === params.hotelId);
      if (!selected) {
        showStatus(alert, 'Hotel not found.', link('Back to hotels', catalog, 'site-button secondary'), 'error');
        return;
      }
      for (const [selector, value] of [['[data-hotel-crumb]', selected.name], ['[data-property-name]', selected.name],
        ['[data-property-city]', selected.city], ['[data-property-address]', selected.address],
        ['[data-property-description]', selected.description]]) {
        const node = document.querySelector(selector);
        node.textContent = value;
        node.translate = false;
        node.hidden = !value;
      }
      document.querySelector('[data-property-about]').hidden = !selected.description;
      document.querySelector('[data-property-art]').replaceChildren(propertyArt(list.indexOf(selected), 'site-property-illustration'));
      const form = document.querySelector('[data-room-filter]');
      form.action = 'hotel.html#hotel-rooms';
      const context = form.querySelector('[data-hotel-form-context]');
      context.replaceChildren();
      for (const [key, value] of [['hotelId', params.hotelId], ['q', params.q], ['city', params.city]]) {
        if (!value) continue;
        const input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = value;
        context.append(input);
      }
      form.elements.roomType.value = roomType;
      alert.hidden = true;
      detail.hidden = false;
      if (location.hash === '#hotel-rooms') document.getElementById('hotel-rooms').scrollIntoView();
      await loadRooms();
      loadHotelReviews();
    } catch {
      showStatus(alert, 'Could not load hotels.', retry(loadHotel), 'error');
    }
  }

  const page = document.body.dataset.sitePage;
  if (page === 'hotel') loadHotel();
  if (page === 'home' || page === 'catalog') {
    request('/public/stay-settings').then(setSettings).catch(() => {
      // Local date order still works while the hotel clock is unavailable.
    });
    const filters = document.querySelector('[data-catalog-filter]');
    if (filters) {
      filters.elements.q.value = params.q;
      document.querySelector('[data-clear-filters]').href = url('hotels.html', { from: params.from, to: params.to });
      if (params.from && params.to && stayLength(params.from, params.to) > 0) {
        const dates = document.querySelector('[data-selected-dates]');
        dates.textContent = hotelI18n.t('Stay dates: {dates}', { dates: dateRange(params.from, params.to) });
        dates.hidden = false;
      }
    }
    loadCatalog(page === 'home');
  }
})();
