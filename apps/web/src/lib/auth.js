// Access-токен хранится только в памяти JS. Не в localStorage.
let accessToken = null;
let currentUser = null;

export function getAccessToken() {
  return accessToken;
}

export function setAccessToken(token) {
  accessToken = token;
}

export function getCurrentUser() {
  return currentUser;
}

export function setCurrentUser(user) {
  currentUser = user;
}

export function clearAuth() {
  accessToken = null;
  currentUser = null;
}

export function isAuthenticated() {
  return accessToken !== null;
}

export function hasPermission(permission) {
  if (!currentUser?.permissions) return false;
  return currentUser.permissions.includes(permission);
}

export function hasRole(role) {
  if (!currentUser?.roles) return false;
  return currentUser.roles.includes(role);
}