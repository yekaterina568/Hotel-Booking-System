(() => {
  const header = document.querySelector('[data-site-header]');
  const footer = document.querySelector('[data-site-footer]');
  const page = document.body.dataset.sitePage;

  if (header) {
    header.className = 'site-header';
    header.innerHTML = [
      '<a class="site-skip" href="#main-content">Skip to content</a>',
      '<div class="site-container site-header-inner">',
      '<a class="site-brand" href="index.html"><span class="site-brand-mark" aria-hidden="true"></span>Hotel Booking</a>',
      '<nav class="site-nav" aria-label="Guest navigation">',
      '<a href="hotels.html" data-nav="hotels">Hotels</a>',
      '<a href="reviews.html" data-nav="reviews">Guest reviews</a>',
      '</nav>',
      '<div class="site-header-actions"><div data-language-slot></div>',
      '<a class="site-button secondary site-account-link" href="sign-in.html" data-site-account>Sign in</a>',
      '</div></div>'
    ].join('');
    const current = ['catalog', 'hotel', 'checkout'].includes(page) ? 'hotels' : page;
    header.querySelector('[data-nav="' + current + '"]')?.setAttribute('aria-current', 'page');
    const account = header.querySelector('[data-site-account]');
    async function updateAccount() {
      if (hotelAuth.getCredentials()) {
        try {
          const role = hotelAuth.role(await hotelAuth.getAccount());
          const destination = { GUEST: 'guest.html', ADMIN: 'admin.html', RECEPTIONIST: 'reception.html', HOUSEKEEPING: 'housekeeping.html' }[role];
          if (destination) {
            account.href = destination;
            account.textContent = role === 'GUEST' ? 'My account' : 'Staff workspace';
            return;
          }
        } catch { /* Sign-in remains available when the current session cannot be verified. */ }
      }
      account.href = 'sign-in.html';
      account.textContent = 'Sign in';
    }
    updateAccount();
    window.addEventListener('hotel-auth-required', updateAccount);
  }

  if (footer) {
    footer.className = 'site-footer';
    footer.innerHTML = [
      '<div class="site-container site-footer-inner">',
      '<a class="site-brand" href="index.html"><span class="site-brand-mark" aria-hidden="true"></span>Hotel Booking</a>',
      '<nav aria-label="Footer navigation"><a href="hotels.html">Hotels</a><a href="reviews.html">Guest reviews</a>',
      '<a href="sign-in.html?mode=staff">Staff sign-in <span aria-hidden="true">↗</span></a></nav>',
      '</div>'
    ].join('');
  }

  function element(tag, value, className, rawText = false) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    if (rawText) node.translate = false;
    return node;
  }

  function link(label, url, className) {
    const node = element('a', label, className);
    node.href = url;
    return node;
  }

  function url(path, params) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value != null && value !== '') query.set(key, value);
    }
    return path + (query.size ? '?' + query : '');
  }

  function positiveId(value) {
    return /^[1-9]\d{0,15}$/.test(value || '') && Number.isSafeInteger(Number(value)) ? value : '';
  }

  function plainDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
    const date = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? value : '';
  }

  function nights(from, to) {
    if (!plainDate(from) || !plainDate(to)) return 0;
    return (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000;
  }

  function dateLabel(value) {
    return hotelI18n.date(value + 'T00:00:00Z', { dateStyle: 'medium', timeZone: 'UTC' });
  }

  function dateRange(from, to) {
    return hotelI18n.dateRange(new Date(from + 'T00:00:00Z'), new Date(to + 'T00:00:00Z'),
      { dateStyle: 'medium', timeZone: 'UTC' });
  }

  function cleanParams(query = new URLSearchParams(location.search)) {
    return {
      hotelId: positiveId(query.get('hotelId')),
      roomId: positiveId(query.get('roomId')),
      from: plainDate(query.get('from')),
      to: plainDate(query.get('to')),
      q: (query.get('q') || '').trim().slice(0, 100),
      city: (query.get('city') || '').trim().slice(0, 100)
    };
  }

  function reviewCard(review, zone = 'UTC') {
    const card = element('article', null, 'site-review-card');
    const head = element('header', null, 'site-review-card-header');
    head.append(element('h3', review.author, null, true));
    const stars = element('span', '★'.repeat(review.rating) + '☆'.repeat(5 - review.rating), 'site-review-stars');
    stars.setAttribute('aria-label', hotelI18n.t('Rating: {rating} out of 5', { rating: hotelI18n.number(review.rating) }));
    head.append(stars);
    const time = element('time', hotelI18n.date(review.createdAt, { dateStyle: 'medium', timeZone: zone }), 'site-muted');
    time.dateTime = review.createdAt;
    card.append(head, time, element('p', review.comment, null, true));
    return card;
  }

  window.hotelSite = { element, link, url, positiveId, plainDate, nights, dateLabel, dateRange, cleanParams, reviewCard };
})();
