const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const version = process.env.HOTEL_COMPARISON_VERSION || 'v2';
assert.ok(['v1', 'v2'].includes(version));
const v1 = version === 'v1';
const site = process.env.HOTEL_COMPARISON_FRONTEND || `http://127.0.0.1:${v1 ? 3000 : 3001}`;
const api = process.env.HOTEL_COMPARISON_API || `http://127.0.0.1:${v1 ? 8082 : 8081}/api`;
const evidence = path.resolve(process.env.HOTEL_COMPARISON_EVIDENCE || 'docs/frontend-v2/evidence', version);
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const guest = [process.env.HOTEL_DEMO_GUEST_USERNAME, process.env.HOTEL_DEMO_GUEST_PASSWORD];
const admin = [process.env.HOTEL_AUTH_USERNAME, process.env.HOTEL_AUTH_PASSWORD];
const staff = [process.env.HOTEL_RECEPTIONIST_USERNAME, process.env.HOTEL_RECEPTIONIST_PASSWORD];
const housekeeping = [process.env.HOTEL_HOUSEKEEPING_USERNAME, process.env.HOTEL_HOUSEKEEPING_PASSWORD];
const nextDate = (day, offset) => new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);
const query = fields => new URLSearchParams(fields).toString();

function headers(user) {
  return { Authorization: 'Basic ' + Buffer.from(user.join(':')).toString('base64') };
}

async function capture(page, name) {
  await page.evaluate(() => document.fonts.ready);
  const size = page.viewportSize();
  const actual = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(actual <= size.width, `${page.url()} overflowed ${size.width}px (actual width ${actual})`);
  await page.screenshot({ path: path.join(evidence, name + '.png'), animations: 'disabled', type: 'png' });
  console.log(`PASS ${version} ${name} at ${size.width}×${size.height}`);
}

async function signin(page, user, landing) {
  const staffLogin = landing !== 'guest.html';
  const login = v1 ? '/index.html' : '/sign-in.html' + (staffLogin ? '?mode=staff' : '');
  await page.goto(site + login);
  const form = page.locator('#operatorLoginForm, #signInForm, form[data-testid="sign-in-form"]').first();
  await form.locator('[name=username]').fill(user[0]);
  await form.locator('[name=password]').fill(user[1]);
  await form.locator('button[type=submit]').click();
  await page.waitForURL(url => url.pathname.endsWith('/' + landing));
}

async function context(browser, viewport, errors) {
  const result = await browser.newContext({
    viewport, locale: 'en-GB', timezoneId: 'Asia/Almaty',
    ...(viewport.width === 390 ? { isMobile: true, hasTouch: true } : {})
  });
  await result.addInitScript(url => { window.HOTEL_API_BASE_URL = url; }, api);
  const page = await result.newPage();
  page.on('pageerror', error => errors.push(page.url() + ' ' + error.message));
  return { result, page };
}

