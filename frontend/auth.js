const API_BASE_URL = window.HOTEL_API_BASE_URL || 'http://localhost:8080/api';
const credentialsKey = 'hotelApiCredentials';
const pagesByRole = {
  ADMIN: 'admin.html', RECEPTIONIST: 'reception.html', GUEST: 'guest.html', HOUSEKEEPING: 'housekeeping.html'
};

function getCredentials() {
  try {
    const credentials = JSON.parse(sessionStorage.getItem(credentialsKey));
    return credentials?.username && credentials?.password ? credentials : null;
  } catch {
    return null;
  }
}

function setCredentials(credentials) {
  sessionStorage.setItem(credentialsKey, JSON.stringify(credentials));
}

function clearCredentials() {
  sessionStorage.removeItem(credentialsKey);
}

function authorizationHeader(credentials) {
  const bytes = new TextEncoder().encode(`${credentials.username}:${credentials.password}`);
  return `Basic ${btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))}`;
}

async function authenticatedFetch(url, options = {}, credentials = getCredentials()) {
  if (!credentials) throw new Error('Sign in to continue.');
  const headers = new Headers(options.headers);
  headers.set('Authorization', authorizationHeader(credentials));
  const response = await fetch(url, { ...options, headers });
  if (response.status === 401 && credentials.username === getCredentials()?.username) {
    clearCredentials();
    window.dispatchEvent(new Event('hotel-auth-required'));
  }
  return response;
}

async function request(path, { method = 'GET', body, anonymous = false, signal } = {}) {
  const options = { method, signal: signal || AbortSignal.timeout(15000) };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  const url = API_BASE_URL + path;
  const response = await (anonymous ? fetch(url, options) : authenticatedFetch(url, options));
  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw Object.assign(new Error(hotelI18n.error(result, response.status)), { status: response.status });
  }
  return result;
}

async function getAccount(credentials) {
  const response = await authenticatedFetch(`${API_BASE_URL}/auth/me`, {
    signal: AbortSignal.timeout(10000)
  }, credentials);
  if (response.status === 401) throw new Error('The username or password is incorrect.');
  if (!response.ok) throw new Error('Could not verify your account.');
  return response.json();
}

async function authenticate(username, password) {
  const credentials = { username: username.trim(), password };
  await getAccount(credentials);
  setCredentials(credentials);
  return credentials;
}

function role(account) {
  return Object.keys(pagesByRole).find(role => account.roles.includes(role));
}

function localGuestReturn(value) {
  if (!value || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/u.test(value)) return null;
  try {
    const directory = new URL('.', location.href);
    const target = new URL(value, directory);
    const allowed = ['checkout.html', 'guest.html'].map(page => new URL(page, directory).pathname);
    if (target.origin !== location.origin || !allowed.includes(target.pathname)) return null;
    return target.pathname + target.search + target.hash;
  } catch {
    return null;
  }
}

function signInLink(returnTo = '', mode = 'guest') {
  const url = new URL('sign-in.html', location.href);
  if (mode !== 'guest') url.searchParams.set('mode', mode);
  const destination = localGuestReturn(returnTo);
  if (destination) url.searchParams.set('returnTo', destination);
  return url.pathname + url.search;
}

function redirect(account, returnTo) {
  const page = pagesByRole[role(account)];
  if (!page) throw new Error('This account has no assigned workspace.');
  location.replace(role(account) === 'GUEST' ? localGuestReturn(returnTo) || page : page);
}

function logout() {
  clearCredentials();
  location.replace('index.html');
}

window.hotelAuth = {
  getCredentials, setCredentials, clearCredentials, fetch: authenticatedFetch,
  request, authenticate, getAccount, role, redirect, logout, localGuestReturn, signInLink
};

const authScreen = document.getElementById('authScreen');
if (authScreen) {
  const appLayout = document.getElementById('appLayout');
  const authMsg = document.getElementById('authMsg');
  const forms = [...document.querySelectorAll('[data-auth-form]')];
  const tabs = [...document.querySelectorAll('[data-auth-tab]')];
  const displayNameKey = 'hotelStaffDisplayNames';

  function setAuthMessage(message = '', kind = 'error') {
    authMsg.textContent = message;
    authMsg.className = message ? `msg ${kind}` : '';
  }

  function showWorkspace(account) {
    authScreen.hidden = true;
    appLayout.hidden = false;
    const names = getDisplayNames();
    const username = account.username.toLowerCase();
    document.getElementById('currentOperatorName').textContent = names[username] || account.username;
    document.getElementById('currentOperatorRole').textContent = hotelI18n.status(role(account));
    window.dispatchEvent(new Event('hotel-authenticated'));
  }

  function showLogin(message = '') {
    authScreen.hidden = false;
    appLayout.hidden = true;
    setAuthMessage(message);
  }

  function selectTab(name) {
    tabs.forEach(tab => {
      const active = tab.dataset.authTab === name;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-pressed', String(active));
    });
    forms.forEach(form => { form.hidden = form.dataset.authForm !== name; });
    setAuthMessage();
  }

  function getDisplayNames() {
    try { return JSON.parse(localStorage.getItem(displayNameKey)) || {}; }
    catch { return {}; }
  }

  function saveDisplayName(account, fullName) {
    const names = getDisplayNames();
    names[account.username.toLowerCase()] = fullName.trim();
    try { localStorage.setItem(displayNameKey, JSON.stringify(names)); }
    catch { /* The display name is a browser preference. */ }
  }

  async function signIn(fields, staffProfile) {
    const credentials = await authenticate(fields.username, fields.password);
    const account = await getAccount(credentials);
    if (staffProfile && !['ADMIN', 'RECEPTIONIST', 'HOUSEKEEPING'].includes(role(account))) {
      clearCredentials();
      throw new Error('Use a staff account to set a staff display name.');
    }
    if (staffProfile) saveDisplayName(account, fields.fullName);
    redirect(account);
  }

  tabs.forEach(tab => tab.addEventListener('click', () => selectTab(tab.dataset.authTab)));
  forms.forEach(form => form.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    const fields = Object.fromEntries(new FormData(form));
    const registration = form.dataset.authForm === 'guest';
    const staffProfile = form.dataset.authForm === 'staff';
    submit.disabled = true;
    setAuthMessage();
    try {
      if (registration) {
        await request('/account/register', { method: 'POST', anonymous: true, body: fields });
        form.reset();
        selectTab('login');
        document.getElementById('loginUsername').value = fields.username;
        document.getElementById('loginPassword').focus();
        setAuthMessage('Your guest account is ready. Sign in to continue.', 'success');
      } else {
        await signIn(fields, staffProfile);
        form.reset();
      }
    } catch (failure) {
      setAuthMessage(failure.message || 'Could not sign in.');
    } finally {
      submit.disabled = false;
    }
  }));

  document.getElementById('logoutBtn').addEventListener('click', logout);
  window.addEventListener('hotel-auth-required', () => showLogin('Sign in again to continue.'));
  if (getCredentials()) {
    getAccount().then(account => role(account) === 'ADMIN' ? showWorkspace(account) : redirect(account))
      .catch(error => showLogin(error.message));
  } else showLogin();
}
