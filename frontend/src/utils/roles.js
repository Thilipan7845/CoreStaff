export function isAdminRole(role) {
  return typeof role === 'string' && role.trim().toLowerCase() === 'admin';
}
