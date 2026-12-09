// Set HOTEL_API_BASE_URL before loading this file to use another backend.
if (!window.HOTEL_API_BASE_URL) {
  const { hostname, origin, port, protocol } = window.location;
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
  window.HOTEL_API_BASE_URL = loopback
    ? `${protocol}//${hostname}:${port === '3001' ? '8081' : '8080'}/api`
    : `${origin}/api`;
}
