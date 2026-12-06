const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const site = process.env.HOTEL_DEMO_FRONTEND || 'http://127.0.0.1:3000';
const api = process.env.HOTEL_DEMO_API || 'http://localhost:8080/api';
const evidence = process.env.HOTEL_DEMO_EVIDENCE_DIR || 'frontend/test-results/final';
const movie = process.env.HOTEL_DEMO_RECORD_DIR;
const staff = [process.env.HOTEL_RECEPTIONIST_USERNAME, process.env.HOTEL_RECEPTIONIST_PASSWORD];
const housekeeper = [process.env.HOTEL_HOUSEKEEPING_USERNAME, process.env.HOTEL_HOUSEKEEPING_PASSWORD];
const admin = [process.env.HOTEL_AUTH_USERNAME, process.env.HOTEL_AUTH_PASSWORD];
const linkedGuest = [process.env.HOTEL_DEMO_GUEST_USERNAME || 'bis-demo-guest', process.env.HOTEL_DEMO_GUEST_PASSWORD];
const testSuffix = randomUUID().slice(0, 8);
const testGuest = ['browser-guest-' + testSuffix, 'DemoBrowser1'];
const demoHotel = 'River Park Hotel (BIS Demo)';
const options = { viewport: { width: 1440, height: 960 }, locale: 'en-GB', timezoneId: 'Asia/Almaty' };
const dayAfter = (day, days) => new Date(Date.parse(day + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
const authorization = user => 'Basic ' + Buffer.from(user.join(':')).toString('base64');

async function signIn(page, user, landing) {
  await page.goto(site + '/index.html');
  await page.locator('#loginUsername').fill(user[0]);
  await page.locator('#loginPassword').fill(user[1]);
  await page.locator('#operatorLoginForm button[type="submit"]').click();
  await page.waitForURL('**/' + landing);
}

async function setLanguage(page, language) {
  await page.locator('[data-language="' + language + '"]').first().click();
  await page.waitForFunction(lang => document.documentElement.lang === lang, language);
}

async function text(locator, expected) {
  await locator.filter({ hasText: expected }).waitFor({ state: 'visible' });
}

async function shot(page, name) {
  await page.screenshot({ path: path.join(evidence, name + '.png'), animations: 'disabled' });
}

async function pauseForVideo(page, milliseconds) {
  if (movie) await page.waitForTimeout(milliseconds);
}

async function compact(page) {
  const widths = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  assert.ok(widths[0] <= widths[1], 'Viewport overflow on ' + page.url() + ': ' + widths.join(' > '));
}

async function newContext(browser, settings) {
  const context = await browser.newContext(settings);
  await context.addInitScript(url => { window.HOTEL_API_BASE_URL = url; }, api);
  return context;
}

async function completedFixture(page, hotelId, today) {
  const arrivalDate = dayAfter(today, 100 + (parseInt(testSuffix.slice(4), 16) % 200));
  const departureDate = dayAfter(arrivalDate, 1);
  const inventory = await page.request.get(api + '/housekeeping/rooms?hotelId=' + hotelId, {
    headers: { Authorization: authorization(housekeeper) }
  });
  assert.equal(inventory.status(), 200);
  const room = (await inventory.json()).find(item => item.roomNumber === 505);
  assert.ok(room);
  const booking = await page.request.post(api + '/me/bookings', {
    headers: { Authorization: authorization(linkedGuest) },
    data: { roomId: room.roomId, arrivalDate, departureDate }
  });
  assert.equal(booking.status(), 201);
  const { bookingId } = await booking.json();
  const clean = await page.request.patch(api + '/housekeeping/rooms/' + room.roomId, {
    headers: { Authorization: authorization(housekeeper) }, data: { cleaningState: 'CLEANED' }
  });
  assert.equal(clean.status(), 200);
  for (const action of ['check-in', 'check-out']) {
    const response = await page.request.post(api + '/bookings/' + bookingId + '/' + action, {
      headers: { Authorization: authorization(staff) }
    });
    assert.equal(response.status(), 200);
  }
  return bookingId;
}

async function main() {
  assert.equal(process.env.POSTGRES_DB, 'hotel_final_demo', 'Use the isolated final demo stack');
  assert.ok([staff, admin, linkedGuest, housekeeper].flat().every(Boolean), 'Provide disposable credentials for all roles');
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(site).hostname), 'Use the local static frontend');
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch();
  const errors = [];
  const context = await newContext(browser, {
    ...options, ...(movie ? { recordVideo: { dir: movie, size: { width: 1280, height: 854 } } } : {})
  });
  const page = await context.newPage();
  const capture = (tab) => tab.on('pageerror', error => errors.push(tab.url() + ': ' + error.message));
  capture(page);
  try {
    console.log('Chromium ' + browser.version());
    const propsResponse = await page.request.get(api + '/reception/metadata', {
      headers: { Authorization: authorization(staff) }
    });
    assert.equal(propsResponse.status(), 200);
    const { today, hotels } = await propsResponse.json();
    const hotel = hotels.find(item => item.name === demoHotel);
    assert.ok(hotel, 'Run docs/final/seed-demo.py first');

    await page.goto(site + '/index.html');
    await page.locator('#guestRegisterTab').click();
    const signup = page.locator('#guestAccountRegistration');
    const fill = (name, value) => signup.locator('input[name="' + name + '"]').fill(value);
    await fill('firstName', 'Casey');
    await fill('lastName', 'Browser');
    await fill('passportNum', 'BISUI' + testSuffix.toUpperCase());
    await fill('phoneNum', '123');
    await fill('username', testGuest[0]);
    await fill('password', testGuest[1]);
    await signup.locator('button[type="submit"]').click();
    await text(page.locator('#authMsg'), /phone|check the information|invalid/i);
    await setLanguage(page, 'ru');
    assert.equal(await signup.locator('[name=firstName]').inputValue(), 'Casey');
    await signup.locator('button[type="submit"]').click();
    await text(page.locator('#authMsg'), /[а-яё]/iu);
    await shot(page, 'signup-validation-ru');
    await pauseForVideo(page, 16_000);
    await fill('phoneNum', '7000000910');
    await setLanguage(page, 'en');
    await signup.locator('button[type="submit"]').click();
    await text(page.locator('#authMsg'), /ready|created|registered/i);
    await signIn(page, testGuest, 'guest.html');
    await text(page.locator('#guest-heading'), 'Your stays');
    console.log('PASS guest self-registration, EN/RU validation and form values preserved on language switch');

    const search = page.locator('#guest-search');
    await search.locator('[name=hotelId]').selectOption(String(hotel.hotelId));
    let arrival = dayAfter(today, 12 + (parseInt(testSuffix.slice(0, 4), 16) % 65));
    let departure = dayAfter(arrival, 3);
    await search.locator('[name=from]').fill(arrival);
    await search.locator('[name=to]').fill(departure);
    await setLanguage(page, 'ru');
    assert.equal(await search.locator('[name=from]').inputValue(), arrival);
    for (let attempt = 0; attempt < 5; attempt++) {
      const availabilityPromise = page.waitForResponse(response =>
        response.url().includes('/me/availability?'));
      await search.locator('button[type="submit"]').click();
      const availability = await availabilityPromise;
      assert.equal(availability.status(), 200);
      const { rooms } = await availability.json();
      if (rooms.some(room => room.roomNumber === 501)) break;
      arrival = dayAfter(arrival, 5);
      departure = dayAfter(arrival, 3);
      await search.locator('[name=from]').fill(arrival);
      await search.locator('[name=to]').fill(departure);
    }
    const available = page.locator('#guest-rooms article').filter({ hasText: /501/ });
    await available.waitFor();
    await shot(page, 'guest-availability-ru');
    await pauseForVideo(page, 19_000);
    page.once('dialog', confirmation => confirmation.accept());
    const createdPromise = page.waitForResponse(response => response.url().endsWith('/me/bookings') &&
      response.request().method() === 'POST');
    await available.getByRole('button').click();
    const created = await createdPromise;
    assert.equal(created.status(), 201);
    const { bookingId } = await created.json();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.lang === 'ru');
    const booking = page.locator('#guest-stay-list article').filter({ hasText: '#' + bookingId });
    await booking.getByRole('button').click();
    await text(page.locator('#guest-finance'), /300/);
    await text(page.locator('#guest-detail-heading'), /[а-яё]/iu);
    await shot(page, 'guest-booking-ru');
    await page.locator('#guest-detail [data-close]').click();
    await setLanguage(page, 'en');

    const profile = page.locator('#guest-profile-form');
    await profile.locator('[name=phoneNum]').fill('123');
    await profile.getByRole('button').click();
    await text(page.locator('#guest-profile-message'), /phone|check the information|invalid/i);
    await setLanguage(page, 'ru');
    await profile.getByRole('button').click();
    await text(page.locator('#guest-profile-message'), /[а-яё]/iu);
    await profile.locator('[name=phoneNum]').fill('7000000911');
    await profile.getByRole('button').click();
    await text(page.locator('#guest-profile-message'), /[а-яё]/iu);
    await setLanguage(page, 'en');
    const passForm = page.locator('#guest-password-form');
    await passForm.locator('[name=currentPassword]').fill(testGuest[1]);
    await passForm.locator('[name=newPassword]').fill('DemoBrowser2');
    await passForm.getByRole('button').click();
    await text(page.locator('#guest-password-message'), /changed/i);
    testGuest[1] = 'DemoBrowser2';
    await page.locator('#guest-logout').click();
    console.log('PASS room search and booking in RU, booking/financial persistence after reload, profile validation in EN/RU and password change');

    await signIn(page, staff, 'reception.html');
    await page.getByRole('region', { name: 'Room reservation timeline' }).waitFor();
    await shot(page, 'reception-calendar-en');
    await setLanguage(page, 'ru');
    assert.match(await page.locator('#reception-heading').innerText(), /[а-яё]/iu);
    await shot(page, 'reception-calendar-ru');
    await pauseForVideo(page, 13_000);
    await setLanguage(page, 'en');
    await page.goto(site + '/payments.html?bookingId=' + bookingId);
    const bookingLookup = page.locator('#payment-booking');
    await bookingLookup.locator('[name=bookingId]').fill(String(bookingId));
    await bookingLookup.getByRole('button').click();
    const payment = page.locator('#payment-create');
    await payment.locator('[name=amount]').fill('100');
    await payment.getByRole('button').click();
    const pending = page.locator('#payments-rows tr').filter({ hasText: '#' + bookingId });
    await pending.getByRole('button', { name: 'Complete', exact: true }).click();
    await text(page.locator('#payment-finance'), /200/);
    await page.reload();
    await text(page.locator('#payments-rows tr').filter({ hasText: '#' + bookingId }), 'Completed');
    await shot(page, 'payments-en');
    await setLanguage(page, 'ru');
    await text(page.locator('h1'), /[а-яё]/iu);
    await shot(page, 'payments-ru');
    await pauseForVideo(page, 16_000);
    await setLanguage(page, 'en');
    await page.locator('#payments-logout').click();
    console.log('PASS EN/RU receptionist calendar, payment recording, completion, persisted list and remaining balance');

    await signIn(page, housekeeper, 'housekeeping.html');
    const cleaning = page.locator('#housekeeping-filters');
    await cleaning.locator('[name=hotelId]').selectOption(String(hotel.hotelId));
    await cleaning.getByRole('button').click();
    const room = page.locator('#housekeeping-rooms article').filter({ hasText: /502/ });
    await room.waitFor();
    if (await room.locator('select').inputValue() === 'CLEANING') {
      await room.locator('select').selectOption('DIRTY');
      await room.getByRole('button').click();
      await text(page.locator('#housekeeping-message'), 'updated');
    }
    await room.locator('select').selectOption('CLEANING');
    await room.getByRole('button').click();
    await text(room.locator('p').last(), 'Cleaning');
    await setLanguage(page, 'ru');
    assert.match(await page.locator('h1').innerText(), /[а-яё]/iu);
    await room.locator('select').selectOption('CLEANED');
    await room.getByRole('button').click();
    await text(room.locator('p').last(), /[а-яё]/iu);
    await shot(page, 'housekeeping-ru');
    await pauseForVideo(page, 16_000);
    await setLanguage(page, 'en');
    await page.locator('#housekeeping-logout').click();
    console.log('PASS housekeeping role routing, filtered inventory, state transitions, RU switch');

    await signIn(page, testGuest, 'guest.html');
    await booking.getByRole('button').click();
    await text(page.locator('#guest-cancel-preview'), /100/);
    page.once('dialog', confirmation => confirmation.accept());
    await page.locator('#guest-cancel-form').getByRole('button').click();
    await text(page.locator('#guest-detail-message'), /cancelled.*100/i);
    await page.locator('#guest-detail [data-close]').click();
    await page.goto(site + '/admin.html');
    assert.equal(await page.locator('#adminNav').isVisible(), false);
    await page.evaluate(() => hotelAuth.clearCredentials());
    console.log('PASS guest sees the completed partial payment in cancellation preview and cannot open admin');

    const completedStay = await completedFixture(page, hotel.hotelId, today);
    await signIn(page, linkedGuest, 'guest.html');
    const past = page.locator('#guest-stay-list article').filter({ hasText: '#' + completedStay });
    await past.getByRole('button').click();
    const reviewForm = page.locator('#guest-review-form');
    await reviewForm.locator('[name=rating]').selectOption('5');
    const comment = 'Synthetic browser review ' + testSuffix + '. A calm <Lobby>.';
    await reviewForm.locator('[name=comment]').fill(comment);
    await reviewForm.getByRole('button').click();
    await text(page.locator('#guest-detail-message'), /moderation/i);
    await page.locator('#guest-detail [data-close]').click();
    await page.locator('#guest-logout').click();

    await signIn(page, admin, 'admin.html');
    const hotelsLink = page.locator('#adminNav a[href="#hotels"]');
    await hotelsLink.click();
    const name = 'BIS Browser Hotel ' + testSuffix;
    await page.getByRole('button', { name: 'Add hotel' }).click();
    let hotelDialog = page.getByRole('dialog');
    await hotelDialog.getByLabel('Name', { exact: true }).fill(name);
    await hotelDialog.getByLabel('City', { exact: true }).fill('Almaty');
    await setLanguage(page, 'ru');
    assert.equal(await hotelDialog.locator('input').first().inputValue(), name);
    await hotelDialog.locator('button[type="submit"]').click();
    const row = page.locator('#hotelRows tr').filter({ hasText: name });
    await row.waitFor();
    const hotelSearch = page.locator('#hotelSearch');
    await hotelSearch.fill(name);
    assert.equal(await page.locator('#hotelRows tr').filter({ hasText: name }).count(), 1);
    await hotelSearch.fill(testSuffix);
    await row.waitFor();
    await hotelSearch.fill('No matching hotel ' + testSuffix);
    await row.waitFor({ state: 'detached' });
    await hotelSearch.clear();
    await row.waitFor();
    await shot(page, 'admin-hotels-ru');
    await pauseForVideo(page, 16_000);
    await setLanguage(page, 'en');
    await row.getByRole('button', { name: 'Edit' }).click();
    hotelDialog = page.getByRole('dialog', { name: 'Edit hotel' });
    await hotelDialog.getByLabel('City', { exact: true }).fill('Astana');
    await hotelDialog.locator('button[type="submit"]').click();
    await text(row, 'Astana');
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await row.waitFor({ state: 'detached' });

    await page.locator('#adminNav a[href="#dashboard"]').click();
    await setLanguage(page, 'ru');
    await page.locator('#dashboardPeriod').selectOption('CUSTOM');
    await page.locator('#dashboardFrom').fill('2026-12-02');
    await page.locator('#dashboardTo').fill('2026-12-01');
    await page.locator('#overviewPanel button[type="submit"]').click();
    await text(page.locator('#overviewFeedback'), /[а-яё]/iu);
    await shot(page, 'admin-validation-ru');
    await setLanguage(page, 'en');

    await page.locator('a[href="#reviews"]').first().click();
    const reviewRow = page.locator('#reviewRows tr').filter({ hasText: comment });
    await reviewRow.waitFor();
    assert.equal(await reviewRow.locator('select').inputValue(), 'PENDING');
    await reviewRow.locator('select').selectOption('PUBLISHED');
    await text(page.locator('#dashboardFeedback'), /published/i);
    const otherContext = await newContext(browser, options);
    try {
      const publicPage = await otherContext.newPage();
      capture(publicPage);
      await publicPage.goto(site + '/reviews.html');
      await publicPage.locator('[data-review-hotel]').selectOption(String(hotel.hotelId));
      await publicPage.getByText(comment, { exact: true }).waitFor();
      assert.equal(await publicPage.locator('[data-review-list] lobby').count(), 0);
      await publicPage.reload();
      await publicPage.locator('[data-review-hotel]').selectOption(String(hotel.hotelId));
      await publicPage.getByText(comment, { exact: true }).waitFor();
      await shot(publicPage, 'public-review-en');
      await page.goto(site + '/reviews.html');
      await page.locator('[data-review-hotel]').selectOption(String(hotel.hotelId));
      await page.getByText(comment, { exact: true }).waitFor();
      await pauseForVideo(page, 16_000);
      await page.goto(site + '/admin.html#reviews');
      await reviewRow.locator('select').selectOption('HIDDEN');
      await text(page.locator('#dashboardFeedback'), /hidden/i);
      await publicPage.reload();
      await publicPage.locator('[data-review-hotel]').selectOption(String(hotel.hotelId));
      await publicPage.locator('[data-review-list] article').first().waitFor();
      assert.equal(await publicPage.getByText(comment, { exact: true }).count(), 0);
    } finally {
      await otherContext.close();
    }
    console.log('PASS hotel CRUD, review PENDING → PUBLISHED → HIDDEN, safe text, separate public session and reload');

    if (!movie) {
      const mobile = await newContext(browser, {
        viewport: { width: 390, height: 844 }, locale: 'ru-RU', timezoneId: 'Asia/Almaty',
        isMobile: true, hasTouch: true, deviceScaleFactor: 1
      });
      try {
        const narrow = await mobile.newPage();
        capture(narrow);
        await narrow.goto(site + '/index.html');
        await setLanguage(narrow, 'ru');
        await compact(narrow);
        await signIn(narrow, testGuest, 'guest.html');
        await narrow.locator('#guest-app').waitFor();
        await compact(narrow);
        await shot(narrow, 'guest-mobile-ru');
        await narrow.locator('#guest-logout').click();
        await signIn(narrow, housekeeper, 'housekeeping.html');
        await narrow.locator('#housekeeping-app').waitFor();
        await compact(narrow);
        await shot(narrow, 'housekeeping-mobile-ru');
      } finally {
        await mobile.close();
      }
    }

    assert.deepEqual(errors, []);
    console.log('PASS zero uncaught JavaScript errors');
  } finally {
    await context.close();
    if (movie) console.log('Recorded ' + await page.video().path());
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
