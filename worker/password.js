// Password rule for MizigoHub accounts.
// The same rule is copied into prototype/index.html (function passwordProblem) so people see
// problems while they type. Keep the two copies the same. The server copy is the one that counts.

const COMMON = [
  'password', 'passw0rd', 'p@ssword', 'qwerty', 'qwertyuiop', 'asdfgh', 'zxcvbn', 'letmein', 'welcome',
  'admin', 'administrator', 'iloveyou', 'monkey', 'dragon', 'football', 'baseball', 'sunshine', 'princess',
  'superman', 'batman', 'trustno1', 'freedom', 'whatever', 'computer', 'internet', 'changeme', 'secret',
  'master', 'shadow', 'blessed', 'jesus', 'kenya', 'nairobi', 'mombasa', 'safaricom', 'mpesa', 'mizigo',
  'mizigohub', 'abc123', 'abcdef', '123456', '654321', '111111', '000000', '987654', '121212', '123123'
];

export function passwordProblem(pw, who = {}) {
  const min = who.min || 10;
  if (typeof pw !== 'string' || pw.length < min) return 'Use at least ' + min + ' characters.';
  if (pw.length > 128) return 'Use 128 characters or fewer.';
  if (!/[a-z]/.test(pw)) return 'Add at least one small letter (a to z).';
  if (!/[A-Z]/.test(pw)) return 'Add at least one capital letter (A to Z).';
  if (!/[0-9]/.test(pw)) return 'Add at least one number.';
  if (!/[^A-Za-z0-9]/.test(pw)) return 'Add at least one symbol, like ! # @ or ?';
  if (/(.)\1{3,}/.test(pw)) return 'Avoid repeating the same character four or more times.';
  const low = pw.toLowerCase();
  const letters = low.replace(/[^a-z]/g, '');
  if (COMMON.some((w) => low.includes(w) || letters === w)) return 'That password is too easy to guess. Avoid common words like "password" or "123456".';
  const parts = [];
  String(who.name || '').toLowerCase().split(/[^a-z0-9]+/).forEach((p) => { if (p.length >= 4) parts.push(p); });
  const local = String(who.email || '').toLowerCase().split('@')[0];
  if (local.length >= 4) parts.push(local);
  if (parts.some((p) => low.includes(p))) return 'Don’t use your name or email in your password.';
  const ph = String(who.phone || '').replace(/\D/g, '').slice(-9);
  if (ph.length >= 6 && pw.replace(/\D/g, '').includes(ph.slice(-6))) return 'Don’t use your phone number in your password.';
  return '';
}
