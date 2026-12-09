(() => {
  const languageKey = 'hotelLanguage';
  const eligibleAttributes = ['aria-label', 'placeholder', 'title', 'data-label'];
  const dataParameters = new Set(['author', 'hotel', 'name', 'passport', 'username', 'zone']);
  const labels = {
    ADMIN: 'Administrator', RECEPTIONIST: 'Receptionist', GUEST: 'Guest', HOUSEKEEPING: 'Housekeeping',
    CONFIRMED: 'Confirmed', CHECKEDIN: 'Checked in', CHECKEDOUT: 'Checked out', CANCELLED: 'Cancelled',
    ARCHIVED: 'Archived', UPCOMING: 'Upcoming', CURRENT: 'Current stay', COMPLETED: 'Completed',
    PENDING: 'Pending', PUBLISHED: 'Published', HIDDEN: 'Hidden', FAILED: 'Failed',
    CLEANED: 'Cleaned', CLEANING: 'Cleaning', DIRTY: 'Dirty', SINGLE: 'Single', DOUBLE: 'Double',
    TWIN: 'Twin', TRIPLE: 'Triple', FAMILY: 'Family', SUITE: 'Suite', DELUXE: 'Deluxe',
    PRESIDENTIAL: 'Presidential', CASH: 'Cash', CARD: 'Card', TRANSFER: 'Transfer',
    AGREED: 'Agreed rate', LEGACY_UNKNOWN: 'Legacy price unknown'
  };
  const defaults = {
    400: 'Check the information you entered.', 401: 'The username or password is incorrect.',
    403: 'This account does not have access to that operation.', 404: 'The requested record was not found.',
    409: 'This operation conflicts with the current record.', 500: 'The server could not complete the request.'
  };
  const dictionary = window.hotelTranslations;
  const strings = new Map();
  const templates = [];
  const apiExact = new Map();
  const apiTemplates = [];
  const localizedSources = new Map();
  const recordedFormats = new Map();
  const compiledText = new WeakMap();
  const compiledAttributes = new WeakMap();
  const validation = new Set();
  const formatterCache = new Map();
  const switcher = document.createElement('div');
  let language = 'en';
  try { language = localStorage.getItem(languageKey) === 'ru' ? 'ru' : 'en'; }
  catch { /* Keep English when preferences are unavailable. */ }

  const trim = value => value.trim().replace(/\s+/gu, ' ');
  const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const locale = () => language === 'ru' ? 'ru-RU' : 'en-GB';

  function compile(entries, exactEntries = strings, templateEntries = templates) {
    for (const [source, translation] of Object.entries(entries)) {
      const key = trim(source);
      if (!key.includes('{')) {
        exactEntries.set(key.toLocaleLowerCase('en'), translation);
        continue;
      }
      const params = [];
      const pattern = key.split(/(\{\w+\})/u).map(segment => {
        if (!segment.startsWith('{')) return escapeRegex(segment);
        params.push(segment.slice(1, -1));
        return '(.+?)';
      }).join('');
      templateEntries.push({ pattern: new RegExp(`^${pattern}$`, 'iu'), params, translation,
        specificity: key.replace(/\{\w+\}/g, '').length });
    }
  }

  compile(dictionary);
  compile(window.hotelApiMessages);
  compile(Object.fromEntries(Object.entries(window.hotelApiMessages).map(([en, ru]) => [ru, en])), apiExact, apiTemplates);
  compile(Object.fromEntries(Object.entries(window.hotelProblemReasons).map(([code, english]) => [english, dictionary[code]])));
  templates.sort((left, right) => right.specificity - left.specificity);
  apiTemplates.sort((left, right) => right.specificity - left.specificity);

  function interpolate(text, values) {
    return text.replace(/\{(\w+)\}/gu, (match, key) => String(values[key] ?? match));
  }

  function fromDictionary(text, exactEntries, templateEntries, nested = value => value) {
    const key = trim(text);
    const exact = exactEntries.get(key.toLocaleLowerCase('en'));
    if (exact) return text.replace(text.trim(), () => exact);
    for (const { pattern, params, translation } of templateEntries) {
      const match = key.match(pattern);
      if (match) {
        const values = Object.fromEntries(params.map((param, index) => [param,
          dataParameters.has(param) ? match[index + 1] : nested(match[index + 1])]));
        return text.replace(text.trim(), () => interpolate(translation, values));
      }
    }
    return text;
  }

  function translatedText(text, lang = language) {
    if (!text || lang !== 'ru') return text;
    const key = trim(text);
    const direct = fromDictionary(text, strings, templates, translatedText);
    if (direct !== text) return direct;
    if (recordedFormats.has(key)) return text.replace(text.trim(), () => recordedFormats.get(key));
    if (key.includes(' · ') || key.includes(' → ') || key.includes(' – ')) {
      return text.split(/( · | → | – )/u).map(piece => piece === text ? piece : translatedText(piece)).join('');
    }
    return text;
  }

  function t(source, values) {
    const canonical = values ? interpolate(source, values) : source;
    const result = translatedText(canonical);
    if (result !== canonical) {
      if (localizedSources.size >= 3000) localizedSources.delete(localizedSources.keys().next().value);
      localizedSources.set(result, canonical);
    }
    return result;
  }

  function formatters(ctor, options) {
    const key = ctor.name + JSON.stringify(options);
    if (!formatterCache.has(key)) {
      formatterCache.set(key, {
        en: new ctor(ctor === Intl.NumberFormat ? 'en-US' : 'en-GB', options),
        ru: new ctor('ru-RU', options)
      });
    }
    return formatterCache.get(key);
  }

  function remember(pair, args, method) {
    const original = pair.en[method](...args);
    const translated = pair.ru[method](...args);
    if (original !== translated) {
      if (recordedFormats.size >= 3000) recordedFormats.delete(recordedFormats.keys().next().value);
      recordedFormats.set(trim(original), translated);
    }
    return original;
  }

  function date(value, options = { dateStyle: 'medium' }) {
    if (!value) return '—';
    return remember(formatters(Intl.DateTimeFormat, options), [new Date(value)], 'format');
  }

  function dateRange(from, to, options) {
    return remember(formatters(Intl.DateTimeFormat, options), [from, to], 'formatRange');
  }

  function number(value, options = {}) {
    return value == null ? '—' : remember(formatters(Intl.NumberFormat, options), [value], 'format');
  }

  function money(value) {
    return number(value, { style: 'currency', currency: 'USD' });
  }

  function status(value) {
    if (value == null) return '—';
    return labels[value] ?? value;
  }

  function reason(code) {
    return t(window.hotelProblemReasons[code] || code || '');
  }

  function error(problem, httpStatus, fallback) {
    const detail = problem?.detail || problem?.message;
    const code = problem?.code || detail;
    if (Object.hasOwn(window.hotelProblemReasons, code)) return reason(code);
    if (detail && !/^Invalid request content\.?$/i.test(detail)) {
      const english = fromDictionary(detail, apiExact, apiTemplates);
      if (english !== detail) return t(english);
      if (language === 'en') return /[а-яё]/iu.test(detail) ? fallback || defaults[httpStatus] || defaults[500] : detail;
      const translation = t(detail);
      if (translation !== detail || /[а-яё]/iu.test(detail)) return translation;
    }
    return t(fallback || defaults[httpStatus] || defaults[500]);
  }

  function translateNode(node, cache, key, current, write) {
    const prior = cache.get(node);
    const source = prior?.[key]?.translated === current ? prior[key].source : localizedSources.get(current) ?? current;
    const translated = translatedText(source);
    cache.set(node, { ...prior, [key]: { source, translated } });
    if (translated !== current) write(translated);
  }

  function translateElement(element) {
    if (element.closest('script, style, textarea') || element.parentElement?.closest('[translate="no"]')) return;
    if (element.tagName === 'OPTION' && !element.hasAttribute('value')) element.value = element.textContent;
    for (const name of eligibleAttributes) {
      if (element.hasAttribute(name)) {
        translateNode(element, compiledAttributes, name, element.getAttribute(name), value => element.setAttribute(name, value));
      }
    }
  }

  function translateTextNode(node) {
    if (!node.parentElement || node.parentElement.closest('[translate="no"], script, style, textarea')) return;
    if (node.parentElement.tagName === 'OPTION') translateElement(node.parentElement);
    translateNode(node, compiledText, 'text', node.data, value => { node.data = value; });
  }

  function translateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) { translateTextNode(root); return; }
    if (!(root instanceof Element)) return;
    translateElement(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) translateTextNode(node);
      else translateElement(node);
    }
  }

  function updateLanguage(next) {
    language = next;
    document.documentElement.lang = language;
    try { localStorage.setItem(languageKey, language); }
    catch { /* The in-page switch still works. */ }
    validation.forEach(node => node.setCustomValidity(''));
    validation.clear();
    translateTree(document.documentElement);
    [...switcher.children].forEach(button => button.setAttribute('aria-pressed', button.dataset.language === language));
    window.dispatchEvent(new Event('hotel-language-change'));
  }

  function register(entries) {
    compile(entries);
    templates.sort((left, right) => right.specificity - left.specificity);
    translateTree(document.documentElement);
  }

  function placeLanguageSwitch() {
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    const visibleSlot = [...document.querySelectorAll('[data-language-slot]')]
      .find(slot => !slot.closest('[hidden]'));
    const destination = dialog || visibleSlot || document.body;
    if (switcher.parentElement !== destination) destination.prepend(switcher);
  }

  switcher.className = 'language-switch';
  switcher.setAttribute('role', 'group');
  switcher.setAttribute('aria-label', 'Language');
  for (const code of ['en', 'ru']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.language = code;
    button.textContent = code.toUpperCase();
    button.setAttribute('aria-pressed', code === language);
    button.addEventListener('click', () => updateLanguage(code));
    switcher.append(button);
  }
  placeLanguageSwitch();
  document.documentElement.lang = language;

  document.addEventListener('invalid', event => {
    const input = event.target;
    if (language !== 'ru' || !input.validity || input.validity.customError) return;
    input.setCustomValidity(t(input.validity.valueMissing ? 'Fill in this field.' : 'Check the value of this field.'));
    validation.add(input);
  }, true);
  document.addEventListener('input', event => {
    if (validation.delete(event.target)) event.target.setCustomValidity('');
  });
  translateTree(document.documentElement);
  new MutationObserver(records => {
    if (records.some(record => record.type === 'childList' || ['open', 'hidden'].includes(record.attributeName))) {
      placeLanguageSwitch();
    }
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach(translateTree);
      else if (record.type === 'characterData') translateTextNode(record.target);
      else translateElement(record.target);
    }
  }).observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...eligibleAttributes, 'open', 'hidden']
  });

  window.hotelI18n = { t, locale, date, dateRange, number, money, status, error, reason, register };
})();
