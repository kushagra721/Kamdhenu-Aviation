import { isNativeApp } from '../utils/native.js';

/**
 * Where the API lives.
 *
 * **`VITE_API_URL` IS THE ONLY SWITCH.** Point it at the deployed API and both
 * the web build and the APK use it; point it back at localhost and both go back
 * to your machine. Nothing else needs editing to move between the two.
 *
 * The one thing the native build cannot take verbatim is a LOCALHOST url:
 * inside the WebView `localhost` is the phone itself, never your PC, so it
 * resolves to nothing and every request fails with "Cannot reach the server".
 * Only in that case does a substitute get used:
 *
 *   VITE_NATIVE_API_URL   your machine's LAN IP, for a real device
 *   10.0.2.2              the emulator's standing alias for the host machine,
 *                         used when the above is unset, so the default `.env`
 *                         works in the emulator with no extra setup
 *
 * `VITE_NATIVE_API_URL` is therefore a **local-development substitute, not a
 * general override** — that ordering is the point. It used to win over
 * `VITE_API_URL` unconditionally, so switching the API to the live host left a
 * stale LAN IP baked into the APK: the web build moved and the app kept calling
 * a laptop. A leftover value is now simply ignored once the API is a real host,
 * which is the behaviour you want from a variable whose whole purpose is to
 * paper over `localhost`.
 *
 * An http:// host must also be allowed in network_security_config.xml, or
 * Android blocks it before we ever see it. https needs nothing.
 */

/** Hosts that mean "this device" inside a WebView, and so can never reach the
 *  machine the API is running on. */
const LOCAL_API_HOST = /^(https?:\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?=[:/]|$)/i;

const resolveApiUrl = () => {
  const web = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  if (!isNativeApp()) return web;

  // A real host is reachable from the phone as-is. This test comes FIRST so a
  // forgotten VITE_NATIVE_API_URL cannot hijack a deployed build.
  if (!LOCAL_API_HOST.test(web)) return web;

  const native = import.meta.env.VITE_NATIVE_API_URL;
  if (native) return native;

  return web.replace(LOCAL_API_HOST, '$110.0.2.2');
};

// Trailing slash trimmed once, here, because every caller below appends a path
// that already starts with one — `VITE_API_URL=.../api/` was producing
// `/api//auth/login`. Express happened to route that anyway, so it went
// unnoticed until the native error message printed the URL in full.
const API_URL = resolveApiUrl().replace(/\/+$/, '');

/**
 * Message for a fetch that never reached a server (DNS, refused, blocked).
 *
 * The native build names the URL it actually tried, because there the address
 * is a build-time constant the user can't see: an unreachable dev machine and
 * an Android-blocked cleartext request look identical on screen otherwise, and
 * that ambiguity is what made this hard to diagnose the first time.
 */
const unreachableMessage = () =>
  isNativeApp()
    ? `Cannot reach the server at ${API_URL}. Check VITE_NATIVE_API_URL and that this host is allowed in network_security_config.xml.`
    : 'Cannot reach the server. Is the backend running?';

const TOKEN_KEY = 'taskpro_token';
// Separate key from TOKEN_KEY — a platform (Super Admin/Reseller) session and
// a normal client session must never collide/overwrite each other, since a
// browser could plausibly have both open (e.g. testing locally via ?portal=).
const PLATFORM_TOKEN_KEY = 'taskpro_platform_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const platformTokenStore = {
  get: () => localStorage.getItem(PLATFORM_TOKEN_KEY),
  set: (token) => localStorage.setItem(PLATFORM_TOKEN_KEY, token),
  clear: () => localStorage.removeItem(PLATFORM_TOKEN_KEY),
};

// Separate again from both TOKEN_KEY and PLATFORM_TOKEN_KEY — the Kamdhenu
// portal (`?portal=adminkamdhenu`) is a third, fully isolated session lane so
// all three can coexist in one browser.
const KAMDHENU_TOKEN_KEY = 'taskpro_kamdhenu_token';

export const kamdhenuTokenStore = {
  get: () => localStorage.getItem(KAMDHENU_TOKEN_KEY),
  set: (token) => localStorage.setItem(KAMDHENU_TOKEN_KEY, token),
  clear: () => localStorage.removeItem(KAMDHENU_TOKEN_KEY),
};


