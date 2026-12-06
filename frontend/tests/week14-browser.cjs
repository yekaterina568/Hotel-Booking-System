const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const front = process.env.WEEK14_FRONTEND_URL || 'http://127.0.0.1:3000';
const api = process.env.WEEK14_API_URL || 'http://localhost:8080/api';
const evidence = process.env.WEEK14_EVIDENCE_DIR || path.resolve(__dirname, '../../docs/week14/evidence');
const staff = [process.env.HOTEL_RECEPTIONIST_USERNAME, process.env.HOTEL_RECEPTIONIST_PASSWORD];
const admin = [process.env.HOTEL_AUTH_USERNAME, process.env.HOTEL_AUTH_PASSWORD];
const guest = [process.env.HOTEL_GUEST_USERNAME, process.env.HOTEL_GUEST_PASSWORD];
const desktop = { viewport: { width: 1440, height: 1000 }, locale: 'en-GB', timezoneId: 'Europe/London' };
const authorization = ([username, password]) => 'Basic ' + Buffer.from(username + ':' + password).toString('base64');
const dayAfter = (day, offset) => new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);

async function newContext(browser, options) {
  const context = await browser.newContext(options);
  await context.addInitScript(url => { window.HOTEL_API_BASE_URL = url; }, api);
  return context;
}

async function waitText(locator, text) {
  await locator.filter({ hasText: text }).waitFor();
}

async function signIn(page, credentials) {
  const form = page.locator('#reception-login, #signInForm');
  await form.getByLabel('Username', { exact: true }).fill(credentials[0]);
  await form.getByLabel('Password', { exact: true }).fill(credentials[1]);
  await form.getByRole('button', { name: 'Sign in', exact: true }).click();
}

function nav(page, label) {
  return page.getByRole('navigation', { name: 'Receptionist navigation' }).getByRole('link', { name: label, exact: true });
}

function screenshot(page, filename) {
  return page.screenshot({ path: path.join(evidence, filename), animations: 'disabled' });
}

async function calendarFilter(page, values) {
  const filters = page.locator('.reception-filters');
  for (const [label, value] of Object.entries(values)) {
    const field = filters.getByLabel(label, { exact: true });
    if (await field.evaluate(node => node.tagName === 'SELECT')) await field.selectOption(value);
    else await field.fill(value);
  }
  const expected = page.waitForResponse(response => response.url().includes('/api/reception/calendar?') && response.ok());
  await filters.getByRole('button', { name: 'Apply filters' }).click();
  await expected;
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
}

