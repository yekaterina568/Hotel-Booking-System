(() => {
  const parameters = new URLSearchParams(location.search);
  const returnTo = hotelAuth.localGuestReturn(parameters.get('returnTo'));
  const login = document.getElementById('operatorLoginForm');
  const registration = document.getElementById('guestAccountRegistration');
  const options = document.getElementById('auth-options');
  const feedback = document.getElementById('authMsg');
  const workspaceLink = document.getElementById('auth-workspace-link');
  const resume = document.getElementById('auth-resume');
  let mode = parameters.get('mode') === 'staff' ? 'staff' : 'guest';

  function showMessage(text = '', tone = 'error') {
    feedback.textContent = text;
    feedback.dataset.tone = tone;
    feedback.hidden = !text;
  }

  function showMode(next) {
    mode = next;
    const staff = mode === 'staff';
    const register = mode === 'register';
    options.hidden = staff;
    registration.hidden = !register;
    login.hidden = register;
    resume.hidden = staff || !returnTo?.includes('checkout.html');
    workspaceLink.textContent = staff ? 'Guest sign-in' : 'Staff sign-in';
    workspaceLink.href = hotelAuth.signInLink(staff ? returnTo : '', staff ? 'guest' : 'staff');
    document.getElementById('auth-title').textContent = staff ? 'Staff sign-in' : register ? 'Create your guest account' : 'Sign in';
    document.getElementById('auth-intro').textContent = staff ? 'Use your staff account to open your workspace.' :
      register ? 'Book a stay and keep all your reservations in one place.' : 'Access your bookings and manage your stays.';
    options.querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.authChoice === next));
    });
    showMessage();
  }

  async function startSession(username, password) {
    const credentials = { username: username.trim(), password };
    const account = await hotelAuth.getAccount(credentials);
    if (mode === 'staff' && hotelAuth.role(account) === 'GUEST') {
      throw new Error('Use guest sign-in for this account.');
    }
    hotelAuth.setCredentials(credentials);
    hotelAuth.redirect(account, returnTo);
  }

  function handle(form, callback) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      if (submit.disabled) return;
      submit.disabled = true;
      form.setAttribute('aria-busy', 'true');
      showMessage('Sending…', 'info');
      try {
        await callback(Object.fromEntries(new FormData(form)));
      } catch (error) {
        showMessage(error.message || 'Could not sign in.');
      } finally {
        submit.disabled = false;
        form.removeAttribute('aria-busy');
      }
    });
  }

  options.querySelectorAll('button').forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.authChoice;
    history.replaceState(history.state, '', hotelAuth.signInLink(returnTo, next));
    showMode(next);
  }));
  handle(login, fields => startSession(fields.username, fields.password));
  handle(registration, async fields => {
    await hotelAuth.request('/account/register', { method: 'POST', body: fields, anonymous: true });
    registration.reset();
    showMode('guest');
    if (returnTo) {
      try {
        await startSession(fields.username, fields.password);
        return;
      } catch { /* The account was created. Offer the existing sign-in form. */ }
    }
    login.elements.username.value = fields.username;
    login.elements.password.focus();
    showMessage('Your guest account is ready. Sign in to continue.', 'success');
  });

  showMode(mode === 'staff' ? 'staff' : parameters.get('mode') === 'register' ? 'register' : 'guest');
})();