/**
 * Absolute URL for a server-rendered document (invoice/receipt), from the
 * API-relative path the backend returns.
 *
 * The backend deliberately sends a path, not a URL: it can't know whether it's
 * being reached on localhost or the deployed host, and it must never guess the
 * *frontend* address (which is what produced broken links before). `API_URL`
 * here is the single source of truth for where the API lives.
 */
export const documentHref = (path) => `${API_URL.replace(/\/$/, '')}${path}`;

/** Build a `?a=1&b=2` string from an object, skipping empty values. */
const qs = (params = {}) => {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') sp.append(k, v);
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
};

/**
 * Thin fetch wrapper. Attaches the JWT when present, parses JSON, and throws an
 * Error carrying the server message + field errors on non-2xx responses.
 */
async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    // The browser's own hostname — the API may live on a different host
    // entirely (VITE_API_URL), so this is how the backend knows which
    // reseller's custom domain (if any) a signup is happening on. See
    // organization.controller.js#create.
    'X-App-Host': window.location.hostname,
  };

  if (auth) {
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(unreachableMessage());
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.fields = data.errors;
    error.status = res.status;
    throw error;
  }

  return data;
}

/** Same shape as `request`, but authenticates with the platform token and
 *  never sends the normal user JWT — a fully separate credential lane. */
async function platformRequest(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = platformTokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_URL}/platform${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error(unreachableMessage());
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.fields = data.errors;
    error.status = res.status;
    throw error;
  }

  return data;
}

/** Same shape as `platformRequest`, but for the Kamdhenu portal's own
 *  credential lane — never sends the normal user or platform JWT. */
async function kamdhenuRequest(path, { method = 'GET', body, auth = true, signal } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = kamdhenuTokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${API_URL}/kamdhenu${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    // A superseded request (the caller aborted it because newer input arrived)
    // is not a failure — rethrow it as-is so callers can recognise it by
    // `name === 'AbortError'` and stay silent, instead of flashing the
    // "cannot reach the server" toast at someone who is simply typing.
    if (err?.name === 'AbortError') throw err;
    throw new Error(unreachableMessage());
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong');
    error.fields = data.errors;
    error.status = res.status;
    throw error;
  }

  return data;
}

/** Multipart POST on the kamdhenu lane — a photo plus plain fields in one
 *  request. `kamdhenuRequest` JSON-encodes, which a File cannot survive. */