async function main() {
  assert.ok([staff, admin, guest].flat().every(Boolean), 'Set all three account pairs for the dedicated Week 14 demo.');
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch(process.env.WEEK14_CHROME_CHANNEL
    ? { channel: process.env.WEEK14_CHROME_CHANNEL } : {});
  console.log('Chromium ' + browser.version());
  const errors = [];
  const track = page => {
    page.on('pageerror', error => errors.push(error.message));
    return page;
  };

  try {
    const context = await newContext(browser, desktop);
    const page = track(await context.newPage());
    const metadata = await (await page.request.get(api + '/reception/metadata', {
      headers: { Authorization: authorization(staff) }
    })).json();
    const { today } = metadata;
    const tomorrow = dayAfter(today, 1);
    const riverside = metadata.hotels.find(hotel => hotel.name === 'Riverside Hotel (Week 14 Demo)');
    assert.ok(riverside, 'Load docs/week14/demo-data.sql into the fresh Week 14 demo database.');

    await page.goto(front + '/sign-in.html?mode=staff');
    await page.locator('#loginUsername').fill(staff[0]);
    await page.locator('#loginPassword').fill('invalid-demo-password');
    await page.locator('#operatorLoginForm button[type="submit"]').click();
    await waitText(page.locator('#authMsg'), 'incorrect');
    await page.locator('#loginUsername').fill(staff[0]);
    await page.locator('#loginPassword').fill(staff[1]);
    await page.locator('#operatorLoginForm button[type="submit"]').click();
    await page.waitForURL('**/reception.html');
    await page.getByRole('region', { name: 'Room reservation timeline' }).waitFor();
    assert.equal(await page.locator('#reception-admin-link').isVisible(), false);
    assert.equal(await page.locator('.calendar-day[aria-current="date"]').count(), 1);
    assert.equal(await page.locator('.calendar-day').count(), 7);
    assert.equal(await page.locator('.calendar-bar[data-state="CANCELLED"],.calendar-bar[data-state="ARCHIVED"]').count(), 0);
    await screenshot(page, 'calendar-desktop.png');
    console.log('PASS The staff sign-in screen directs Receptionist to a PostgreSQL-backed calendar week.');

    const dateFields = page.locator('.reception-filters');
    await page.route('**/api/reception/calendar?*', route => route.abort(), { times: 1 });
    await page.getByRole('button', { name: 'Next period' }).click();
    assert.equal(await dateFields.getByLabel('From', { exact: true }).inputValue(), dayAfter(today, 7));
    await waitText(page.locator('#reception-view [role="status"]'), 'Failed to fetch');
    await page.getByRole('button', { name: 'Retry', exact: true }).click();
    await page.getByText('No reservations match this period and status.').waitFor();
    await page.getByRole('button', { name: 'Previous period' }).click();
    assert.equal(await dateFields.getByLabel('From', { exact: true }).inputValue(), today);
    await page.getByRole('button', { name: 'Two weeks', exact: true }).click();
    await page.locator('.calendar-day').nth(13).waitFor();
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await page.locator('.calendar-day').nth(27).waitFor();
    const scrolling = page.locator('.calendar-scroll');
    assert.equal(await scrolling.evaluate(node => node.scrollWidth > node.clientWidth), true);
    const before = await page.locator('.calendar-header .calendar-room-label').boundingBox();
    await scrolling.evaluate(node => { node.scrollLeft = 400; });
    assert.equal((await page.locator('.calendar-header .calendar-room-label').boundingBox()).x, before.x);
    await page.getByRole('button', { name: 'Today', exact: true }).click();
    await page.locator('.calendar-day[aria-current="date"]').waitFor();
    await calendarFilter(page, { From: today, Through: dayAfter(today, 10), Hotel: String(riverside.hotelId),
      'Room type': 'SUITE', 'Room number': '304', 'Booking status': 'CANCELLED' });
    assert.equal(await page.locator('.calendar-row').count(), 1);
    assert.equal(await page.locator('.calendar-bar').count(), 1);
    await page.getByRole('button', { name: /Harper Blake.*Cancelled/ }).waitFor();
    await calendarFilter(page, { 'Room type': 'DOUBLE', 'Room number': '305', 'Booking status': 'ARCHIVED' });
    await page.getByRole('button', { name: /Avery Reed.*Archived/ }).waitFor();
    await calendarFilter(page, { Hotel: '', 'Room type': '', 'Room number': '', 'Booking status': '',
      From: today, Through: dayAfter(today, 6) });
    await page.getByRole('button', { name: /Alex Morgan.*Checked in/ }).click();
    const detail = page.locator('#reservation-detail');
    await detail.getByText('Alex Morgan', { exact: true }).waitFor();
    await detail.getByText('Agreed booking total', { exact: true }).waitFor();
    assert.equal(await detail.getByRole('button', { name: 'Check in', exact: true }).count(), 0);
    await screenshot(page, 'reservation-details.png');
    await detail.getByRole('button', { name: 'Close reservation details' }).click();
    console.log('PASS Calendar periods, sticky room labels, combined filters, empty periods, network retry, and booking details.');

    await page.evaluate(() => { window.week14CalendarSession = true; });
    const initialRoom = page.locator('.calendar-row').filter({ hasText: 'Room 303' });
    await initialRoom.getByRole('button', { name: /^Book.*room 303,/ }).first().focus();
    await page.keyboard.press('Enter');
    const create = page.locator('#create-reservation');
    await create.getByRole('option', { name: /303/ }).waitFor({ state: 'attached' });
    assert.equal(await create.getByLabel('Arrival', { exact: true }).inputValue(), today);
    assert.equal(await create.getByLabel('Departure', { exact: true }).inputValue(), tomorrow);
    assert.match(await create.getByLabel('Available room').locator('option:checked').innerText(), /303/);

    await create.getByRole('button', { name: 'Register a guest' }).click();
    const registration = page.locator('#register-guest');
    await registration.getByLabel('First name').fill('Taylor');
    await registration.getByLabel('Last name').fill('Example');
    await registration.getByLabel('Passport number').fill('W14' + Date.now().toString(36).toUpperCase());
    await registration.getByLabel('Phone number').fill('7000000090');
    await registration.getByRole('button', { name: 'Register guest', exact: true }).click();
    await waitText(page.locator('#create-reservation-message'), 'Guest registered and selected');
    assert.match(await create.getByLabel('Select guest').locator('option:checked').innerText(), /Taylor Example/);

    await create.getByRole('button', { name: 'Create reservation' }).click();
    await waitText(page.locator('#reception-notice'), 'created.');
    const createdBar = page.getByRole('button', { name: /Taylor Example.*Confirmed/ });
    await createdBar.waitFor();
    const id = await createdBar.getAttribute('data-booking-id');
    const persisted = await (await page.request.get(api + '/reception/reservations/' + id, {
      headers: { Authorization: authorization(staff) }
    })).json();
    assert.equal(persisted.expectedArrival, today + 'T09:00:00Z');
    assert.equal(persisted.expectedDeparture, tomorrow + 'T07:00:00Z');
    assert.equal(await page.evaluate(() => window.week14CalendarSession), true);
    await createdBar.click();
    await detail.getByRole('button', { name: 'Extend stay', exact: true }).click();
    const extendedDate = dayAfter(today, 3);
    await detail.getByLabel('New departure date').fill(extendedDate);
    await detail.locator('#confirm-action').click();
    await waitText(page.locator('#reception-notice'), 'Stay extended.');
    await page.waitForFunction(bookingId => {
      const bar = document.querySelector('.calendar-bar[data-booking-id="' + bookingId + '"]');
      return bar?.style.gridColumnEnd === '5';
    }, id);
    console.log('PASS Keyboard booking, prefilled room and dates, guest registration, timezone-safe write, extension, and live refresh.');

    await page.locator('.calendar-row').filter({ hasText: 'Room 304' })
      .getByRole('button', { name: /^Book.*room 304,/ }).first().click();
    await create.getByRole('option', { name: /304/ }).waitFor({ state: 'attached' });
    const guestSearch = page.waitForResponse(response => {
      const url = new URL(response.url());
      return response.ok() && url.pathname === '/api/reception/guests' &&
        url.searchParams.get('search') === 'Avery Reed';
    });
    await create.getByLabel('Find guest').fill('Avery Reed');
    await guestSearch;
    await create.getByRole('option', { name: /Avery Reed/ }).waitFor({ state: 'attached' });
    await create.getByLabel('Select guest').selectOption({ label: await create.getByRole('option', { name: /Avery Reed/ }).innerText() });
    const roomId = Number(await create.getByLabel('Available room').inputValue());
    const guestId = Number(await create.getByLabel('Select guest').inputValue());
    const conflict = await page.request.post(api + '/bookings', { headers: { Authorization: authorization(staff) }, data: {
      room: { roomId }, guest: { guestId }, expectedArrival: today + 'T14:00:00+05:00',
      expectedDeparture: tomorrow + 'T12:00:00+05:00'
    } });
    assert.equal(conflict.status(), 201);
    const rejected = page.waitForResponse(response => response.url() === api + '/bookings' && response.status() === 409);
    await create.getByRole('button', { name: 'Create reservation' }).click();
    await rejected;
    await waitText(page.locator('#create-reservation-message'), /занят|already booked|unavailable|overlap/i);
    await create.getByRole('button', { name: 'Close', exact: true }).click();
    console.log('PASS A competing database-backed booking returned HTTP 409 in the calendar form.');

    await nav(page, 'Overview').click();
    await page.getByText('Checked-in guests', { exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Upcoming reservations' }).waitFor();
    await screenshot(page, 'overview.png');
    await nav(page, 'Arrivals').click();
    const arrival = page.getByRole('row').filter({ hasText: 'Taylor Example' });
    // The Week 14 fixture intentionally starts room 303 in CLEANING.
    // Clear it through the housekeeping API before trying the normal check-in flow.
    const roomForCleanup = await page.request.get(api + '/housekeeping/rooms?' +
      new URLSearchParams({ hotelId: String(riverside.hotelId), state: 'CLEANING' }), {
        headers: { Authorization: authorization(admin) }
      });
    assert.equal(roomForCleanup.status(), 200);
    const cleanup = (await roomForCleanup.json()).find(room => room.roomNumber === 303);
    assert.ok(cleanup);
    const cleaned = await page.request.patch(api + '/housekeeping/rooms/' + cleanup.roomId, {
      headers: { Authorization: authorization(admin) }, data: { cleaningState: 'CLEANED' }
    });
    assert.equal(cleaned.status(), 200);
    await page.reload();
    await arrival.getByRole('button', { name: 'Check in', exact: true }).click();
    await detail.locator('#confirm-action').click();
    await waitText(page.locator('#reception-notice'), 'Guest checked in.');
    await waitText(arrival, 'Checked in');

    await nav(page, 'Departures').click();
    await page.getByRole('row').filter({ hasText: 'Noah Diaz' }).getByText('Overdue', { exact: true }).waitFor();
    await page.locator('.reception-filters').getByLabel('Date', { exact: true }).fill(extendedDate);
    await page.getByRole('button', { name: 'Apply filters' }).click();
    const departure = page.getByRole('row').filter({ hasText: 'Taylor Example' });
    await departure.getByRole('button', { name: 'Check out', exact: true }).click();
    await detail.locator('#confirm-action').click();
    await waitText(page.locator('#reception-notice'), 'Guest checked out.');
    await waitText(departure, 'Checked out');
    await nav(page, 'Rooms').click();
    const room = page.getByRole('row').filter({ hasText: /303/ });
    await room.getByText('Dirty', { exact: true }).waitFor();
    await room.getByText('Available', { exact: true }).waitFor();
    await room.getByText('Vacant', { exact: true }).waitFor();

    await nav(page, 'Reservations').click();
    await page.getByLabel('Search', { exact: true }).fill('Taylor Example');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('row').filter({ hasText: 'Taylor Example' }).getByText('Checked out', { exact: true }).waitFor();
    await nav(page, 'Guests').click();
    await page.getByLabel('Search', { exact: true }).fill('Taylor Example');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('row').filter({ hasText: 'Taylor Example' }).waitFor();
    console.log('PASS Overview, arrivals, overdue departures, check-in, checkout, cleaning and availability, reservation and guest search.');

    for (const [method, route] of [
      ['GET', '/admin/dashboard'], ['GET', '/admin/reports?type=BOOKINGS'],
      ['DELETE', '/admin/hotels/1'], ['PUT', '/admin/rooms/1'], ['POST', '/admin/staff']
    ]) {
      const result = await page.request.fetch(api + route, { method, headers: { Authorization: authorization(staff) } });
      assert.equal(result.status(), 403, route);
    }
    assert.equal((await page.request.get(api + '/reception/metadata')).status(), 401);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('heading', { name: 'Receptionist sign-in' }).waitFor();
    await signIn(page, guest);
    await waitText(page.locator('#reception-login-message'), 'does not have access');
    assert.equal((await page.request.get(api + '/reception/overview', {
      headers: { Authorization: authorization(guest) }
    })).status(), 403);
    console.log('PASS Guest and anonymous staff API access denied; receptionist cannot access reports, hotel deletion, pricing, or staff administration.');

    await page.goto(front + '/admin.html');
    await signIn(page, admin);
    await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
    await page.locator('#overviewData').waitFor();
    await page.getByRole('link', { name: 'Reports', exact: true }).click();
    await page.getByRole('button', { name: 'Generate preview' }).click();
    await page.locator('#reportPreview').waitFor();
    await page.getByRole('link', { name: 'Receptionist Panel', exact: true }).click();
    await page.getByRole('region', { name: 'Room reservation timeline' }).waitFor();
    assert.equal(await page.locator('#reception-admin-link').isVisible(), true);
    console.log('PASS Administrator can open the calendar, and the existing Dashboard and Reports load.');

    const mobile = track(await (await newContext(browser, { ...desktop, viewport: { width: 390, height: 844 },
      isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage());
    await mobile.goto(front + '/reception.html');
    await signIn(mobile, staff);
    await mobile.getByRole('region', { name: 'Room reservation timeline' }).waitFor();
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    assert.equal(await mobile.locator('.calendar-scroll').evaluate(node => node.scrollWidth > node.clientWidth), true);
    assert.equal(await mobile.locator('.calendar-filters form').isVisible(), false);
    await screenshot(mobile, 'calendar-mobile.png');
    await mobile.getByText('Calendar filters', { exact: true }).click();
    await mobile.locator('.calendar-filters form').waitFor();
    await mobile.getByText('Calendar filters', { exact: true }).click();
    await mobile.getByRole('button', { name: '+ New reservation', exact: true }).click();
    await mobile.locator('#create-reservation').waitFor();
    assert.equal(await mobile.locator('#create-reservation').evaluate(node => node.getBoundingClientRect().width <= innerWidth), true);
    assert.deepEqual(errors, []);
    console.log('PASS Desktop and 390px mobile layouts, contained horizontal scroll, mobile form, and zero uncaught JavaScript errors.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/Authorization:[^\r\n]*/gi, 'Authorization: [redacted]'));
  process.exitCode = 1;
});
