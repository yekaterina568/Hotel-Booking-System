const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const api = process.env.HOTEL_DEMO_API || 'http://localhost:8080/api';
const admin = [process.env.HOTEL_AUTH_USERNAME, process.env.HOTEL_AUTH_PASSWORD];
const reception = [process.env.HOTEL_RECEPTIONIST_USERNAME, process.env.HOTEL_RECEPTIONIST_PASSWORD];
const housekeeping = [process.env.HOTEL_HOUSEKEEPING_USERNAME, process.env.HOTEL_HOUSEKEEPING_PASSWORD];
const suffix = randomUUID().slice(0, 8);
const password = 'TestGuest1-LocalOnly';
const guestA = ['bis-a-' + suffix, password];
const guestB = ['bis-b-' + suffix, password];
const changedPassword = 'TestGuest2-LocalOnly';
const dayAfter = (day, days) => new Date(Date.parse(day + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);

async function request(method, path, user, body) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (user) headers.Authorization = 'Basic ' + Buffer.from(user.join(':')).toString('base64');
  const response = await fetch(api + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
  const raw = await response.text();
  return { status: response.status, data: raw && response.headers.get('content-type')?.includes('json')
    ? JSON.parse(raw) : raw };
}

async function expect(method, path, user, expected, body) {
  const result = await request(method, path, user, body);
  assert.equal(result.status, expected, method + ' ' + path + ': ' + JSON.stringify(result.data));
  return result.data;
}

const get = (path, user) => expect('GET', path, user, 200);
const post = (path, user, body) => expect('POST', path, user, 201, body);
const roomDetails = (hotelId, roomNumber, pricePerNight = 100) => ({
  hotelId, roomNumber, roomType: 'DOUBLE', cleaningState: 'CLEANED', pricePerNight
});
const createStay = (guest, roomId, arrivalDate, departureDate) =>
  post('/me/bookings', guest, { roomId, arrivalDate, departureDate });
const createPayment = (bookingId, amount, idempotencyKey = randomUUID()) =>
  post('/payments', reception, { bookingId, amount, method: 'CASH', idempotencyKey });
const completePayment = id => expect('PATCH', '/payments/' + id + '/status', reception, 200, { state: 'COMPLETED' });
const finance = id => get('/bookings/' + id + '/finance', reception);

async function main() {
  assert.equal(process.env.POSTGRES_DB, 'hotel_final_demo', 'Use the isolated final demo stack');
  assert.ok([admin, reception, housekeeping].flat().every(Boolean), 'Set the three staff credential pairs');
  assert.ok(['127.0.0.1', 'localhost'].includes(new URL(api).hostname), 'Use a local API');
  for (const [role, user] of [['ADMIN', admin], ['RECEPTIONIST', reception], ['HOUSEKEEPING', housekeeping]]) {
    assert.deepEqual((await get('/auth/me', user)).roles, [role]);
  }
  const { today } = await get('/reception/metadata', reception);
  const fixture = (user, passportNum, firstName) => ({
    username: user[0], password: user[1], firstName, lastName: 'Synthetic',
    passportNum, phoneNum: '7000000901'
  });
  const a = fixture(guestA, 'BISA' + suffix.toUpperCase(), 'Casey');
  const b = fixture(guestB, 'BISB' + suffix.toUpperCase(), 'Riley');
  await expect('POST', '/account/register', null, 400, { ...a, phoneNum: '123' });
  const aProfile = await post('/account/register', null, { ...a, role: 'ADMIN' });
  await post('/guests', reception, b);
  await expect('POST', '/account/register', null, 409, b);
  await post('/guest-accounts', reception, b);
  assert.deepEqual((await get('/auth/me', guestA)).roles, ['GUEST']);
  assert.deepEqual((await get('/auth/me', guestB)).roles, ['GUEST']);
  console.log('PASS self-registration and validation, existing profile protection, and staff-created guest login');

  const scratch = { name: 'BIS CRUD ' + suffix, city: 'Almaty' };
  const { hotelId: scratchId } = await post('/admin/hotels', admin, scratch);
  assert.ok((await get('/admin/hotels', admin)).some(hotel => hotel.hotelId === scratchId));
  assert.equal((await expect('PUT', '/admin/hotels/' + scratchId, admin, 200, {
    ...scratch, city: 'Astana'
  })).city, 'Astana');
  await expect('DELETE', '/admin/hotels/' + scratchId, admin, 204);
  assert.ok(!(await get('/admin/hotels', admin)).some(hotel => hotel.hotelId === scratchId));
  const { hotelId } = await post('/admin/hotels', admin, { name: 'BIS Verification ' + suffix, city: 'Almaty' });
  const room = await post('/admin/rooms', admin, roomDetails(hotelId, 901));
  const secondRoom = await post('/admin/rooms', admin, roomDetails(hotelId, 902));
  await expect('DELETE', '/admin/hotels/' + hotelId, admin, 409);
  console.log('PASS full CRUD on a dependency-free hotel and dependency protection');

  const from = dayAfter(today, 10);
  const to = dayAfter(from, 3);
  assert.ok((await get('/me/hotels', guestA)).some(hotel => hotel.hotelId === hotelId));
  const options = await get('/me/availability?' + new URLSearchParams({ hotelId, from, to, roomType: 'DOUBLE' }), guestA);
  assert.equal(options.zone, 'Asia/Almaty');
  assert.ok(options.rooms.some(available => available.roomId === room.roomId && available.availableForStay));
  const { bookingId } = await createStay(guestA, room.roomId, from, to);
  assert.ok((await get('/me/bookings', guestA)).some(booking => booking.bookingId === bookingId));
  assert.ok((await get('/reception/reservations?hotelId=' + hotelId + '&search=Casey%20Synthetic', reception))
    .rows.some(booking => booking.bookingId === bookingId));
  assert.ok((await get('/reception/guests?search=Casey', reception)).rows.some(guest => guest.guestId === aProfile.guestId));
  await expect('POST', '/me/bookings', guestB, 409, { roomId: room.roomId, arrivalDate: from, departureDate: to });
  assert.equal((await get('/me/bookings/' + bookingId, guestA)).booking.totalPrice, 300);
  const profile = await expect('PUT', '/me/profile', guestA, 200, {
    firstName: 'Casey', lastName: 'Updated', phoneNum: '7000000902'
  });
  assert.equal(profile.lastName, 'Updated');
  await expect('POST', '/me/password', guestA, 204, { currentPassword: password, newPassword: changedPassword });
  await expect('GET', '/auth/me', guestA, 401);
  guestA[1] = changedPassword;
  assert.equal((await get('/me/profile', guestA)).phoneNum, '7000000902');
  console.log('PASS guest availability and booking persist to reception, overlap rejected, profile updated, old password rejected');

  await expect('GET', '/me/bookings', null, 401);
  for (const path of ['/me/bookings/' + bookingId, '/me/bookings/' + bookingId + '/finance']) {
    await expect('GET', path, guestB, 404);
  }
  await expect('POST', '/me/bookings/' + bookingId + '/cancel', guestB, 404);
  await expect('POST', '/me/reviews', guestB, 404, { bookingId, rating: 5, comment: 'Different account' });
  await expect('GET', '/admin/reports?type=BOOKINGS', reception, 403);
  await expect('GET', '/housekeeping/rooms', guestA, 403);
  for (const path of ['/guests', '/payments', '/refunds', '/admin/dashboard']) {
    await expect('GET', path, housekeeping, 403);
  }
  await expect('PUT', '/admin/rooms/' + room.roomId, housekeeping, 403, roomDetails(hotelId, 901, 999));
  await expect('POST', '/payments', guestA, 403, { bookingId, amount: 1, method: 'CASH', idempotencyKey: randomUUID() });
  console.log('PASS anonymous, two isolated guests, staff permissions, and housekeeping access boundaries');

  const operation = randomUUID();
  const payment = await createPayment(bookingId, 100, operation);
  assert.equal((await createPayment(bookingId, 100, operation)).paymentId, payment.paymentId);
  assert.equal((await finance(bookingId)).balanceDue, 300);
  await completePayment(payment.paymentId);
  await expect('PATCH', '/payments/' + payment.paymentId + '/status', reception, 409, { state: 'FAILED' });
  assert.equal((await finance(bookingId)).balanceDue, 200);
  assert.equal((await get('/me/bookings/' + bookingId + '/finance', guestA)).completedPayments, 100);
  const detail = await get('/me/bookings/' + bookingId, guestA);
  assert.equal(detail.cancellation.refundAmount, 100);
  const cancelled = await expect('POST', '/me/bookings/' + bookingId + '/cancel', guestA, 200);
  assert.equal(cancelled.refund.refundAmount, 100);
  assert.equal((await finance(bookingId)).refunds.length, 0);
  await expect('POST', '/payments', reception, 409, {
    bookingId, amount: 1, method: 'CASH', idempotencyKey: randomUUID()
  });
  assert.equal((await post('/bookings/' + bookingId + '/refund', reception, {})).amount, 100);
  await expect('POST', '/bookings/' + bookingId + '/refund', reception, 409, {});
  console.log('PASS idempotent partial payment, guest preview, cancellation, paid refund cap, and duplicate refund rejection');

  const second = await createStay(guestB, secondRoom.roomId, from, to);
  assert.equal((await finance(second.bookingId)).bookingTotal, 300);
  await expect('POST', '/payments', reception, 400, {
    bookingId: second.bookingId, amount: 0, method: 'CASH', idempotencyKey: randomUUID()
  });
  const firstPart = await createPayment(second.bookingId, 100);
  await completePayment(firstPart.paymentId);
  const operations = await Promise.all([createPayment(second.bookingId, 200), createPayment(second.bookingId, 200)]);
  assert.notEqual(operations[0].paymentId, operations[1].paymentId);
  const completions = await Promise.all(operations.map(item => request(
    'PATCH', '/payments/' + item.paymentId + '/status', reception, { state: 'COMPLETED' })));
  assert.deepEqual(completions.map(item => item.status).sort(), [200, 409]);
  const filtered = '/payments?bookingId=' + second.bookingId + '&state=COMPLETED&size=1';
  const firstPage = await get(filtered + '&page=0', reception);
  const secondPage = await get(filtered + '&page=1', reception);
  assert.equal(firstPage.content.length, 1);
  assert.equal(secondPage.content.length, 1);
  assert.notEqual(firstPage.content[0].paymentId, secondPage.content[0].paymentId);
  assert.ok((await get('/payments?size=5', reception)).content.length > 0);
  assert.equal((await finance(second.bookingId)).balanceDue, 0);
  await expect('PUT', '/admin/rooms/' + secondRoom.roomId, admin, 200, roomDetails(hotelId, 902, 250));
  assert.equal((await finance(second.bookingId)).bookingTotal, 300);
  await expect('POST', '/bookings/' + second.bookingId + '/extend', reception, 200, {
    newDeparture: dayAfter(to, 1) + 'T12:00:00+05:00'
  });
  assert.equal((await finance(second.bookingId)).bookingTotal, 400);
  assert.equal((await finance(second.bookingId)).balanceDue, 100);
  const later = await createStay(guestB, secondRoom.roomId, dayAfter(to, 2), dayAfter(to, 3));
  assert.equal((await finance(later.bookingId)).bookingTotal, 250);
  const unpaid = await expect('POST', '/me/bookings/' + later.bookingId + '/cancel', guestB, 200);
  assert.equal(unpaid.refund.refundAmount, 0);
  assert.equal(unpaid.refund.eligible, false);
  await expect('POST', '/bookings/' + later.bookingId + '/refund', reception, 409, {});
  console.log('PASS payment lists/filtering/paging, zero rejected, concurrent completions settle only 300, frozen rate and unpaid refund denied');

  const roomState = (state) => expect('PATCH', '/housekeeping/rooms/' + room.roomId, housekeeping, 200, {
    cleaningState: state
  });
  const active = await createStay(guestA, room.roomId, today, dayAfter(today, 1));
  const operationPath = '/bookings/' + active.bookingId;
  await expect('POST', operationPath + '/check-in', reception, 200);
  await expect('POST', operationPath + '/check-out', reception, 200);
  const next = await createStay(guestB, room.roomId, dayAfter(today, 1), dayAfter(today, 2));
  const nextPath = '/bookings/' + next.bookingId;
  const dirties = await get('/housekeeping/rooms?hotelId=' + hotelId + '&state=DIRTY', housekeeping);
  assert.ok(dirties.some(entry => entry.roomId === room.roomId));
  assert.ok(dirties.every(entry => !Object.hasOwn(entry, 'pricePerNight')));
  await expect('POST', nextPath + '/check-in', reception, 409);
  await roomState('CLEANING');
  await expect('POST', nextPath + '/check-in', reception, 409);
  await roomState('CLEANED');
  await expect('POST', nextPath + '/check-in', reception, 200);
  const postCheckout = await createPayment(active.bookingId, 25);
  await completePayment(postCheckout.paymentId);
  assert.equal((await finance(active.bookingId)).balanceDue, 75);
  console.log('PASS checkout → Dirty, check-in conflicts for Dirty/Cleaning, success for Cleaned, and checkout debt can be recorded');

  const publicReviews = '/public/hotels/' + hotelId + '/reviews';
  const notes = { bookingId: active.bookingId, rating: 5, comment: 'Synthetic review. The <Lobby> was quiet.' };
  const review = await post('/me/reviews', guestA, notes);
  assert.equal(review.status, 'PENDING');
  assert.ok((await get('/admin/reviews', admin)).some(entry => entry.reviewId === review.reviewId && entry.status === 'PENDING'));
  assert.equal((await get(publicReviews, null)).totalCount, 0);
  await expect('POST', '/me/reviews', guestA, 409, notes);
  await expect('PUT', '/admin/reviews/' + review.reviewId + '/status', admin, 200, { status: 'PUBLISHED' });
  const publicList = await get(publicReviews, null);
  assert.equal(publicList.averageRating, 5);
  assert.equal(publicList.totalCount, 1);
  assert.equal(publicList.reviews[0].comment, notes.comment);
  assert.deepEqual(Object.keys(publicList.reviews[0]).sort(), ['author', 'comment', 'createdAt', 'rating']);
  await expect('PUT', '/admin/reviews/' + review.reviewId + '/status', admin, 200, { status: 'HIDDEN' });
  assert.equal((await get(publicReviews, null)).totalCount, 0);
  console.log('PASS review ownership and uniqueness, moderation, safe public DTO and published-only rating');
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/Authorization:[^\r\n]*/gi, 'Authorization: [redacted]'));
  process.exitCode = 1;
});