async function kamdhenuMultipart(path, { photo, ...fields }) {
  const form = new FormData();
  if (photo) form.append('files', photo);
  Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, v));
  const headers = {};
  const token = kamdhenuTokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${API_URL}/kamdhenu${path}`, { method: 'POST', headers, body: form });
  } catch {
    throw new Error(unreachableMessage());
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.message || 'Request failed');
    error.status = res.status;
    error.fields = data.errors;
    throw error;
  }
  return data;
}

export const kamdhenuApi = {
  loginWithPassword: (email, password) =>
    kamdhenuRequest('/auth/login/password', { method: 'POST', body: { email, password }, auth: false }),
  requestOtp: (email) => kamdhenuRequest('/auth/login', { method: 'POST', body: { email }, auth: false }),
  verifyOtp: (email, code) =>
    kamdhenuRequest('/auth/verify', { method: 'POST', body: { email, code }, auth: false }),
  me: () => kamdhenuRequest('/auth/me'),

  // Worker (Supervisor/Painter) sign-in used by the MOBILE app: mobile + OTP.
  // A separate lane from the admin's email login above — see the backend's
  // kamdhenuAuth.service.js for why the two OTP purposes never cross.
  worker: {
    requestOtp: (mobile) =>
      kamdhenuRequest('/auth/worker/login', { method: 'POST', body: { mobile }, auth: false }),
    verifyOtp: (mobile, code) =>
      kamdhenuRequest('/auth/worker/verify', { method: 'POST', body: { mobile, code }, auth: false }),
  },

  // Equipment Progress — one row per physical unit (serial), derived from job
  // work units, so it always reflects current job work activity.
  equipmentProgress: (params, opts) => kamdhenuRequest(`/equipment-progress${qs(params)}`, opts),

  // ---- Kamdhenu Construction ERP (routes verified against
  // TaskProApi/src/routes/kamdhenu.routes.js) ----
  /*
   * The SECOND force-update lane — our own API, against the two constants in
   * `config/database.js`. Public (`auth: false`) because a build too old to
   * work is too old to sign in with, so the check must be answerable before
   * anybody has a token. See `native/updateConfig.js` for why both lanes exist.
   */
  app: {
    versionCheck: (payload) =>
      kamdhenuRequest('/app/version-check', { method: 'POST', body: payload, auth: false }),
  },
  sites: {
    list: (params, opts) => kamdhenuRequest(`/sites${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/sites${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/sites/${id}`),
    create: (payload) => kamdhenuRequest('/sites', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/sites/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/sites/${id}`, { method: 'DELETE' }),
  },
  equipment: {
    list: (params, opts) => kamdhenuRequest(`/equipment${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/equipment${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/equipment/${id}`),
    create: (payload) => kamdhenuRequest('/equipment', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/equipment/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/equipment/${id}`, { method: 'DELETE' }),
    // `rows` is one batch, not the whole file — the wizard slices client-side so
    // it can show progress between batches.
    importRows: (payload) => kamdhenuRequest('/equipment/import', { method: 'POST', body: payload }),
    bulkDelete: (payload) => kamdhenuRequest('/equipment/bulk-delete', { method: 'POST', body: payload }),
  },
  members: {
    list: (params, opts) => kamdhenuRequest(`/members${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/members${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/members/${id}`),
    create: (payload) => kamdhenuRequest('/members', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/members/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/members/${id}`, { method: 'DELETE' }),
    /**
     * A member's airside PERMIT HISTORY — one row per permit, not a field on
     * the member. Every call is scoped by the member id in the path, and the
     * server re-checks that a permit belongs to that member before touching it.
     */
    permits: {
      list: (id) => kamdhenuRequest(`/members/${id}/permits`),
      create: (id, payload) => kamdhenuRequest(`/members/${id}/permits`, { method: 'POST', body: payload }),
      update: (id, permitId, payload) =>
        kamdhenuRequest(`/members/${id}/permits/${permitId}`, { method: 'PUT', body: payload }),
      remove: (id, permitId) =>
        kamdhenuRequest(`/members/${id}/permits/${permitId}`, { method: 'DELETE' }),
    },
  },
  materials: {
    list: (params, opts) => kamdhenuRequest(`/materials${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/materials${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/materials/${id}`),
    create: (payload) => kamdhenuRequest('/materials', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/materials/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/materials/${id}`, { method: 'DELETE' }),
    importRows: (payload) => kamdhenuRequest('/materials/import', { method: 'POST', body: payload }),
    bulkDelete: (payload) => kamdhenuRequest('/materials/bulk-delete', { method: 'POST', body: payload }),
  },
  categories: {
    list: () => kamdhenuRequest('/material-categories'),
    create: (payload) => kamdhenuRequest('/material-categories', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/material-categories/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/material-categories/${id}`, { method: 'DELETE' }),
  },
  purchaseOrders: {
    list: (params, opts) => kamdhenuRequest(`/purchase-orders${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/purchase-orders${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/purchase-orders/${id}`),
    create: (payload) => kamdhenuRequest('/purchase-orders', { method: 'POST', body: payload }),
    // Import posts GROUPS, not rows: a work order is a header plus N lines, so
    // the sheet's rows are grouped by their Work Order Ref before being sent.
    importGroups: (payload) => kamdhenuRequest('/purchase-orders/import', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/purchase-orders/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/purchase-orders/${id}`, { method: 'DELETE' }),
  },
  materialIn: {
    list: (params, opts) => kamdhenuRequest(`/material-in${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/material-in${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/material-in/${id}`),
    create: (payload) => kamdhenuRequest('/material-in', { method: 'POST', body: payload }),
    // Import posts GROUPS, not rows — a voucher is a header plus N material
    // lines, so the sheet's rows are folded by their Voucher Ref first. Same
    // shape as the work-order importer, and for the same reason.
    importGroups: (payload) => kamdhenuRequest('/material-in/import', { method: 'POST', body: payload }),
    bulkDelete: (payload) => kamdhenuRequest('/material-in/bulk-delete', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/material-in/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/material-in/${id}`, { method: 'DELETE' }),
  },
  materialOut: {
    list: (params, opts) => kamdhenuRequest(`/material-out${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/material-out${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/material-out/${id}`),
    create: (payload) => kamdhenuRequest('/material-out', { method: 'POST', body: payload }),
    // Grouped, same as material IN above.
    importGroups: (payload) => kamdhenuRequest('/material-out/import', { method: 'POST', body: payload }),
    bulkDelete: (payload) => kamdhenuRequest('/material-out/bulk-delete', { method: 'POST', body: payload }),
    update: (id, payload) => kamdhenuRequest(`/material-out/${id}`, { method: 'PUT', body: payload }),
    remove: (id) => kamdhenuRequest(`/material-out/${id}`, { method: 'DELETE' }),
  },
  jobWorks: {
    list: (params, opts) => kamdhenuRequest(`/job-works${qs(params)}`, opts),
    listAll: (params, opts) => kamdhenuRequest(`/job-works${qs({ ...params, all: 1 })}`, opts),
    get: (id) => kamdhenuRequest(`/job-works/${id}`),
    create: (payload) => kamdhenuRequest('/job-works', { method: 'POST', body: payload }),
    // v3 lifecycle: each unit's after picture completes THAT unit; the job
    // work flips to DONE once every unit is done (no general PUT).
    // `extra` carries the optional approver capture ({approverImageUrl,
    // approverName}); omitted by any caller that doesn't collect one.
    uploadUnitAfter: (id, unitId, afterImageUrl, extra = {}) =>
      kamdhenuRequest(`/job-works/${id}/units/${unitId}/after`, {
        method: 'PATCH',
        body: { afterImageUrl, ...extra },
      }),
    remove: (id) => kamdhenuRequest(`/job-works/${id}`, { method: 'DELETE' }),
  },
  /** Multipart, so it bypasses `kamdhenuRequest`'s JSON wrapper — same shape as
   *  `uploadsApi.upload` / `platformApi.upload` but on the kamdhenu lane. */
  async upload(files) {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const headers = {};
    const token = kamdhenuTokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${API_URL}/kamdhenu/uploads`, { method: 'POST', headers, body: form });
    } catch {
      throw new Error(unreachableMessage());
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.message || 'Upload failed');
      error.status = res.status;
      throw error;
    }
    return data;
  },
  /**
   * Attendance.
   *
   * `mark` and `registerFace` are MULTIPART, not JSON: the captured photo goes
   * up with the punch in one request, so a verified face and the record it
   * authorised can never be split across two calls. Everything else is a plain
   * page bundle — one request per screen.
   */
  attendance: {
    today: (params, opts) => kamdhenuRequest(`/attendance/today${qs(params)}`, opts),
    daily: (params, opts) => kamdhenuRequest(`/attendance/daily${qs(params)}`, opts),
    monthly: (params, opts) => kamdhenuRequest(`/attendance/monthly${qs(params)}`, opts),
    // The whole-team matrix — a different shape from `monthly`, which is one
    // worker's month in full detail.
    monthlyMatrix: (params, opts) => kamdhenuRequest(`/attendance/monthly-matrix${qs(params)}`, opts),
    faces: (params, opts) => kamdhenuRequest(`/attendance/faces${qs(params)}`, opts),
    // Coordinates → street address, resolved by the SAME geocoder the punch
    // uses, so the address stamped into the photo is the one that ends up in
    // the record. A read only; the punch still ignores any address it is sent.
    geocode: (params, opts) => kamdhenuRequest(`/attendance/geocode${qs(params)}`, opts),
    removeFace: (userId) => kamdhenuRequest(`/attendance/faces/${userId}`, { method: 'DELETE' }),
    mark: (payload) => kamdhenuMultipart('/attendance/mark', payload),
    // The kiosk scan. Sends a face, a position and the photo — no userId and no
    // direction: the server identifies the member and reads today's row to
    // decide IN or OUT, so neither can be asserted by the device.
    punch: (payload) => kamdhenuMultipart('/attendance/punch', payload),
    registerFace: (payload) => kamdhenuMultipart('/attendance/faces', payload),
  },
  stock: (params, opts) => kamdhenuRequest(`/stock${qs(params)}`, opts),
  dashboard: () => kamdhenuRequest('/dashboard'),
  report: (type, params) => kamdhenuRequest(`/reports/${type}${qs(params)}`),
  settings: () => kamdhenuRequest('/settings'),
  updateSettings: (patch) => kamdhenuRequest('/settings', { method: 'PATCH', body: patch }),
};

// ---- Auth (public) ----
export const authApi = {
  // Mobile step 1 — resolve a company code to its tenant before any login.
  // Encoded because the user types it freely; the server normalises it anyway.
  signup: (payload) => request('/auth/signup', { method: 'POST', body: payload, auth: false }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload, auth: false }),
  loginWithPassword: (payload) => request('/auth/login/password', { method: 'POST', body: payload, auth: false }),
  verify: (payload) => request('/auth/verify', { method: 'POST', body: payload, auth: false }),
  resend: (payload) => request('/auth/resend', { method: 'POST', body: payload, auth: false }),
  requestPasswordChange: () => request('/auth/password/change/request', { method: 'POST' }),
  confirmPasswordChange: (payload) => request('/auth/password/change/confirm', { method: 'POST', body: payload }),
};

// ---- Users ----
export const usersApi = {
  me: () => request('/users/me'),
  updateMe: (payload) => request('/users/me', { method: 'PATCH', body: payload }),
};

// ---- Organizations ----
export const organizationsApi = {
  list: () => request('/organizations'),
  create: (payload) => request('/organizations', { method: 'POST', body: payload }),
  checkName: (name) => request(`/organizations/check-name?name=${encodeURIComponent(name)}`),
  get: (orgId) => request(`/organizations/${orgId}`),
  update: (orgId, payload) => request(`/organizations/${orgId}`, { method: 'PATCH', body: payload }),
  remove: (orgId, confirmName) => request(`/organizations/${orgId}`, { method: 'DELETE', body: { confirmName } }),
  leave: (orgId, confirmName, newOwnerUserId) =>
    request(`/organizations/${orgId}/leave`, { method: 'POST', body: { confirmName, newOwnerUserId } }),
  dashboard: (orgId, params) => request(`/organizations/${orgId}/dashboard${qs(params)}`),
  members: (orgId, params) => request(`/organizations/${orgId}/members${qs(params)}`),
  memberProfile: (orgId, userId) => request(`/organizations/${orgId}/members/${userId}`),
  myTasks: (orgId, params) => request(`/organizations/${orgId}/my-tasks${qs(params)}`),
  activities: (orgId, params) => request(`/organizations/${orgId}/activities${qs(params)}`),
  reports: (orgId, params) => request(`/organizations/${orgId}/reports${qs(params)}`),
  storageReport: (orgId) => request(`/organizations/${orgId}/storage`),
  // Plans & billing — admin/owner only (requireOrgAdmin server-side).
  billing: (orgId) => request(`/organizations/${orgId}/billing`),
  billingPlans: (orgId) => request(`/organizations/${orgId}/billing/plans`),
  updateBillingDetails: (orgId, payload) =>
    request(`/organizations/${orgId}/billing/details`, { method: 'PATCH', body: payload }),
  changePlan: (orgId, planId) => request(`/organizations/${orgId}/billing/plan`, { method: 'POST', body: { planId } }),
  cancelPlan: (orgId) => request(`/organizations/${orgId}/billing/cancel`, { method: 'POST' }),
  topup: (orgId, tasks) => request(`/organizations/${orgId}/billing/topup`, { method: 'POST', body: { tasks } }),
  // Razorpay: open an order, then settle it. The server prices the order and
  // verifies the signature — neither amount nor success is trusted from here.
  // Read-only pricing for the confirm dialog — writes nothing, so an abandoned
  // dialog doesn't leave a "not completed" payment behind.
  quote: (orgId, payload) => request(`/organizations/${orgId}/billing/quote`, { method: 'POST', body: payload }),
  checkout: (orgId, payload) => request(`/organizations/${orgId}/billing/checkout`, { method: 'POST', body: payload }),
  verifyPayment: (orgId, payload) =>
    request(`/organizations/${orgId}/billing/verify`, { method: 'POST', body: payload }),
  // The replacement autopay mandate of a scheduled downgrade — future-dated, so
  // authorising it charges nothing today.
  setupMandate: (orgId) => request(`/organizations/${orgId}/billing/mandate/setup`, { method: 'POST' }),
  confirmMandate: (orgId, payload) =>
    request(`/organizations/${orgId}/billing/mandate/confirm`, { method: 'POST', body: payload }),
  changeRole: (orgId, userId, role) =>
    request(`/organizations/${orgId}/members/${userId}/role`, { method: 'PATCH', body: { role } }),
  removeMember: (orgId, userId) =>
    request(`/organizations/${orgId}/members/${userId}`, { method: 'DELETE' }),
  invite: (orgId, payload) =>
    request(`/organizations/${orgId}/invitations`, { method: 'POST', body: payload }),
  listInvitations: (orgId) => request(`/organizations/${orgId}/invitations`),
  cancelInvitation: (orgId, invitationId) =>
    request(`/organizations/${orgId}/invitations/${invitationId}`, { method: 'DELETE' }),
  // Chats tab — WhatsApp-style inbox of the caller's own groups
  chats: (orgId) => request(`/organizations/${orgId}/chats`),
  // Search + join requests
  search: (q) => request(`/organizations/search${qs({ q })}`),
  requestToJoin: (orgId) => request(`/organizations/${orgId}/join-requests`, { method: 'POST' }),
  listJoinRequests: (orgId) => request(`/organizations/${orgId}/join-requests`),
  approveJoinRequest: (orgId, requestId) =>
    request(`/organizations/${orgId}/join-requests/${requestId}/approve`, { method: 'POST' }),
  declineJoinRequest: (orgId, requestId) =>
    request(`/organizations/${orgId}/join-requests/${requestId}/decline`, { method: 'POST' }),
};

// ---- Projects ----
export const projectsApi = {
  list: (orgId, params) => request(`/organizations/${orgId}/projects${qs(params)}`),
  // `all=1` returns every project unpaginated — used by the task form dropdowns.
  listAll: (orgId) => request(`/organizations/${orgId}/projects${qs({ all: 1 })}`),
  get: (orgId, projectId) => request(`/organizations/${orgId}/projects/${projectId}`),
  create: (orgId, payload) => request(`/organizations/${orgId}/projects`, { method: 'POST', body: payload }),
  update: (orgId, projectId, payload) =>
    request(`/organizations/${orgId}/projects/${projectId}`, { method: 'PATCH', body: payload }),
  remove: (orgId, projectId, confirmName) =>
    request(`/organizations/${orgId}/projects/${projectId}`, { method: 'DELETE', body: { confirmName } }),
};

// ---- Clients ----
export const clientsApi = {
  list: (orgId, params) => request(`/organizations/${orgId}/clients${qs(params)}`),
  // `all=1` returns every client unpaginated — used by the task form dropdowns.
  listAll: (orgId) => request(`/organizations/${orgId}/clients${qs({ all: 1 })}`),
  get: (orgId, clientId) => request(`/organizations/${orgId}/clients/${clientId}`),
  create: (orgId, payload) => request(`/organizations/${orgId}/clients`, { method: 'POST', body: payload }),
  update: (orgId, clientId, payload) =>
    request(`/organizations/${orgId}/clients/${clientId}`, { method: 'PATCH', body: payload }),
  remove: (orgId, clientId, confirmName) =>
    request(`/organizations/${orgId}/clients/${clientId}`, { method: 'DELETE', body: { confirmName } }),
};

// ---- Invitations (invitee side) ----
export const invitationsApi = {
  mine: () => request('/invitations'),
  accept: (id) => request(`/invitations/${id}/accept`, { method: 'POST' }),
  decline: (id) => request(`/invitations/${id}/decline`, { method: 'POST' }),
  declineByToken: (token) =>
    request(`/invitations/public/${token}/decline`, { method: 'POST', auth: false }),
  statusByToken: (token) => request(`/invitations/public/${token}`, { auth: false }),
};

// ---- Join requests (admin side, for the bell) ----
export const joinRequestsApi = {
  incoming: () => request('/join-requests/incoming'),
  approve: (id) => request(`/join-requests/${id}/approve`, { method: 'POST' }),
  decline: (id) => request(`/join-requests/${id}/decline`, { method: 'POST' }),
};

// ---- Notifications ----
export const notificationsApi = {
  list: () => request('/notifications'),
  markRead: (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: () => request('/notifications/read-all', { method: 'POST' }),
};

// ---- Groups / channels + chat ----
export const groupsApi = {
  listForOrg: (orgId, params) => request(`/organizations/${orgId}/groups${qs(params)}`),
  create: (orgId, payload) => request(`/organizations/${orgId}/groups`, { method: 'POST', body: payload }),
  get: (groupId) => request(`/groups/${groupId}`),
  update: (groupId, payload) => request(`/groups/${groupId}`, { method: 'PATCH', body: payload }),
  remove: (groupId, confirmName) => request(`/groups/${groupId}`, { method: 'DELETE', body: { confirmName } }),
  addMember: (groupId, userId) =>
    request(`/groups/${groupId}/members`, { method: 'POST', body: { userId } }),
  removeMember: (groupId, userId) =>
    request(`/groups/${groupId}/members/${userId}`, { method: 'DELETE' }),
  messages: (groupId, cursor) =>
    request(`/groups/${groupId}/messages${cursor ? `?cursor=${cursor}` : ''}`),
  markRead: (groupId) => request(`/groups/${groupId}/read`, { method: 'POST' }),
  sendMessage: (groupId, content, attachments) =>
    request(`/groups/${groupId}/messages`, { method: 'POST', body: { content, attachments } }),
  react: (groupId, messageId, emoji) =>
    request(`/groups/${groupId}/messages/${messageId}/reactions`, { method: 'POST', body: { emoji } }),
  editMessage: (groupId, messageId, content) =>
    request(`/groups/${groupId}/messages/${messageId}`, { method: 'PATCH', body: { content } }),
  /** "Delete for me" — hides it from this user only. */
  hideMessage: (groupId, messageId) =>
    request(`/groups/${groupId}/messages/${messageId}/hide`, { method: 'POST' }),
  /** "Delete for everyone" — the hard delete. */
  deleteMessage: (groupId, messageId) =>
    request(`/groups/${groupId}/messages/${messageId}`, { method: 'DELETE' }),
  tasks: (groupId, params) => request(`/groups/${groupId}/tasks${qs(params)}`),
  createTask: (groupId, payload) =>
    request(`/groups/${groupId}/tasks`, { method: 'POST', body: payload }),
};

// ---- Uploads (bulk images/videos/docs -> Azure Blob Storage URLs) ----
export const uploadsApi = {
  /** `files`: File[]. Multipart, so it bypasses the JSON `request()` wrapper. */
  async upload(files) {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const headers = {};
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${API_URL}/uploads`, { method: 'POST', headers, body: form });
    } catch {
      throw new Error(unreachableMessage());
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.message || 'Upload failed');
      error.status = res.status;
      throw error;
    }
    return data;
  },
};

