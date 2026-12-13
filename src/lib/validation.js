/**
 * Shared client-side validation for email, Indian mobile phone,
 * Indian 6-digit PIN code (India Post prefix + live lookup), and shipping addresses.
 */

export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Delhi NCR',
  'Chandigarh',
  'Jammu & Kashmir',
  'Ladakh',
  'Puducherry',
  'Andaman & Nicobar Islands',
  'Dadra & Nagar Haveli and Daman & Diu',
  'Lakshadweep',
];

const BLOCKED_EMAIL_DOMAINS = new Set([
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'testing.com',
  'fake.com',
  'invalid.com',
  'localhost.com',
  'mailinator.com',
  'tempmail.com',
  'temp-mail.org',
  'yopmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'sharklasers.com',
  'trashmail.com',
  'throwawaymail.com',
]);

const DOMAIN_TYPO_SUGGESTIONS = {
  'gmial.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.con': 'gmail.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'hotmal.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'icloud.con': 'icloud.com',
};

const BLOCKED_LOCAL_PARTS = new Set(['test', 'asdf', 'qwerty', 'fake', 'none', 'null', 'na']);

export function validatePerfectEmail(rawEmail, { required = true } = {}) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!email) {
    return required
      ? { valid: false, value: '', error: 'Email address is required.' }
      : { valid: true, value: '', error: '' };
  }
  if (email.length > 254 || /\s/.test(email)) {
    return { valid: false, value: email, error: 'Enter a valid email without spaces.' };
  }
  const parts = email.split('@');
  if (parts.length !== 2) {
    return { valid: false, value: email, error: 'Enter a complete email address (e.g. name@domain.com).' };
  }
  const [local, domain] = parts;
  if (!local || local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return { valid: false, value: email, error: 'Email username format is invalid.' };
  }
  if (!/^[a-z0-9](?:[a-z0-9._+-]{0,62}[a-z0-9])?$/.test(local)) {
    return { valid: false, value: email, error: 'Email username contains invalid characters.' };
  }
  if (BLOCKED_LOCAL_PARTS.has(local) && domain === 'gmail.com') {
    return { valid: false, value: email, error: 'Please enter your real email address.' };
  }
  if (!domain || domain.length < 3 || domain.length > 253 || domain.includes('..') || !domain.includes('.')) {
    return { valid: false, value: email, error: 'Email domain format is invalid.' };
  }
  const domainLabels = domain.split('.');
  const tld = domainLabels[domainLabels.length - 1];
  if (!/^[a-z]{2,24}$/.test(tld)) {
    return { valid: false, value: email, error: 'Email must end with a valid domain extension (e.g. .com, .in).' };
  }
  for (const label of domainLabels) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) {
      return { valid: false, value: email, error: 'Email domain contains invalid characters.' };
    }
  }
  if (BLOCKED_EMAIL_DOMAINS.has(domain)) {
    return { valid: false, value: email, error: 'Disposable or placeholder email domains are not accepted.' };
  }
  const suggestion = DOMAIN_TYPO_SUGGESTIONS[domain];
  if (suggestion) {
    return {
      valid: false,
      value: email,
      suggestion: `${local}@${suggestion}`,
      error: `Did you mean ${local}@${suggestion}? Please verify your email domain.`,
    };
  }
  return { valid: true, value: email, error: '' };
}

export function normalizeIndianPhone(rawPhone) {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(-10);
  }
  if (digits.length > 10 && digits.startsWith('0')) {
    digits = digits.slice(-10);
  }
  return digits;
}

export function validateIndianPhone(rawPhone, { required = true } = {}) {
  const digits = normalizeIndianPhone(rawPhone);
  if (!digits) {
    return required
      ? { valid: false, digits: '', error: '10-digit mobile number is required.' }
      : { valid: true, digits: '', error: '' };
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      digits,
      error: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.',
    };
  }
  if (/^(\d)\1{9}$/.test(digits) || digits === '1234567890' || digits === '0123456789') {
    return {
      valid: false,
      digits,
      error: 'Please enter a genuine active 10-digit mobile number.',
    };
  }
  return { valid: true, digits, error: '' };
}