async function main() {
  assert.ok([guest, admin, staff, housekeeping].flat().every(Boolean), 'Load the synthetic comparison credentials.');
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  try {
    const { result, page } = await context(browser, desktop, errors);
    const propsResponse = await page.request.get(api + '/reception/metadata', { headers: headers(staff) });
    assert.equal(propsResponse.status(), 200);
    const { today, hotels } = await propsResponse.json();
    const hotel = hotels.find(x => x.name === 'River Park Hotel (BIS Demo)');
    assert.ok(hotel);
    const hotelId = String(hotel.hotelId);
    const from = nextDate(today, 20);
    const to = nextDate(today, 23);
    const account = await page.request.get(api + '/me/bookings', { headers: headers(guest) });
    assert.equal(account.status(), 200);
    const bookings = await account.json();
    const confirmed = bookings.find(booking => booking.state === 'CONFIRMED');
    assert.ok(confirmed);
    const bookingId = confirmed.bookingId;

    await page.goto(site + '/');
    await page.locator(v1 ? '#operatorLoginForm' : '[data-testid="home-search"]').waitFor();
    await capture(page, 'landing');

    if (v1) {
      await page.goto(site + '/reviews.html');
      const filter = page.locator('[data-review-hotel]');
      await filter.selectOption(hotelId);
      await page.getByText('A quiet room near the park.', { exact: true }).waitFor();
      await capture(page, 'hotel-reviews');
    } else {
      await page.goto(site + '/hotels.html?' + query({ from, to }));
      await page.getByText(hotel.name, { exact: true }).first().waitFor();
      await capture(page, 'catalog');
      await page.goto(site + '/hotel.html?' + query({ hotelId, from, to }));
      await page.getByText('A quiet room near the park.', { exact: true }).waitFor();
      await capture(page, 'hotel-reviews');
      await page.locator('[data-testid="room-card"]').filter({ hasText: '501' }).first().getByRole('link').last().click();
      await page.locator('[data-checkout-summary]').waitFor();
      await capture(page, 'checkout');
    }

    await signin(page, guest, 'guest.html');
    await page.locator('#guest-app').waitFor();
    if (v1) {
      const search = page.locator('#guest-search');
      await search.locator('[name=hotelId]').selectOption(hotelId);
      await search.locator('[name=from]').fill(from);
      await search.locator('[name=to]').fill(to);
      await search.locator('button[type=submit]').click();
      const options = page.locator('#guest-rooms article');
      await options.first().waitFor();
      await capture(page, 'catalog');
      await page.reload();
    }
    await page.locator('#guest-app').waitFor();
    await page.locator(v1 ? '#guest-stay-list article' : '#guest-next-stay a').first().waitFor();
    await capture(page, 'account');
    if (v1) {
      const stay = page.locator('#guest-stay-list article').filter({ hasText: '#' + bookingId });
      await stay.getByRole('button').click();
    } else {
      await page.goto(site + '/guest.html?' + query({ section: 'booking', bookingId }));
      await page.locator('#guest-finance-section summary').click();
    }
    await page.locator('#guest-finance').getByText('Agreed booking total').waitFor();
    await capture(page, 'booking');
    await page.evaluate(() => hotelAuth.clearCredentials());

    await signin(page, staff, 'reception.html');
    await page.getByRole('region', { name: 'Room reservation timeline' }).waitFor();
    await capture(page, 'reception');
    await page.goto(site + '/payments.html?' + query({ bookingId }));
    await page.locator(v1 ? '#payment-finance' : '[data-testid=staff-payment-summary]').getByText('Agreed booking total').waitFor();
    await capture(page, 'payments');
    await page.evaluate(() => hotelAuth.clearCredentials());

    await signin(page, admin, 'admin.html');
    await page.locator('#dashboardCharts canvas').first().waitFor();
    await capture(page, 'admin');
    await page.evaluate(() => hotelAuth.clearCredentials());

    await signin(page, housekeeping, 'housekeeping.html');
    await page.locator('#housekeeping-rooms article').filter({ hasText: '502' }).waitFor();
    await capture(page, 'housekeeping');
    await result.close();

    const narrow = await context(browser, mobile, errors);
    await narrow.page.goto(site + '/');
    await narrow.page.locator(v1 ? '#operatorLoginForm' : '[data-testid="home-search"]').waitFor();
    await capture(narrow.page, 'landing-mobile');
    await signin(narrow.page, guest, 'guest.html');
    await narrow.page.locator('#guest-app').waitFor();
    await narrow.page.locator(v1 ? '#guest-stay-list article' : '#guest-next-stay a').first().waitFor();
    await capture(narrow.page, 'account-mobile');
    await narrow.result.close();

    if (!v1) {
      const short = await context(browser, { width: 1280, height: 720 }, errors);
      const shortPage = short.page;
      await signin(shortPage, admin, 'admin.html');
      await shortPage.locator('#dashboardCharts canvas').first().waitFor();
      await capture(shortPage, 'admin-short');
      await shortPage.getByRole('link', { name: '← Front desk', exact: true }).click();
      await shortPage.locator('#appLayout').waitFor();
      await shortPage.locator('#appLayout a[href="admin.html"]').click();
      await shortPage.locator('#adminNav').waitFor();
      await shortPage.locator('#signOut').click();
      await shortPage.locator('#signInForm').waitFor();
      await short.result.close();
      console.log('PASS short desktop Front Desk navigation and administrator sign-out');
    }

    assert.deepEqual(errors, []);
    console.log('PASS no uncaught JavaScript errors during comparison');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/Authorization:[^\r\n]*/gi, 'Authorization: [redacted]'));
  process.exitCode = 1;
});
