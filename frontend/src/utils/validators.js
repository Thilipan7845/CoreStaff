export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const GMAIL_REGEX = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/i;

export function validateGmailAddress(value) {
  const email = String(value || '').trim();
  if (!email) return 'Email is required';
  if (!EMAIL_REGEX.test(email)) return 'Invalid email format';
  if (!GMAIL_REGEX.test(email)) return 'Only Gmail addresses are accepted';
  return true;
}

export const FIELD_LIMITS = {
  fullName: { min: 2, max: 100 },
  password: { min: 8, max: 128 },
  phone: { max: 20 },
  departmentName: { min: 2, max: 100 },
  roleName: { min: 2, max: 50 },
};

export function evaluatePasswordStrength(password = '') {
  if (!password) {
    return { score: 0, label: 'Enter a password', colorClass: 'bg-zinc-200 dark:bg-zinc-800' };
  }

  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: 'Weak', colorClass: 'bg-rose-500' };
  }
  if (score === 2) {
    return { score: 2, label: 'Fair', colorClass: 'bg-amber-500' };
  }
  if (score === 3) {
    return { score: 3, label: 'Good', colorClass: 'bg-zinc-700 dark:bg-zinc-300' };
  }
  return { score: 4, label: 'Strong', colorClass: 'bg-emerald-600 dark:bg-emerald-500' };
}