// Official India Post 2-digit prefix -> default city & allowed states/UTs
const PIN2_STATE_RULES = {
  11: { city: 'New Delhi', states: ['Delhi NCR'] },
  12: { city: 'Gurugram', states: ['Haryana', 'Delhi NCR'] },
  13: { city: 'Karnal', states: ['Haryana', 'Chandigarh'] },
  14: { city: 'Ludhiana', states: ['Punjab', 'Chandigarh'] },
  15: { city: 'Amritsar', states: ['Punjab'] },
  16: { city: 'Chandigarh', states: ['Punjab', 'Chandigarh', 'Himachal Pradesh'] },
  17: { city: 'Shimla', states: ['Himachal Pradesh'] },
  18: { city: 'Jammu', states: ['Jammu & Kashmir'] },
  19: { city: 'Srinagar', states: ['Jammu & Kashmir', 'Ladakh'] },
  20: { city: 'Noida', states: ['Uttar Pradesh', 'Delhi NCR'] },
  21: { city: 'Prayagraj', states: ['Uttar Pradesh'] },
  22: { city: 'Lucknow', states: ['Uttar Pradesh'] },
  23: { city: 'Varanasi', states: ['Uttar Pradesh'] },
  24: { city: 'Bareilly', states: ['Uttar Pradesh', 'Uttarakhand'] },
  25: { city: 'Meerut', states: ['Uttar Pradesh', 'Uttarakhand'] },
  26: { city: 'Haldwani', states: ['Uttar Pradesh', 'Uttarakhand'] },
  27: { city: 'Gorakhpur', states: ['Uttar Pradesh'] },
  28: { city: 'Agra', states: ['Uttar Pradesh'] },
  30: { city: 'Jaipur', states: ['Rajasthan'] },
  31: { city: 'Udaipur', states: ['Rajasthan'] },
  32: { city: 'Kota', states: ['Rajasthan'] },
  33: { city: 'Bikaner', states: ['Rajasthan'] },
  34: { city: 'Jodhpur', states: ['Rajasthan'] },
  36: { city: 'Rajkot', states: ['Gujarat'] },
  37: { city: 'Bhuj', states: ['Gujarat'] },
  38: { city: 'Ahmedabad', states: ['Gujarat'] },
  39: { city: 'Surat', states: ['Gujarat', 'Dadra & Nagar Haveli and Daman & Diu'] },
  40: { city: 'Mumbai', states: ['Maharashtra', 'Goa'] },
  41: { city: 'Pune', states: ['Maharashtra'] },
  42: { city: 'Nashik', states: ['Maharashtra'] },
  43: { city: 'Chhatrapati Sambhajinagar', states: ['Maharashtra'] },
  44: { city: 'Nagpur', states: ['Maharashtra'] },
  45: { city: 'Indore', states: ['Madhya Pradesh'] },
  46: { city: 'Bhopal', states: ['Madhya Pradesh'] },
  47: { city: 'Gwalior', states: ['Madhya Pradesh'] },
  48: { city: 'Jabalpur', states: ['Madhya Pradesh'] },
  49: { city: 'Raipur', states: ['Chhattisgarh'] },
  50: { city: 'Hyderabad', states: ['Telangana'] },
  51: { city: 'Tirupati', states: ['Andhra Pradesh'] },
  52: { city: 'Vijayawada', states: ['Andhra Pradesh'] },
  53: { city: 'Visakhapatnam', states: ['Andhra Pradesh'] },
  56: { city: 'Bengaluru', states: ['Karnataka'] },
  57: { city: 'Mysuru', states: ['Karnataka'] },
  58: { city: 'Hubballi', states: ['Karnataka'] },
  59: { city: 'Belagavi', states: ['Karnataka'] },
  60: { city: 'Chennai', states: ['Tamil Nadu', 'Puducherry'] },
  61: { city: 'Thanjavur', states: ['Tamil Nadu', 'Puducherry'] },
  62: { city: 'Madurai', states: ['Tamil Nadu'] },
  63: { city: 'Salem', states: ['Tamil Nadu'] },
  64: { city: 'Coimbatore', states: ['Tamil Nadu'] },
  67: { city: 'Kozhikode', states: ['Kerala', 'Lakshadweep'] },
  68: { city: 'Kochi', states: ['Kerala', 'Lakshadweep'] },
  69: { city: 'Thiruvananthapuram', states: ['Kerala'] },
  70: { city: 'Kolkata', states: ['West Bengal'] },
  71: { city: 'Howrah', states: ['West Bengal'] },
  72: { city: 'Kharagpur', states: ['West Bengal'] },
  73: { city: 'Siliguri', states: ['West Bengal', 'Sikkim'] },
  74: { city: 'Barasat', states: ['West Bengal', 'Andaman & Nicobar Islands'] },
  75: { city: 'Bhubaneswar', states: ['Odisha'] },
  76: { city: 'Berhampur', states: ['Odisha'] },
  77: { city: 'Sambalpur', states: ['Odisha'] },
  78: { city: 'Guwahati', states: ['Assam'] },
  79: {
    city: 'Shillong',
    states: ['Arunachal Pradesh', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Tripura'],
  },
  80: { city: 'Patna', states: ['Bihar'] },
  81: { city: 'Bhagalpur', states: ['Bihar', 'Jharkhand'] },
  82: { city: 'Gaya', states: ['Bihar', 'Jharkhand'] },
  83: { city: 'Ranchi', states: ['Jharkhand'] },
  84: { city: 'Muzaffarpur', states: ['Bihar'] },
  85: { city: 'Purnia', states: ['Bihar'] },
};

const PIN3_OVERRIDES = {
  160: { city: 'Chandigarh', states: ['Chandigarh', 'Punjab'] },
  246: { city: 'Pauri', states: ['Uttarakhand'] },
  248: { city: 'Dehradun', states: ['Uttarakhand'] },
  249: { city: 'Haridwar', states: ['Uttarakhand', 'Uttar Pradesh'] },
  263: { city: 'Nainital', states: ['Uttarakhand'] },
  403: { city: 'Panaji', states: ['Goa'] },
  605: { city: 'Puducherry', states: ['Puducherry', 'Tamil Nadu'] },
  682: { city: 'Ernakulam', states: ['Kerala', 'Lakshadweep'] },
  737: { city: 'Gangtok', states: ['Sikkim'] },
  744: { city: 'Port Blair', states: ['Andaman & Nicobar Islands'] },
};

const DUMMY_PINS = new Set(['123456', '654321', '100000', '200000', '111111', '222222', '333333', '444444', '555555', '666666', '777777', '888888']);

export function normalizeIndianStateName(rawState) {
  const s = String(rawState || '').trim().toLowerCase();
  if (!s) return '';
  if (s === 'delhi' || s === 'new delhi' || s === 'nct of delhi' || s === 'delhi ncr') return 'Delhi NCR';
  if (s === 'jammu and kashmir' || s === 'jammu & kashmir') return 'Jammu & Kashmir';
  if (s === 'pondicherry' || s === 'puducherry') return 'Puducherry';
  if (s === 'orissa' || s === 'odisha') return 'Odisha';
  if (s === 'uttaranchal' || s === 'uttarakhand') return 'Uttarakhand';
  if (s.includes('dadra') || s.includes('daman')) return 'Dadra & Nagar Haveli and Daman & Diu';
  if (s.includes('andaman')) return 'Andaman & Nicobar Islands';
  const match = INDIAN_STATES.find((st) => st.toLowerCase() === s);
  return match || String(rawState || '').trim();
}

export function getPinRegionInfo(rawPin) {
  const pin = String(rawPin || '').trim();
  if (!/^[1-8]\d{5}$/.test(pin)) return null;
  const p3 = Number(pin.slice(0, 3));
  if (PIN3_OVERRIDES[p3]) return PIN3_OVERRIDES[p3];
  const p2 = Number(pin.slice(0, 2));
  return PIN2_STATE_RULES[p2] || null;
}

export function validateIndianPincode(rawPin, selectedState = '') {
  const pin = String(rawPin || '').replace(/\D/g, '');
  if (!pin) {
    return { valid: false, pin: '', error: '6-digit Indian PIN code is required.' };
  }
  if (!/^[1-8]\d{5}$/.test(pin)) {
    return {
      valid: false,
      pin,
      error: 'Enter a valid 6-digit Indian PIN code (must be 6 digits starting with 1–8).',
    };
  }
  if (/^(\d)\1{5}$/.test(pin) || DUMMY_PINS.has(pin)) {
    return {
      valid: false,
      pin,
      error: 'Please enter an authentic delivery PIN code.',
    };
  }
  const region = getPinRegionInfo(pin);
  if (!region) {
    return {
      valid: false,
      pin,
      error: `PIN prefix "${pin.slice(0, 2)}" is not a valid Indian postal region.`,
    };
  }
  const normState = normalizeIndianStateName(selectedState);
  if (normState && !region.states.includes(normState)) {
    return {
      valid: false,
      pin,
      expectedStates: region.states,
      suggestedCity: region.city,
      suggestedState: region.states[0],
      error: `PIN ${pin} belongs to ${region.states.join(' / ')}, not ${normState}.`,
    };
  }
  return {
    valid: true,
    pin,
    suggestedCity: region.city,
    suggestedState: region.states[0],
    allowedStates: region.states,
    error: '',
  };
}

/**
 * Live verification against India Post official API with deterministic fallback.
 */
export async function verifyIndianPincodeLive(rawPin) {
  const localCheck = validateIndianPincode(rawPin);
  if (!localCheck.valid) {
    return { status: 'invalid', ...localCheck };
  }
  const pin = localCheck.pin;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { status: 'prefix_verified', ...localCheck };
    }
    const json = await res.json();
    const record = Array.isArray(json) ? json[0] : null;
    if (!record) {
      return { status: 'prefix_verified', ...localCheck };
    }
    if (record.Status === 'Error' || !Array.isArray(record.PostOffice) || record.PostOffice.length === 0) {
      return {
        status: 'invalid',
        valid: false,
        pin,
        error: `PIN code ${pin} was not found in India Post directory. Please verify your 6-digit PIN.`,
      };
    }
    const po = record.PostOffice[0];
    const city = po.District || po.Division || localCheck.suggestedCity;
    const state = normalizeIndianStateName(po.State) || localCheck.suggestedState;
    return {
      status: 'verified',
      valid: true,
      pin,
      city,
      state,
      area: po.Name || '',
      error: '',
    };
  } catch {
    clearTimeout(timer);
    return { status: 'prefix_verified', ...localCheck };
  }
}