// ---- Tasks ----
export const tasksApi = {
  listForOrg: (orgId, params) => request(`/organizations/${orgId}/tasks${qs(params)}`),
  get: (taskId) => request(`/tasks/${taskId}`),
  update: (taskId, payload) => request(`/tasks/${taskId}`, { method: 'PATCH', body: payload }),
  remove: (taskId) => request(`/tasks/${taskId}`, { method: 'DELETE' }),
  // Per-task timeline: history entries + user-authored messages.
  activities: (taskId) => request(`/tasks/${taskId}/activities`),
  addMessage: (taskId, message) =>
    request(`/tasks/${taskId}/activities`, { method: 'POST', body: { message } }),
  // Attachments — add is open to any group member, remove is creator/admin only.
  addAttachments: (taskId, attachments) =>
    request(`/tasks/${taskId}/attachments`, { method: 'POST', body: { attachments } }),
  removeAttachment: (taskId, attachmentId) =>
    request(`/tasks/${taskId}/attachments/${attachmentId}`, { method: 'DELETE' }),
};

// ---- Stickers (image editor's online sticker search, proxied via our API) ----
export const stickersApi = {
  search: (q) => request(`/stickers/search${qs({ q })}`),
  /**
   * Fetches a proxied sticker and returns it as a data URL.
   *
   * Not just `<img src={path}>`: the proxy endpoint requires auth and an
   * `<img>` can't carry an Authorization header. Fetching it here also means
   * fabric composites an inline data URL, so the editor's canvas stays
   * same-origin and can always be exported.
   */
  async imageDataUrl(path) {
    const headers = {};
    const token = tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_URL}${path}`, { headers });
    if (!res.ok) throw new Error('Could not load that sticker');
    const blob = await res.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  },
};

// ---- Platform (Super Admin / Reseller) ----
export const platformApi = {
  loginWithPassword: (email, password) =>
    platformRequest('/auth/login/password', { method: 'POST', body: { email, password }, auth: false }),
  requestOtp: (email) => platformRequest('/auth/login', { method: 'POST', body: { email }, auth: false }),
  verifyOtp: (email, code) =>
    platformRequest('/auth/verify', { method: 'POST', body: { email, code }, auth: false }),
  resellers: {
    list: () => platformRequest('/resellers'),
    create: (payload) => platformRequest('/resellers', { method: 'POST', body: payload }),
    get: (id) => platformRequest(`/resellers/${id}`),
    update: (id, payload) => platformRequest(`/resellers/${id}`, { method: 'PATCH', body: payload }),
    remove: (id) => platformRequest(`/resellers/${id}`, { method: 'DELETE' }),
  },
  domains: {
    list: () => platformRequest('/domains'),
    create: (payload) => platformRequest('/domains', { method: 'POST', body: payload }),
    get: (id) => platformRequest(`/domains/${id}`),
    update: (id, payload) => platformRequest(`/domains/${id}`, { method: 'PATCH', body: payload }),
    checkDns: (id) => platformRequest(`/domains/${id}/check-dns`, { method: 'POST' }),
    activateSsl: (id) => platformRequest(`/domains/${id}/activate-ssl`, { method: 'POST' }),
    remove: (id) => platformRequest(`/domains/${id}`, { method: 'DELETE' }),
  },
  clients: {
    list: (params) => platformRequest(`/clients${qs(params)}`),
    stats: () => platformRequest('/clients/stats'),
    create: (payload) => platformRequest('/clients', { method: 'POST', body: payload }),
  },
  members: {
    list: (params) => platformRequest(`/members${qs(params)}`),
  },
  navCounts: () => platformRequest('/nav-counts'),
  // The signed-in account's own record — always scoped server-side to the
  // caller, never by id.
  profile: {
    get: () => platformRequest('/profile'),
    update: (payload) => platformRequest('/profile', { method: 'PATCH', body: payload }),
  },
  projections: { get: (params) => platformRequest(`/projections${qs(params)}`) },
  // Manage Mandates — reseller-only, always scoped server-side to the caller's
  // own reseller (the id comes from the token, never from these params).
  mandates: {
    list: (params) => platformRequest(`/mandates${qs(params)}`),
    cancel: (id) => platformRequest(`/mandates/${id}/cancel`, { method: 'POST' }),
  },
  transactions: {
    list: (params) => platformRequest(`/transactions${qs(params)}`),
  },
  invoices: { list: (params) => platformRequest(`/invoices${qs(params)}`) },
  receipts: { list: (params) => platformRequest(`/receipts${qs(params)}`) },
  gateway: {
    get: () => platformRequest('/payment-gateway'),
    update: (payload) => platformRequest('/payment-gateway', { method: 'PATCH', body: payload }),
  },
  signup: (payload) => platformRequest('/auth/signup', { method: 'POST', body: payload, auth: false }),
  verifySignup: (email, code) =>
    platformRequest('/auth/verify-signup', { method: 'POST', body: { email, code }, auth: false }),
  onboarding: (payload) => platformRequest('/onboarding', { method: 'POST', body: payload }),
  // Global (platform) plans — the set a reseller is subscribed to. Readable by
  // either role; distinct from `plans.list()`, which returns whichever set the
  // caller *owns*.
  globalPlans: () => platformRequest('/global-plans'),
  plans: {
    list: () => platformRequest('/plans'),
    create: (payload) => platformRequest('/plans', { method: 'POST', body: payload }),
    update: (id, payload) => platformRequest(`/plans/${id}`, { method: 'PATCH', body: payload }),
    duplicate: (id) => platformRequest(`/plans/${id}/duplicate`, { method: 'POST' }),
    remove: (id) => platformRequest(`/plans/${id}`, { method: 'DELETE' }),
  },
  /** Multipart, so it bypasses `platformRequest`'s JSON wrapper — same shape as
   *  `uploadsApi.upload` but on the platform credential lane. */
  async upload(files) {
    const form = new FormData();
    files.forEach((f) => form.append('files', f));
    const headers = {};
    const token = platformTokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;

    let res;
    try {
      res = await fetch(`${API_URL}/platform/uploads`, { method: 'POST', headers, body: form });
    } catch {
      throw new Error(unreachableMessage());
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const error = new Error(data.message || 'Upload failed');
      error.status = res.status;
      throw error;
    }
    return data;
  },
};
