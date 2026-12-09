const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const api = process.env.HOTEL_DEMO_API || 'http://127.0.0.1:8081/api';
const staff = process.env.HOTEL_HOUSEKEEPING_USERNAME && [
  process.env.HOTEL_HOUSEKEEPING_USERNAME, process.env.HOTEL_HOUSEKEEPING_PASSWORD
];
const dayAfter = (day, offset) => new Date(Date.parse(day + 'T00:00:00Z') + offset * 86400000).toISOString().slice(0, 10);

async function request(method, path, { body, user, origin } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (user) headers.Authorization = 'Basic ' + Buffer.from(user.join(':')).toString('base64');
  if (origin) headers.Origin = origin;
  const response = await fetch(api + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, headers: response.headers, data: await response.json().catch(() => null) };
}

async function expect(status, method, path, options) {
  const result = await request(method, path, options);
  assert.equal(result.status, status, `${method} ${path}`);
  return result;
}

async function main() {
  assert.equal(new URL(api).port, '8081', 'Use the isolated V2 API for this test');
  assert.equal(process.env.HOTEL_POSTGRES_PORT, '55427', 'Use the isolated V2 PostgreSQL environment');
  assert.ok(staff?.every(Boolean));
  const { data: hotels } = await expect(200, 'GET', '/public/hotels');
  const hotel = hotels.find(item => item.name === 'River Park Hotel (BIS Demo)');
  assert.ok(hotel);
  const { data: settings } = await expect(200, 'GET', '/public/stay-settings');
  assert.equal(settings.zone, 'Asia/Almaty');
  assert.equal(settings.maxStayNights, 30);
  const from = dayAfter(settings.today, 50);
  const to = dayAfter(from, 3);
  const endpoint = '/public/hotels/' + hotel.hotelId + '/availability';
  const availability = endpoint + '?' + new URLSearchParams({ from, to, roomType: 'DOUBLE' });
  const { data: options, headers: cors } = await expect(200, 'GET', availability, { origin: 'http://127.0.0.1:3001' });
  assert.equal(cors.get('access-control-allow-origin'), 'http://127.0.0.1:3001');
  assert.equal((await request('GET', availability, { origin: 'http://127.0.0.1:3000' }))
    .headers.get('access-control-allow-origin'), null);
  const available = options.rooms.find(item => item.roomNumber === 501);
  assert.equal(available.pricePerNight, 100);
  assert.equal(available.availableForStay, true);
  assert.ok(options.rooms.every(item => item.hotelId === hotel.hotelId && item.roomType === 'DOUBLE'));
  assert.deepEqual(Object.keys(available).sort(), [
    'availableForStay', 'hotelId', 'pricePerNight', 'roomId', 'roomNumber', 'roomType'
  ]);
  await expect(400, 'GET', endpoint + '?' + new URLSearchParams({ from, to: from }));
  await expect(400, 'GET', endpoint + '?' + new URLSearchParams({ from, to: dayAfter(from, 31) }));
  await expect(400, 'GET', endpoint + '?' + new URLSearchParams({ from }));
  await expect(400, 'GET', endpoint + '?' + new URLSearchParams({ from, to, roomType: 'NOT_A_ROOM' }));
  await expect(404, 'GET', '/public/hotels/2147483647/availability?' + new URLSearchParams({ from, to }));
  console.log('PASS anonymous catalogue availability, exact CORS, hotel/room filters, safe DTO, date validation, and missing hotel');

  const suffix = randomUUID().slice(0, 8);
  const user = ['v2-api-' + suffix, 'V2ApiTest1-LocalOnly'];
  const operationKey = randomUUID();
  const payload = { roomId: available.roomId, arrivalDate: from, departureDate: to, operationKey };
  await expect(401, 'POST', '/me/bookings', { body: payload });
  await expect(403, 'POST', '/me/bookings', { user: staff, body: payload });
  await expect(401, 'GET', '/me/bookings');
  await expect(201, 'POST', '/account/register', {
    body: { username: user[0], password: user[1], firstName: 'API', lastName: 'Synthetic',
      phoneNum: '7000000922', passportNum: 'V2API' + suffix.toUpperCase() }
  });
  await expect(400, 'POST', '/me/bookings', { user, body: { ...payload, operationKey: 'invalid' } });
  const bookings = await Promise.all([
    expect(201, 'POST', '/me/bookings', { user, body: payload }),
    expect(201, 'POST', '/me/bookings', { user, body: payload })
  ]);
  const [first, replay] = bookings.map(result => result.data);
  assert.equal(first.bookingId, replay.bookingId);
  assert.equal(first.totalPrice, 300);
  const own = (await expect(200, 'GET', '/me/bookings', { user })).data;
  assert.deepEqual(own.map(booking => booking.bookingId), [first.bookingId]);
  const conflict = await expect(409, 'POST', '/me/bookings', {
    user, body: { ...payload, departureDate: dayAfter(to, 1) }
  });
  assert.equal(conflict.data.code, 'BOOKING_OPERATION_MISMATCH');
  assert.ok(!(await expect(200, 'GET', availability)).data.rooms.some(item => item.roomId === payload.roomId));
  await expect(200, 'POST', '/me/bookings/' + first.bookingId + '/cancel', { user });
  console.log('PASS authenticated checkout, concurrent request replay, single booking and agreed total, key mismatch, and removal from availability');
}

main().catch(error => {
  console.error(String(error.stack || error).replace(/Authorization:[^\r\n]*/gi, 'Authorization: [redacted]'));
  process.exitCode = 1;
});
