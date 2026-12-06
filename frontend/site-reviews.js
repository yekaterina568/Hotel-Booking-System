(() => {
  const panel = document.querySelector('[data-public-reviews]');
  const { element, link, url, cleanParams, reviewCard } = hotelSite;
  const { from, to } = cleanParams();
  panel.className = 'site-review-layout';
  panel.innerHTML = [
    '<aside class="site-panel site-review-filters">',
    '<h2>Filters</h2>',
    '<label class="site-field">Choose a hotel <select data-review-hotel></select></label>',
    '<label class="site-field">Rating <select data-review-rating>',
    '<option value="">All ratings</option><option value="5">5 ★</option><option value="4">4 ★</option>',
    '<option value="3">3 ★</option><option value="2">2 ★</option><option value="1">1 ★</option>',
    '</select></label>',
    '<label class="site-field">Sort by <select data-review-sort>',
    '<option value="newest">Most recent</option><option value="highest">Highest rating</option><option value="lowest">Lowest rating</option>',
    '</select></label>',
    '<a class="site-text-link" data-review-hotel-link hidden>Open hotel</a>',
    '</aside>',
    '<div>',
    '<header class="site-review-summary" data-review-summary hidden><div><h2 data-review-hotel-name translate="no"></h2>',
    '<p class="site-muted" data-review-hotel-city translate="no"></p></div>',
    '<div><div data-review-average>—</div><p class="site-muted" data-review-count></p></div></header>',
    '<div class="site-status" data-review-message role="status">Loading reviews…</div>',
    '<div class="site-review-list" data-review-list></div>',
    '</div>'
  ].join('');

  const field = key => panel.querySelector('[data-review-' + key + ']');
  const choose = field('hotel');
  const rating = field('rating');
  const sort = field('sort');
  const alert = field('message');
  const reviews = field('list');
  const summary = field('summary');
  let hotels = [];
  let result;
  let request;
  let zone = 'UTC';

  function defaultHotel() {
    return hotels.find(item => item.defaultHotel) || hotels[0];
  }

  function alignWithUrl() {
    const query = new URLSearchParams(location.search);
    const specified = hotels.find(item => String(item.hotelId) === query.get('hotelId'));
    choose.value = String((specified || defaultHotel())?.hotelId || '');
    rating.value = /^[1-5]$/.test(query.get('rating') || '') ? query.get('rating') : '';
    sort.value = ['highest', 'lowest'].includes(query.get('sort')) ? query.get('sort') : 'newest';
  }

  function reflectUrl() {
    history.pushState(null, '', url('reviews.html', {
      hotelId: choose.value,
      rating: rating.value,
      sort: sort.value === 'newest' ? '' : sort.value,
      from, to
    }));
  }

  function message(text, action, kind = '') {
    alert.replaceChildren(element('p', text));
    alert.hidden = !text;
    alert.dataset.kind = kind;
    if (action) alert.append(action);
  }

  function retry(callback) {
    const button = element('button', 'Try again', 'site-button secondary');
    button.type = 'button';
    button.addEventListener('click', callback);
    return button;
  }

  function render() {
    if (!result) return;
    const filters = result.reviews.filter(review => !rating.value || Number(rating.value) === review.rating);
    if (sort.value === 'highest') filters.sort((a, b) => b.rating - a.rating);
    if (sort.value === 'lowest') filters.sort((a, b) => a.rating - b.rating);
    if (result.averageRating == null) {
      field('average').textContent = '—';
    } else {
      const star = element('span', '★ ');
      star.setAttribute('aria-hidden', 'true');
      const value = hotelI18n.number(result.averageRating, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      field('average').replaceChildren(star, element('span', value));
    }
    field('count').textContent = result.totalCount === 1 ? '1 published review' :
      hotelI18n.t('{count} published reviews', { count: hotelI18n.number(result.totalCount) });
    reviews.replaceChildren(...filters.map(item => reviewCard(item, zone)));
    message(filters.length ? '' : result.totalCount ? 'No reviews match the selected filter.' : 'No published reviews.');
  }

  async function loadReviews() {
    request?.abort();
    request = new AbortController();
    const signal = request.signal;
    const hotel = hotels.find(item => String(item.hotelId) === choose.value);
    if (!hotel) return;
    field('hotel-name').textContent = hotel.name;
    field('hotel-city').textContent = hotel.city || '';
    field('hotel-link').href = url('hotel.html', { hotelId: hotel.hotelId, from, to });
    field('hotel-link').hidden = false;
    summary.hidden = false;
    field('average').textContent = '—';
    field('count').textContent = '';
    result = undefined;
    reviews.replaceChildren();
    message('Loading reviews…');
    try {
      const response = await hotelAuth.request('/public/hotels/' + hotel.hotelId + '/reviews', { anonymous: true, signal });
      if (signal.aborted) return;
      result = response;
      render();
    } catch {
      if (!signal.aborted) message('Could not load hotel reviews.', retry(loadReviews), 'error');
    }
  }

  async function loadHotels() {
    try {
      hotels = await hotelAuth.request('/public/hotels', { anonymous: true });
      if (!hotels.length) {
        message('No hotels are listed yet.', link('Back to hotels', 'hotels.html', 'site-button secondary'));
        return;
      }
      choose.replaceChildren(...hotels.map(hotel => {
        const option = new Option(hotel.name, hotel.hotelId);
        option.translate = false;
        return option;
      }));
      alignWithUrl();
      loadReviews();
    } catch {
      message('Could not load hotels.', retry(loadHotels), 'error');
    }
  }

  choose.addEventListener('change', () => { reflectUrl(); loadReviews(); });
  for (const control of [rating, sort]) {
    control.addEventListener('change', () => { reflectUrl(); render(); });
  }
  window.addEventListener('popstate', () => {
    const selected = choose.value;
    alignWithUrl();
    if (selected !== choose.value) loadReviews();
    else render();
  });
  hotelAuth.request('/public/stay-settings', { anonymous: true }).then(settings => {
    zone = settings.zone;
    render();
  }).catch(() => { /* Reviews remain available while hotel settings are loading. */ });
  loadHotels();
})();