export function validateShippingAddress(address, { livePinStatus = null } = {}) {
  const errors = {};
  const fullName = String(address?.fullName || '').trim();
  const phoneCheck = validateIndianPhone(address?.phone, { required: true });
  const streetLine1 = String(address?.streetLine1 || '').trim();
  const streetLine2 = String(address?.streetLine2 || '').trim();
  const city = String(address?.city || '').trim();
  const state = normalizeIndianStateName(address?.state || '');
  const pinCheck = validateIndianPincode(address?.postalCode, state);

  const nameLetters = (fullName.match(/[A-Za-z]/g) || []).length;
  if (!fullName || fullName.length < 2 || nameLetters < 2 || !/^[A-Za-z\s.'-]+$/.test(fullName)) {
    errors.fullName = 'Enter recipient full name (letters only, minimum 2 characters).';
  }

  if (!phoneCheck.valid) {
    errors.phone = phoneCheck.error;
  }

  if (!pinCheck.valid) {
    errors.postalCode = pinCheck.error;
  } else if (livePinStatus && livePinStatus.pin === pinCheck.pin && livePinStatus.status === 'invalid') {
    errors.postalCode = livePinStatus.error || `PIN code ${pinCheck.pin} does not exist.`;
  }

  const streetLetters = (streetLine1.match(/[A-Za-z]/g) || []).length;
  const uniqueStreetChars = new Set(streetLine1.toLowerCase().replace(/\s+/g, '')).size;
  if (!streetLine1 || streetLine1.length < 6 || streetLetters < 3 || uniqueStreetChars < 3) {
    errors.streetLine1 = 'Enter complete house/flat number, building & street (minimum 6 characters).';
  }

  if (streetLine2 && streetLine2.length > 120) {
    errors.streetLine2 = 'Landmark / street line 2 must be under 120 characters.';
  }

  const cityLetters = (city.match(/[A-Za-z]/g) || []).length;
  if (!city || city.length < 2 || cityLetters < 2 || !/^[A-Za-z][A-Za-z\s.&'-]{1,59}$/.test(city)) {
    errors.city = 'Enter a valid city or district name (letters only).';
  }

  if (!state || !INDIAN_STATES.includes(state)) {
    errors.state = 'Please select a valid Indian state or union territory.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    cleaned: {
      fullName,
      phone: phoneCheck.digits,
      streetLine1,
      streetLine2,
      city,
      state,
      postalCode: pinCheck.pin,
    },
  };
}
