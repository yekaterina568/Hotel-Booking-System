(() => {
  const panel = document.querySelector('[data-public-reviews]');
  if (!panel) return;

  panel.innerHTML = `
    <div class="gis-header-card">
      <div class="gis-hotel-meta">
        <h2 class="gis-hotel-title" data-review-hotel-name></h2>
        <p class="gis-hotel-sub" data-review-hotel-city></p>
      </div>
      <div class="gis-big-rating">
        <div class="gis-score-num" data-review-average>—</div>
        <div class="gis-count-label">Published reviews <strong data-review-count>0</strong></div>
      </div>
    </div>
    <div class="filter-toolbar">
      <label>Choose a hotel <select data-review-hotel></select></label>
      <label>Rating <select data-review-rating>
        <option value="">All ratings</option>
        <option value="5">5 ★</option><option value="4">4 ★</option><option value="3">3 ★</option>
        <option value="2">2 ★</option><option value="1">1 ★</option>
      </select></label>
      <label>Sort by <select data-review-sort>
        <option value="newest">Most recent</option>
        <option value="highest">Highest rating</option>
        <option value="lowest">Lowest rating</option>
      </select></label>
    </div>
    <p role="status" class="panel-body" data-review-message></p>
    <div class="reviews-list" data-review-list></div>`;

  const field = name => panel.querySelector(`[data-review-${name}]`);
  const select = field('hotel');
  select.translate = false;
  field('hotel-name').translate = false;
  field('hotel-city').translate = false;
  let hotels = null;
  let published = null;
  let latest = 0;
  let message = '';

  function node(tag, className, value) {
    const element = document.createElement(tag);
    element.className = className;
    element.textContent = value;
    return element;
  }

  function render() {
    const i18n = hotelI18n;
    const selected = hotels?.find(hotel => String(hotel.hotelId) === select.value);
    field('hotel-name').textContent = selected?.name || '';
    field('hotel-city').textContent = selected?.city || '';
    field('average').textContent = published?.averageRating == null ? '—' :
      i18n.number(published.averageRating, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    field('count').textContent = i18n.number(published?.totalCount || 0);

    const rating = Number(field('rating').value);
    const sort = field('sort').value;
    const rows = published?.reviews.filter(review => !rating || review.rating === rating) || [];
    if (sort === 'highest') rows.sort((a, b) => b.rating - a.rating);
    if (sort === 'lowest') rows.sort((a, b) => a.rating - b.rating);

    field('message').textContent = i18n.t(message ||
      (rows.length ? '' : published?.totalCount ? 'No reviews match the selected filter.' : 'No published reviews.'));
    field('list').replaceChildren(...rows.map(review => {
      const reviewItem = document.createElement('article');
      reviewItem.className = 'review-item';
      const head = document.createElement('div');
      head.className = 'review-top';
      const author = node('strong', 'review-name', review.author);
      author.translate = false;
      const comment = node('p', 'review-text', review.comment);
      comment.translate = false;
      const ratingLabel = `${'★'.repeat(review.rating)}${'☆'.repeat(5 - review.rating)} ${i18n.number(review.rating)}/5`;
      head.append(author, node('span', 'review-stars', ratingLabel));
      reviewItem.append(head,
        node('time', 'review-date', i18n.date(review.createdAt, { dateStyle: 'medium' })), comment);
      return reviewItem;
    }));
  }

  async function load() {
    const request = ++latest;
    published = null;
    message = 'Loading reviews…';
    render();
    try {
      if (!hotels) {
        const response = await hotelAuth.request('/public/hotels', { anonymous: true });
        if (request !== latest) return;
        hotels = response;
        select.replaceChildren(...hotels.map(hotel => new Option(hotel.name, hotel.hotelId)));
        const first = hotels.find(hotel => hotel.defaultHotel);
        if (first) select.value = first.hotelId;
      }
      const response = select.value ?
        await hotelAuth.request(`/public/hotels/${select.value}/reviews`, { anonymous: true }) : null;
      if (request !== latest) return;
      published = response;
      message = '';
    } catch {
      if (request !== latest) return;
      message = 'Could not load hotel reviews.';
    }
    render();
  }

  select.addEventListener('change', load);
  field('rating').addEventListener('change', render);
  field('sort').addEventListener('change', render);
  window.addEventListener('hotel-reviews-open', load);
  window.addEventListener('hotel-language-change', render);
  if (panel.hasAttribute('data-auto-load')) load();
})();
