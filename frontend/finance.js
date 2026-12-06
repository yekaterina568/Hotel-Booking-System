(() => {
  const views = new WeakMap();

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = value;
    return node;
  }

  function history(title, records, reference) {
    if (!records.length) return null;
    const section = element('section');
    const list = element('ul');
    for (const record of records) {
      const date = record.processedAt || record.createdAt;
      const fields = [
        `#${record[reference]}`,
        hotelI18n.money(record.amount),
        hotelI18n.status(record.state)
      ];
      if (record.method) fields.push(hotelI18n.status(record.method));
      if (date) fields.push(hotelI18n.date(date, { dateStyle: 'medium', timeStyle: 'short' }));
      list.append(element('li', fields.join(' · ')));
    }
    section.append(element('h4', hotelI18n.t(title)), list);
    return section;
  }

  function render(container, finance) {
    const format = value => value == null ? '—' : hotelI18n.money(value);
    const metrics = element('dl', null, 'reception-details');
    const rows = [
      ['Agreed nightly rate', finance.agreedNightlyRate],
      ['Agreed booking total', finance.bookingTotal],
      ['Completed payments', finance.completedPayments],
      ['Pending payments', finance.pendingPayments],
      ['Completed refunds', finance.completedRefunds],
      ['Pending refunds', finance.pendingRefunds],
      ['Balance due', finance.balanceDue]
    ];
    for (const [label, value] of rows) {
      metrics.append(element('dt', hotelI18n.t(label)), element('dd', format(value)));
    }
    const heading = element('h3', hotelI18n.t('Booking finances'));
    container.replaceChildren(heading, metrics);
    if (finance.priceStatus === 'LEGACY_UNKNOWN') {
      container.append(element('p', hotelI18n.t('The original rate of this older booking is unknown. Ask an administrator to confirm it from the booking record.'), 'reception-muted'));
    }
    if (finance.legacyRefundHistory) {
      container.append(element('p', hotelI18n.t('This booking has historical refunds without matching payment records.'), 'reception-muted'));
    }
    for (const section of [
      history('Payment history', finance.payments, 'paymentId'),
      history('Refund history', finance.refunds, 'refundId')
    ]) {
      if (section) container.append(section);
    }
  }

  async function load(path, container) {
    const view = {};
    views.set(container, view);
    container.dataset.financeView = '';
    container.textContent = hotelI18n.t('Loading booking finances…');
    try {
      const finance = await hotelAuth.request(path);
      if (views.get(container) !== view) return;
      view.finance = finance;
      render(container, finance);
      return finance;
    } catch (error) {
      if (views.get(container) === view) {
        container.textContent = error.message || hotelI18n.t('Could not load booking finances.');
      }
    }
  }

  window.addEventListener('hotel-language-change', () => {
    document.querySelectorAll('[data-finance-view]').forEach(container => {
      const finance = views.get(container)?.finance;
      if (finance) render(container, finance);
    });
  });

  window.hotelFinance = { load, render };
})();
