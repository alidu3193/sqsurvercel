// Synthese Qualite - Worker API (Cloudflare Workers + D1 + Assets)
//
// Ce fichier a ete reconstruit a partir de la version deployee (version 12,
// deployee le 2026-12-08). Le bundle d'origine etait deja passe par esbuild
// sans minification : les noms de fonctions et de constantes sont ceux du
// code source, seuls les helpers internes d'esbuild ont ete normalises.

var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

var RATE_WINDOW_MS = 15 * 60 * 1e3;
var MAX_PIN_ATTEMPTS = 5;
var MAX_LOGIN_ATTEMPTS = 5;
var SESSION_TTL_MS = 8 * 60 * 60 * 1e3;
var RECOVERY_GRANT_TTL_MS = 10 * 60 * 1e3;
var PASSWORD_ITERATIONS = 1e5;
var SESSION_COOKIE = "__Host-sq_session";
var RECOVERY_COOKIE = "__Host-sq_recovery";
var VALID_PAGES = /* @__PURE__ */ new Set([
  "triret",
  "rebut",
  "faux",
  "logi",
  "dash",
  "dashm",
  "mois",
  "ref"
]);
var VALID_PERMISSIONS = /* @__PURE__ */ new Set(["deleteRows", "deleteLogiBox", "exportData", "editValidatedRows", "transferStock", "createOperators", "viewAllOperators"]);
var LEGACY_PERMISSION_KEYS = {
  rebutDelete: "deleteRows",
  sharedExport: "exportData",
  validatedEdit: "editValidatedRows",
  logisticsTransfer: "transferStock"
};
function normalizePermissionKey(key) {
  return LEGACY_PERMISSION_KEYS[key] || key;
}
function isManagerRole(role) {
  return role === "manager" || role === "master";
}
function apiRole(role) {
  return role === "master" ? "master" : isManagerRole(role) ? "manager" : "operator";
}
var EFFECTIVE_ROLE_SQL = `CASE
  WHEN u.role = 'master' AND EXISTS (
    SELECT 1 FROM account_config c WHERE c.key = 'master_initialized' AND c.value = u.id
  ) THEN 'master'
  WHEN u.role = 'master' OR ma.user_id IS NOT NULL THEN 'manager'
  ELSE 'operator'
END`;
var JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "permissions-policy": "camera=(self), microphone=(), geolocation=(), payment=()",
  "cross-origin-opener-policy": "same-origin"
};
function jsonResponse(body, status = 200, extraHeaders = {}) {
  const headers = new Headers(JSON_HEADERS);
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (key.toLowerCase() === "set-cookie" && Array.isArray(value)) {
      for (const cookie of value) headers.append(key, cookie);
    } else {
      headers.set(key, value);
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}
function constantTimeEqual(candidate, expected) {
  if (candidate.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= candidate.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}
function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
function bytesToBase64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}
function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}
function randomToken() {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
}
async function passwordHash(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" },
    key,
    256
  );
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(derived))}`;
}
async function verifyPassword(password, storedHash) {
  const [algorithm, iterationsValue, saltValue, expectedValue] = String(storedHash || "").split("$");
  const iterations = Number(iterationsValue);
  if (algorithm !== "pbkdf2-sha256" || !Number.isSafeInteger(iterations) || ![1e5, 6e5].includes(iterations)) {
    return false;
  }
  let salt;
  let expected;
  try {
    salt = base64ToBytes(saltValue);
    expected = base64ToBytes(expectedValue);
  } catch (error) {
    return false;
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const actual = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    key,
    expected.length * 8
  ));
  if (actual.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= actual[i] ^ expected[i];
  return mismatch === 0;
}
function secureCookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
function cookieValue(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : "";
}
function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  return origin === new URL(request.url).origin && (!fetchSite || fetchSite === "same-origin");
}
async function readJson(request, maxBytes = 16 * 1024) {
  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") return { error: jsonResponse({ error: "JSON body required." }, 400) };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > maxBytes) return { error: jsonResponse({ error: "Request body too large." }, 413) };
  try {
    return { body: JSON.parse(raw) };
  } catch (error) {
    return { error: jsonResponse({ error: "Invalid JSON body." }, 400) };
  }
}
async function clientKey(request, scope) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  return sha256(`${ip}|${scope}`);
}
async function getSession(request, env) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, u.id, u.login, u.display_name, ${EFFECTIVE_ROLE_SQL} AS role, u.active
     FROM app_sessions s JOIN users u ON u.id = s.user_id
     LEFT JOIN manager_accounts ma ON ma.user_id = u.id
     WHERE s.token_hash = ? AND s.revoked_at IS NULL AND s.expires_at > ? AND u.active = 1 AND u.deleted_at IS NULL`
  ).bind(tokenHash, now).first();
  if (!row) return null;
  const permissions = await env.DB.prepare(
    "SELECT permission, allowed FROM user_permissions WHERE user_id = ?"
  ).bind(row.id).all();
  const permissionRows = permissions.results || [];
  const allowed = new Map(permissionRows.map((item) => [normalizePermissionKey(item.permission), Number(item.allowed) === 1]));
  const legacyManagerDefaults = row.role === "manager" && permissionRows.length === 0;
  const pages = row.role === "master" || legacyManagerDefaults ? [...VALID_PAGES] : [...VALID_PAGES].filter((page) => allowed.get(`page:${page}`) === true);
  const grants = {};
  for (const permission of VALID_PERMISSIONS) grants[permission] = row.role === "master" || legacyManagerDefaults && permission !== "viewAllOperators" || allowed.get(permission) === true;
  return {
    sessionId: row.session_id,
    userId: row.id,
    id: row.login,
    name: row.display_name || "",
    role: apiRole(row.role),
    active: Number(row.active) === 1,
    pages,
    permissions: grants
  };
}
function publicUser(user) {
  return {
    id: user.login,
    name: user.display_name || "",
    role: apiRole(user.role),
    active: Number(user.active) === 1,
    created: user.created_at
  };
}
async function audit(env, actor, action, resource, resourceId, outcome, metadata = {}) {
  await env.DB.prepare(
    `INSERT INTO audit_log
      (id, actor_user_id, actor_label, action, resource, resource_id, outcome, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    crypto.randomUUID(),
    actor ? actor.userId : null,
    actor ? actor.id : "non connect\xE9",
    action.slice(0, 80),
    resource.slice(0, 80),
    resourceId ? String(resourceId).slice(0, 120) : null,
    outcome.slice(0, 24),
    JSON.stringify(metadata).slice(0, 2e3),
    new Date().toISOString()
  ).run();
}
async function auditSessionEvent(env, actor, action, target, detail, metadata = {}) {
  await audit(env, actor, action, "session", target.login, "success", {
    detail,
    targetUserId: target.id,
    targetLogin: target.login,
    targetRole: target.role,
    actorUserId: actor ? actor.userId : null,
    actorLogin: actor ? actor.id : "non connect\xE9",
    ...metadata
  });
}
async function getRecoveryGrant(request, env) {
  const token = cookieValue(request, RECOVERY_COOKIE);
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  return env.DB.prepare(
    "SELECT token_hash FROM recovery_grants WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?"
  ).bind(tokenHash, Date.now()).first();
}
async function createSession(env, userId) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const sessionId = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO app_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
  ).bind(sessionId, userId, await sha256(token), expiresAt).run();
  return { token, sessionId, expiresAt };
}
async function loadProfile(env, userId) {
  const user = await env.DB.prepare(
    `SELECT u.id, u.login, u.display_name, ${EFFECTIVE_ROLE_SQL} AS role, u.active
     FROM users u LEFT JOIN manager_accounts ma ON ma.user_id = u.id
     WHERE u.id = ? AND u.active = 1 AND u.deleted_at IS NULL`
  ).bind(userId).first();
  if (!user) return null;
  const values = await env.DB.prepare(
    "SELECT permission, allowed FROM user_permissions WHERE user_id = ?"
  ).bind(userId).all();
  const permissionRows = values.results || [];
  const permissions = new Map(permissionRows.map((row) => [normalizePermissionKey(row.permission), Number(row.allowed) === 1]));
  const legacyManagerDefaults = user.role === "manager" && permissionRows.length === 0;
  return {
    id: user.login,
    name: user.display_name || "",
    role: apiRole(user.role),
    active: Number(user.active) === 1,
    pages: user.role === "master" || legacyManagerDefaults ? [...VALID_PAGES] : [...VALID_PAGES].filter((page) => permissions.get(`page:${page}`) === true),
    permissions: Object.fromEntries([...VALID_PERMISSIONS].map((key) => [key, user.role === "master" || legacyManagerDefaults && key !== "viewAllOperators" || permissions.get(key) === true]))
  };
}
function validateLogin(login2) {
  return typeof login2 === "string" && /^[A-Za-z0-9._-]{3,20}$/.test(login2);
}
function validatePassword(password) {
  return typeof password === "string" && password.length >= 12 && password.length <= 256;
}
function validatePages(pages) {
  return Array.isArray(pages) && new Set(pages).size === pages.length && pages.every((page) => typeof page === "string" && VALID_PAGES.has(page));
}
function validatePermissions(permissions) {
  return permissions && typeof permissions === "object" && !Array.isArray(permissions) && Object.entries(permissions).every(([key, value]) => VALID_PERMISSIONS.has(key) && typeof value === "boolean");
}
async function recordAttempt(db, table, key, now, limit) {
  if (table !== "recovery_pin_attempts" && table !== "auth_login_attempts") throw new Error("Unsupported attempt table.");
  await db.prepare(
    `INSERT INTO ${table} (client_key, attempts, window_started_at, blocked_until)
     VALUES (?, 1, ?, NULL)
     ON CONFLICT(client_key) DO UPDATE SET
       attempts = CASE WHEN excluded.window_started_at - ${table}.window_started_at < ?
         THEN ${table}.attempts + 1 ELSE 1 END,
       window_started_at = CASE WHEN excluded.window_started_at - ${table}.window_started_at < ?
         THEN ${table}.window_started_at ELSE excluded.window_started_at END,
       blocked_until = CASE WHEN
         (CASE WHEN excluded.window_started_at - ${table}.window_started_at < ?
           THEN ${table}.attempts + 1 ELSE 1 END) >= ?
         THEN excluded.window_started_at + ? ELSE NULL END`
  ).bind(key, now, RATE_WINDOW_MS, RATE_WINDOW_MS, RATE_WINDOW_MS, limit, RATE_WINDOW_MS).run();
  const updated = await db.prepare(
    `SELECT blocked_until FROM ${table} WHERE client_key = ?`
  ).bind(key).first();
  return updated && Number(updated.blocked_until) > now ? Number(updated.blocked_until) : null;
}
async function verifyRecoveryPin(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  if (!env.DB || !/^\d{6}$/.test(env.MASTER_RECOVERY_PIN || "")) {
    return jsonResponse({ error: "Recovery is not configured." }, 503);
  }
  const parsed = await readJson(request, 1024);
  if (parsed.error) return parsed.error;
  const { pin } = parsed.body || {};
  if (typeof pin !== "string" || !/^\d{6}$/.test(pin)) return jsonResponse({ error: "A six-digit PIN is required." }, 400);
  try {
    const key = await clientKey(request, "recovery");
    const now = Date.now();
    const attempt = await env.DB.prepare(
      "SELECT attempts, window_started_at, blocked_until FROM recovery_pin_attempts WHERE client_key = ?"
    ).bind(key).first();
    if (attempt && Number(attempt.blocked_until) > now) return jsonResponse({ error: "Too many attempts." }, 429);
    if (!constantTimeEqual(pin, env.MASTER_RECOVERY_PIN)) {
      const blockedUntil = await recordAttempt(env.DB, "recovery_pin_attempts", key, now, MAX_PIN_ATTEMPTS);
      await audit(env, null, "recovery.verify", "account", null, "denied", { reason: "invalid_pin" });
      return jsonResponse({ error: "Invalid PIN." }, blockedUntil ? 429 : 401);
    }
    const grant = randomToken();
    const grantHash = await sha256(grant);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM recovery_pin_attempts WHERE client_key = ?").bind(key),
      env.DB.prepare("DELETE FROM recovery_grants WHERE expires_at <= ? OR used_at IS NOT NULL").bind(now),
      env.DB.prepare("INSERT INTO recovery_grants (token_hash, created_at, expires_at) VALUES (?, ?, ?)").bind(grantHash, now, now + RECOVERY_GRANT_TTL_MS),
      env.DB.prepare(
        `INSERT INTO audit_log (id, actor_user_id, actor_label, action, resource, outcome, metadata_json)
         VALUES (?, NULL, 'non connect\xE9', 'recovery.verify', 'account', 'authorized', ?)`
      ).bind(crypto.randomUUID(), JSON.stringify({ result: "pin_valid" }))
    ]);
    return jsonResponse(
      { ok: true },
      200,
      { "set-cookie": secureCookie(RECOVERY_COOKIE, grant, Math.floor(RECOVERY_GRANT_TTL_MS / 1e3)) }
    );
  } catch (error) {
    console.error("Recovery PIN verification failed.", error);
    return jsonResponse({ error: "Recovery verification unavailable." }, 503);
  }
}
async function bootstrapManager(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const body = parsed.body || {};
  const login2 = String(body.login || "").trim();
  const displayName = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  if (!validateLogin(login2) || !validatePassword(body.password)) {
    return jsonResponse({ error: "Use a valid login and a passcode of at least 12 characters." }, 400);
  }
  try {
    const grant = await getRecoveryGrant(request, env);
    const initialized = await env.DB.prepare(
      "SELECT value FROM account_config WHERE key = 'master_initialized'"
    ).first();
    const userId = crypto.randomUUID();
    const hash = await passwordHash(body.password);
    if (initialized && !grant) return jsonResponse({ error: "A manager account already exists." }, 409);
    if (grant) {
      const consumed = await env.DB.prepare(
        "UPDATE recovery_grants SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?"
      ).bind(Date.now(), grant.token_hash, Date.now()).run();
      if (Number(consumed.meta && consumed.meta.changes) !== 1) {
        return jsonResponse({ error: "Recovery grant has expired or was already used." }, 409);
      }
      const existingManager = await env.DB.prepare(
        `SELECT u.id FROM users u
         LEFT JOIN manager_accounts ma ON ma.user_id = u.id
         WHERE u.deleted_at IS NULL
           AND (ma.user_id IS NOT NULL OR (
             u.role = 'master'
             AND NOT EXISTS (
               SELECT 1 FROM account_config c
               WHERE c.key = 'master_initialized' AND c.value = u.id
             )
           ))
         ORDER BY u.created_at LIMIT 1`
      ).first();
      const managerId = existingManager ? existingManager.id : userId;
      const operations = [];
      if (existingManager) {
        operations.push(env.DB.prepare(
          "INSERT OR IGNORE INTO manager_accounts (user_id) VALUES (?)"
        ).bind(managerId));
        operations.push(env.DB.prepare(
          "UPDATE users SET login = ?, display_name = ?, password_hash = ?, role = 'operator', active = 1, deleted_at = NULL WHERE id = ?"
        ).bind(login2, displayName, hash, managerId));
      } else {
        operations.push(env.DB.prepare(
          "INSERT INTO users (id, login, display_name, password_hash, role, active) VALUES (?, ?, ?, ?, 'operator', 1)"
        ).bind(managerId, login2, displayName, hash));
        operations.push(env.DB.prepare(
          "INSERT INTO manager_accounts (user_id) VALUES (?)"
        ).bind(managerId));
      }
      operations.push(env.DB.prepare(
        "UPDATE app_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL"
      ).bind((/* @__PURE__ */ new Date()).toISOString(), managerId));
      operations.push(env.DB.prepare(
        "INSERT INTO account_config (key, value) VALUES ('master_initialized', ?) ON CONFLICT(key) DO NOTHING"
      ).bind(managerId));
      operations.push(env.DB.prepare(
        `INSERT INTO audit_log (id, actor_user_id, actor_label, action, resource, outcome, metadata_json)
         VALUES (?, NULL, 'non connect\xE9', 'account.recovered', 'account', 'success', ?)`
      ).bind(crypto.randomUUID(), JSON.stringify({ login: login2, preservedExistingAccounts: true })));
      await env.DB.batch(operations);
      const session2 = await createSession(env, managerId);
      const profile = await loadProfile(env, managerId);
      return jsonResponse(
        { ok: true, user: profile },
        201,
        {
          "set-cookie": [
            secureCookie(SESSION_COOKIE, session2.token, Math.floor(SESSION_TTL_MS / 1e3)),
            secureCookie(RECOVERY_COOKIE, "", 0)
          ]
        }
      );
    }
    const exists = await env.DB.prepare("SELECT id FROM users LIMIT 1").first();
    if (exists) return jsonResponse({ error: "Recovery is required to replace existing accounts." }, 409);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO account_config (key, value) VALUES ('master_initialized', ?)").bind(userId),
      env.DB.prepare(
        "INSERT INTO users (id, login, display_name, password_hash, role, active) VALUES (?, ?, ?, ?, 'operator', 1)"
      ).bind(userId, login2, displayName, hash),
      env.DB.prepare("INSERT INTO manager_accounts (user_id) VALUES (?)").bind(userId)
    ]);
    const session = await createSession(env, userId);
    await audit(env, { userId, id: login2 }, "account.bootstrap", "account", userId, "success");
    return jsonResponse(
      { ok: true, user: await loadProfile(env, userId) },
      201,
      { "set-cookie": secureCookie(SESSION_COOKIE, session.token, Math.floor(SESSION_TTL_MS / 1e3)) }
    );
  } catch (error) {
    if (/unique|constraint/i.test(String(error && error.message))) return jsonResponse({ error: "Login already exists or setup has already been completed." }, 409);
    console.error("Manager setup failed.", error);
    return jsonResponse({ error: "Manager setup unavailable." }, 503);
  }
}
async function login(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const parsed = await readJson(request, 2048);
  if (parsed.error) return parsed.error;
  const body = parsed.body || {};
  const loginName = typeof body.login === "string" ? body.login.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[a-z0-9._-]{3,20}$/.test(loginName) || password.length < 1 || password.length > 256) {
    return jsonResponse({ error: "Invalid login or passcode." }, 400);
  }
  try {
    const key = await clientKey(request, `login:${loginName}`);
    const now = Date.now();
    const currentAttempt = await env.DB.prepare(
      "SELECT blocked_until FROM auth_login_attempts WHERE client_key = ?"
    ).bind(key).first();
    if (currentAttempt && Number(currentAttempt.blocked_until) > now) return jsonResponse({ error: "Too many attempts." }, 429);
    const user = await env.DB.prepare(
      "SELECT id, login, password_hash, active FROM users WHERE login = ? COLLATE NOCASE"
    ).bind(loginName).first();
    const valid = user ? await verifyPassword(password, user.password_hash) : await verifyPassword(password, "pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    if (!user || !valid || Number(user.active) !== 1) {
      const blockedUntil = await recordAttempt(env.DB, "auth_login_attempts", key, now, MAX_LOGIN_ATTEMPTS);
      await audit(env, null, "auth.login", "account", loginName, "denied", { reason: "invalid_credentials" });
      return jsonResponse({ error: blockedUntil ? "Too many attempts." : "Invalid login or passcode." }, blockedUntil ? 429 : 401);
    }
    await env.DB.prepare("DELETE FROM auth_login_attempts WHERE client_key = ?").bind(key).run();
    if (String(user.password_hash || "").startsWith("pbkdf2-sha256$600000$")) {
      await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(await passwordHash(password), user.id).run();
    }
    const session = await createSession(env, user.id);
    const profile = await loadProfile(env, user.id);
    await audit(env, { userId: user.id, id: user.login }, "auth.login", "session", session.sessionId, "success");
    return jsonResponse(
      { ok: true, user: profile },
      200,
      { "set-cookie": secureCookie(SESSION_COOKIE, session.token, Math.floor(SESSION_TTL_MS / 1e3)) }
    );
  } catch (error) {
    console.error("Login failed.", error);
    return jsonResponse({ error: "Authentication unavailable." }, 503);
  }
}
async function authSession(request, env) {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
  const user = await getSession(request, env);
  if (user) return jsonResponse({ authenticated: true, user });
  const initialized = await env.DB.prepare(
    "SELECT value FROM account_config WHERE key = 'master_initialized'"
  ).first();
  return jsonResponse({ authenticated: false, setupRequired: !initialized });
}
async function logout(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const user = await getSession(request, env);
  if (user) {
    await env.DB.prepare("UPDATE app_sessions SET revoked_at = ? WHERE id = ?").bind((/* @__PURE__ */ new Date()).toISOString(), user.sessionId).run();
    await audit(env, user, "auth.logout", "session", user.sessionId, "success");
  }
  return jsonResponse(
    { ok: true },
    200,
    { "set-cookie": secureCookie(SESSION_COOKIE, "", 0) }
  );
}
async function requireManager(request, env) {
  const user = await getSession(request, env);
  if (!user) return { response: jsonResponse({ error: "Authentication required." }, 401) };
  if (!isManagerRole(user.role)) return { response: jsonResponse({ error: "Manager permission required." }, 403) };
  return { user };
}
async function listUsers(request, env) {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
  const auth = await requireManager(request, env);
  if (auth.response) return auth.response;
  if (auth.user.role !== "master" && auth.user.permissions.viewAllOperators !== true) {
    return jsonResponse({ error: "The view-all-operators permission is required." }, 403);
  }
  const rows = await env.DB.prepare(
    `SELECT u.id, u.login, u.display_name, ${EFFECTIVE_ROLE_SQL} AS role, u.active, u.created_at
     FROM users u LEFT JOIN manager_accounts ma ON ma.user_id = u.id
     WHERE u.deleted_at IS NULL AND (? = 'master' OR (${EFFECTIVE_ROLE_SQL}) = 'operator')
     ORDER BY u.created_at, u.login`
  ).bind(auth.user.role).all();
  const users = [];
  for (const row of rows.results || []) {
    const item = publicUser(row);
    const grants = await env.DB.prepare(
      "SELECT permission, allowed FROM user_permissions WHERE user_id = ?"
    ).bind(row.id).all();
    const grantRows = grants.results || [];
    const permissionMap = new Map(grantRows.map((grant) => [normalizePermissionKey(grant.permission), Number(grant.allowed) === 1]));
    const legacyManagerDefaults = row.role === "manager" && grantRows.length === 0;
    item.pages = row.role === "master" || legacyManagerDefaults ? [...VALID_PAGES] : [...VALID_PAGES].filter((page) => permissionMap.get(`page:${page}`) === true);
    item.permissions = Object.fromEntries([...VALID_PERMISSIONS].map((key) => [key, row.role === "master" || legacyManagerDefaults && key !== "viewAllOperators" || permissionMap.get(key) === true]));
    users.push(item);
  }
  return jsonResponse({ users });
}
async function setUserPermissions(env, userId, pages, permissions) {
  const values = [
    ...pages.map((page) => [`page:${page}`, true]),
    ...Object.entries(permissions).map(([key, allowed]) => [key, allowed])
  ];
  await env.DB.batch([
    env.DB.prepare("DELETE FROM user_permissions WHERE user_id = ?").bind(userId),
    ...values.map(([permission, allowed]) => env.DB.prepare(
      "INSERT INTO user_permissions (user_id, permission, allowed) VALUES (?, ?, ?)"
    ).bind(userId, permission, allowed ? 1 : 0))
  ]);
}
async function createUser(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  const auth = await requireManager(request, env);
  if (auth.response) return auth.response;
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const body = parsed.body || {};
  const login2 = typeof body.login === "string" ? body.login.trim().toLowerCase() : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  const role = body.role;
  const pages = body.pages || [];
  const permissions = body.permissions || {};
  if (!validateLogin(login2) || !validatePassword(body.password) || !["manager", "operator"].includes(role) || !validatePages(pages) || !validatePermissions(permissions) || role === "operator" && pages.length === 0) {
    return jsonResponse({ error: "Invalid user details, pages, permissions, or passcode." }, 400);
  }
  if (role === "manager" && auth.user.role !== "master") {
    return jsonResponse({ error: "Only the Master account can promote an account to Manager." }, 403);
  }
  if (role === "operator" && auth.user.role !== "master" && auth.user.permissions.createOperators !== true) {
    return jsonResponse({ error: "The create-operator permission is required." }, 403);
  }
  if (role === "operator" && (permissions.createOperators === true || permissions.viewAllOperators === true)) {
    return jsonResponse({ error: "Manager-only permissions can only be assigned to Manager accounts." }, 400);
  }
  try {
    const userId = crypto.randomUUID();
    const hash = await passwordHash(body.password);
    const operations = [env.DB.prepare(
      "INSERT INTO users (id, login, display_name, password_hash, role, active) VALUES (?, ?, ?, ?, 'operator', 1)"
    ).bind(userId, login2, name, hash)];
    if (role === "manager") {
      operations.push(env.DB.prepare(
        "INSERT INTO manager_accounts (user_id) VALUES (?)"
      ).bind(userId));
    }
    const values = [
      ...pages.map((page) => [`page:${page}`, true]),
      ...Object.entries(permissions)
    ];
    operations.push(...values.map(([permission, allowed]) => env.DB.prepare(
      "INSERT INTO user_permissions (user_id, permission, allowed) VALUES (?, ?, ?)"
    ).bind(userId, permission, allowed ? 1 : 0)));
    await env.DB.batch(operations);
    await auditSessionEvent(
      env,
      auth.user,
      role === "operator" ? "session.operator_created" : "session.manager_created",
      { id: userId, login: login2, role },
      `${role === "operator" ? "Opérateur" : "Manager"} « ${login2} » créé par ${auth.user.id} (ID ${auth.user.userId}).`,
      { pages, assignedPermissions: permissions }
    );
    return jsonResponse({ ok: true, user: await loadProfile(env, userId) }, 201);
  } catch (error) {
    if (/unique|constraint/i.test(String(error && error.message))) return jsonResponse({ error: "Login already exists." }, 409);
    console.error("User creation failed.", error);
    return jsonResponse({ error: "User creation unavailable." }, 503);
  }
}
async function updateUser(request, env, login2) {
  if (request.method !== "PATCH") return jsonResponse({ error: "Method not allowed." }, 405);
  const auth = await requireManager(request, env);
  if (auth.response) return auth.response;
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const parsed = await readJson(request);
  if (parsed.error) return parsed.error;
  const body = parsed.body || {};
  const target = await env.DB.prepare(
    `SELECT u.id, u.login, u.display_name, ${EFFECTIVE_ROLE_SQL} AS role, u.active
     FROM users u LEFT JOIN manager_accounts ma ON ma.user_id = u.id
     WHERE u.login = ? COLLATE NOCASE AND u.deleted_at IS NULL`
  ).bind(login2).first();
  if (!target) return jsonResponse({ error: "User not found." }, 404);
  const self = target.id === auth.user.userId;
  const canManageTarget = self || (auth.user.role === "master" ? target.role !== "master" : target.role === "operator");
  if (!canManageTarget) return jsonResponse({ error: "Managers can manage operator accounts only." }, 403);
  if (body.role !== void 0 && (auth.user.role !== "master" || target.role === "master" || !["manager", "operator"].includes(body.role))) return jsonResponse({ error: "Only the Master account can change a user role." }, 403);
  if (body.active !== void 0 && typeof body.active !== "boolean") return jsonResponse({ error: "Invalid active state." }, 400);
  if (self && body.active === false) return jsonResponse({ error: "You cannot disable your own account." }, 400);
  if (body.name !== void 0 && (typeof body.name !== "string" || body.name.length > 60)) return jsonResponse({ error: "Invalid display name." }, 400);
  if (body.pages !== void 0 && !validatePages(body.pages)) return jsonResponse({ error: "Invalid page permissions." }, 400);
  if (body.permissions !== void 0 && !validatePermissions(body.permissions)) return jsonResponse({ error: "Invalid permissions." }, 400);
  if (target.role === "operator" && body.permissions && (body.permissions.createOperators === true || body.permissions.viewAllOperators === true)) return jsonResponse({ error: "Manager-only permissions can only be assigned to Manager accounts." }, 400);
  if (body.password !== void 0 && !validatePassword(body.password)) return jsonResponse({ error: "Passcode must contain at least 12 characters." }, 400);
  if (target.role === "manager" && auth.user.role !== "master" && (body.pages !== void 0 || body.permissions !== void 0 || body.role !== void 0)) {
    return jsonResponse({ error: "Only the Master account can modify Manager permissions or role." }, 403);
  }
  try {
    const snapshotResult = await env.DB.prepare(
      "SELECT permission, allowed FROM user_permissions WHERE user_id = ?"
    ).bind(target.id).all();
    const snapshotRows = snapshotResult.results || [];
    const legacyManagerDefaults = target.role === "manager" && snapshotRows.length === 0;
    const beforePermissions = legacyManagerDefaults
      ? Object.fromEntries([...VALID_PERMISSIONS].map((key) => [key, key !== "viewAllOperators"]))
      : Object.fromEntries(snapshotRows.filter((row) => VALID_PERMISSIONS.has(normalizePermissionKey(row.permission))).map((row) => [normalizePermissionKey(row.permission), Number(row.allowed) === 1]));
    const beforePages = legacyManagerDefaults
      ? [...VALID_PAGES]
      : snapshotRows.filter((row) => row.permission.startsWith("page:") && Number(row.allowed) === 1).map((row) => row.permission.slice(5));
    const afterPermissions = { ...(body.permissions === void 0 ? beforePermissions : body.permissions) };
    if (body.role === "operator") {
      afterPermissions.createOperators = false;
      afterPermissions.viewAllOperators = false;
    }
    if (body.role === "manager" && target.role !== "manager") {
      await env.DB.prepare("INSERT OR IGNORE INTO manager_accounts (user_id) VALUES (?)").bind(target.id).run();
    } else if (body.role === "operator" && target.role === "manager") {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM manager_accounts WHERE user_id = ?").bind(target.id),
        env.DB.prepare("DELETE FROM user_permissions WHERE user_id = ? AND permission IN ('createOperators', 'viewAllOperators')").bind(target.id)
      ]);
    }
    if (body.active === false && isManagerRole(target.role)) {
      const remaining = await env.DB.prepare(
        `SELECT COUNT(*) AS total FROM users u
         LEFT JOIN manager_accounts ma ON ma.user_id = u.id
         WHERE (u.role IN ('master', 'manager') OR ma.user_id IS NOT NULL)
           AND u.active = 1 AND u.deleted_at IS NULL AND u.id != ?`
      ).bind(target.id).first();
      if (!remaining || Number(remaining.total) === 0) {
        return jsonResponse({ error: "At least one active manager account is required." }, 400);
      }
    }
    if (body.name !== void 0 || body.active !== void 0 || body.password !== void 0) {
      const fields = [];
      const values = [];
      if (body.name !== void 0) {
        fields.push("display_name = ?");
        values.push(body.name.trim());
      }
      if (body.active !== void 0) {
        fields.push("active = ?");
        values.push(body.active ? 1 : 0);
      }
      if (body.password !== void 0) {
        fields.push("password_hash = ?");
        values.push(await passwordHash(body.password));
      }
      values.push(target.id);
      await env.DB.prepare(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`).bind(...values).run();
    }
    if (body.active === false) {
      await env.DB.prepare("UPDATE app_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), target.id).run();
    }
    if ((target.role !== "master") && (body.pages !== void 0 || body.permissions !== void 0)) {
      await setUserPermissions(
        env,
        target.id,
        body.pages === void 0 ? beforePages : body.pages,
        afterPermissions
      );
    }
    let auditEventsWritten = 0;
    if (body.role !== void 0 && body.role !== target.role) {
      const promoted = body.role === "manager";
      await auditSessionEvent(env, auth.user, promoted ? "session.role_promoted" : "session.role_demoted", { ...target, role: body.role },
        `Rôle de « ${target.login} » modifié de ${target.role} vers ${body.role} par ${auth.user.id} (ID ${auth.user.userId}).`,
        { previousRole: target.role, newRole: body.role });
      auditEventsWritten++;
    }
    if (body.active !== void 0 && body.active !== (Number(target.active) === 1)) {
      const enabled = body.active === true;
      await auditSessionEvent(env, auth.user, enabled ? "session.enabled" : "session.disabled", { ...target, role: body.role || target.role },
        `Session « ${target.login} » ${enabled ? "réactivée" : "désactivée"} par ${auth.user.id} (ID ${auth.user.userId}).`);
      auditEventsWritten++;
    }
    if (body.permissions !== void 0 || body.role === "operator" && target.role === "manager") {
      for (const key of VALID_PERMISSIONS) {
        const wasAllowed = beforePermissions[key] === true;
        const isAllowed = afterPermissions[key] === true;
        if (wasAllowed === isAllowed) continue;
        await auditSessionEvent(env, auth.user, isAllowed ? "permission.granted" : "permission.revoked", { ...target, role: body.role || target.role },
          `Permission « ${key} » ${isAllowed ? "attribuée" : "retirée"} à « ${target.login} » par ${auth.user.id} (ID ${auth.user.userId}).`,
          { permission: key, granted: isAllowed });
        auditEventsWritten++;
      }
    }
    if (body.pages !== void 0) {
      const beforePageSet = new Set(beforePages);
      const afterPageSet = new Set(body.pages);
      for (const page of VALID_PAGES) {
        const wasAllowed = beforePageSet.has(page);
        const isAllowed = afterPageSet.has(page);
        if (wasAllowed === isAllowed) continue;
        await auditSessionEvent(env, auth.user, isAllowed ? "page_permission.granted" : "page_permission.revoked", { ...target, role: body.role || target.role },
          `Accès à la page « ${page} » ${isAllowed ? "accordé" : "retiré"} pour « ${target.login} » par ${auth.user.id} (ID ${auth.user.userId}).`,
          { page, granted: isAllowed });
        auditEventsWritten++;
      }
    }
    if (body.password !== void 0) {
      await auditSessionEvent(env, auth.user, "session.passcode_reset", target,
        `Passcode de la session « ${target.login} » réinitialisé par ${auth.user.id} (ID ${auth.user.userId}).`);
      auditEventsWritten++;
    }
    if (body.name !== void 0 && body.name.trim() !== (target.display_name || "")) {
      await auditSessionEvent(env, auth.user, "session.name_changed", target,
        `Nom affiché de la session « ${target.login} » modifié par ${auth.user.id} (ID ${auth.user.userId}).`,
        { newDisplayName: body.name.trim() });
      auditEventsWritten++;
    }
    if (auditEventsWritten === 0) {
      await auditSessionEvent(env, auth.user, "session.updated", target,
        `Session « ${target.login} » mise à jour par ${auth.user.id} (ID ${auth.user.userId}).`,
        { fields: Object.keys(body).filter((key) => ["name", "active", "password", "pages", "permissions", "role"].includes(key)) });
    }
    if (body.password !== void 0) {
      await env.DB.prepare(
        "UPDATE app_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND (? IS NULL OR id != ?)"
      ).bind((/* @__PURE__ */ new Date()).toISOString(), target.id, self ? auth.user.sessionId : null, self ? auth.user.sessionId : null).run();
    }
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("User update failed.", error);
    return jsonResponse({ error: "User update unavailable." }, 503);
  }
}
async function deleteUser(request, env, login2) {
  if (request.method !== "DELETE") return jsonResponse({ error: "Method not allowed." }, 405);
  const auth = await requireManager(request, env);
  if (auth.response) return auth.response;
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const target = await env.DB.prepare(
    `SELECT u.id, u.login, ${EFFECTIVE_ROLE_SQL} AS role
     FROM users u LEFT JOIN manager_accounts ma ON ma.user_id = u.id
     WHERE u.login = ? COLLATE NOCASE AND u.deleted_at IS NULL`
  ).bind(login2).first();
  if (!target) return jsonResponse({ error: "User not found." }, 404);
  if (target.id === auth.user.userId) return jsonResponse({ error: "You cannot delete your own account." }, 400);
  if (target.role === "master") return jsonResponse({ error: "The existing Master account cannot be deleted." }, 403);
  if (auth.user.role !== "master" && target.role !== "operator") {
    return jsonResponse({ error: "Managers can manage operator accounts only." }, 403);
  }
  if (isManagerRole(target.role)) {
    const remaining = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM users u
       LEFT JOIN manager_accounts ma ON ma.user_id = u.id
       WHERE (u.role IN ('master', 'manager') OR ma.user_id IS NOT NULL)
         AND u.active = 1 AND u.deleted_at IS NULL AND u.id != ?`
    ).bind(target.id).first();
    if (!remaining || Number(remaining.total) === 0) {
      return jsonResponse({ error: "At least one active manager account is required." }, 403);
    }
  }
  await env.DB.batch([
    env.DB.prepare("UPDATE users SET active = 0, deleted_at = CURRENT_TIMESTAMP WHERE id = ?").bind(target.id),
    env.DB.prepare("DELETE FROM user_permissions WHERE user_id = ?").bind(target.id),
    env.DB.prepare("UPDATE app_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), target.id)
  ]);
  await auditSessionEvent(env, auth.user, "session.deleted", target,
    `Session « ${target.login} » supprimée par ${auth.user.id} (ID ${auth.user.userId}).`);
  return jsonResponse({ ok: true });
}
async function auditApi(request, env) {
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!isManagerRole(user.role)) return jsonResponse({ error: "Manager permission required." }, 403);
  const url = new URL(request.url);
  const limit = Math.max(1, Math.min(500, Number(url.searchParams.get("limit")) || 300));
  const beforeAt = String(url.searchParams.get("beforeAt") || "").slice(0, 40);
  const beforeId = String(url.searchParams.get("beforeId") || "").slice(0, 80);
  const hasCursor = !!(beforeAt && beforeId);
  const query = hasCursor
    ? `SELECT id, actor_label, action, resource, resource_id, outcome, metadata_json, created_at
       FROM audit_log WHERE created_at < ? OR (created_at = ? AND id < ?)
       ORDER BY created_at DESC, id DESC LIMIT ?`
    : `SELECT id, actor_label, action, resource, resource_id, outcome, metadata_json, created_at
       FROM audit_log ORDER BY created_at DESC, id DESC LIMIT ?`;
  const rows = hasCursor
    ? await env.DB.prepare(query).bind(beforeAt, beforeAt, beforeId, limit + 1).all()
    : await env.DB.prepare(query).bind(limit + 1).all();
  const source = rows.results || [];
  const hasMore = source.length > limit;
  const events = source.slice(0, limit).map((row) => {
    let metadata = {};
    try {
      metadata = JSON.parse(row.metadata_json || "{}");
    } catch (error) {
      metadata = { detail: "Invalid event metadata" };
    }
    return {
      id: row.id,
      at: row.created_at,
      actor: row.actor_label || "non connect\xE9",
      action: row.action,
      detail: metadata.detail || [row.resource, row.resource_id, row.outcome].filter(Boolean).join(" \xB7 ")
    };
  });
  return jsonResponse({ events, hasMore });
}
async function auditEventApi(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  const parsed = await readJson(request, 4096);
  if (parsed.error) return parsed.error;
  const body = parsed.body || {};
  const action = typeof body.action === "string" ? body.action.trim().slice(0, 80) : "";
  const detail = typeof body.detail === "string" ? body.detail.slice(0, 240) : "";
  const section = typeof body.section === "string" && /^[a-z0-9:_-]{1,40}$/i.test(body.section) ? body.section : "app";
  if (!action) return jsonResponse({ error: "An audit action is required." }, 400);
  if (/^(session\.|permission\.|page_permission\.)/i.test(action)) {
    return jsonResponse({ error: "Administrative audit events are generated by the server." }, 403);
  }
  const id = crypto.randomUUID();
  const at = new Date().toISOString();
  try {
    await env.DB.prepare(
      `INSERT INTO audit_log
        (id, actor_user_id, actor_label, action, resource, resource_id, outcome, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, 'success', ?, ?)`
    ).bind(id, user.userId, user.id, action, section, JSON.stringify({ detail, section }), at).run();
    return jsonResponse({ ok: true, event: { id, at, actor: user.id, action, detail: [section, detail].filter(Boolean).join(" \xB7 ") } }, 201);
  } catch (error) {
    console.error("Audit event write failed.", error);
    return jsonResponse({ error: "Unable to record the audit event." }, 503);
  }
}
async function auditExportApi(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const auth = await requireManager(request, env);
  if (auth.response) return auth.response;
  await audit(env, auth.user, "audit.export", "audit_log", null, "success");
  const rows = await env.DB.prepare(
    `SELECT id, actor_label, action, resource, resource_id, outcome, metadata_json, created_at
     FROM audit_log ORDER BY created_at DESC, id DESC LIMIT 10000`
  ).all();
  const quote = (value) => {
    let text = String(value ?? "");
    if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
    return `"${text.replace(/"/g, '""')}"`;
  };
  const lines = [["ID événement", "Date et heure", "Auteur (session)", "Événement", "Détails"]];
  for (const row of rows.results || []) {
    let metadata = {};
    try { metadata = JSON.parse(row.metadata_json || "{}"); } catch (error) { metadata = {}; }
    const detail = metadata.detail || [row.resource, row.resource_id, row.outcome].filter(Boolean).join(" · ");
    lines.push([row.id, row.created_at, row.actor_label || "non connecté", row.action, detail]);
  }
  const csv = "\uFEFF" + lines.map((line) => line.map(quote).join(";")).join("\r\n");
  const filename = `journal_evenements_${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }
  });
}
async function authorize(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  const parsed = await readJson(request, 1024);
  if (parsed.error) return parsed.error;
  const permission = parsed.body && parsed.body.permission;
  if (!VALID_PERMISSIONS.has(permission)) return jsonResponse({ error: "Unknown permission." }, 400);
  const allowed = user.role === "master" || user.permissions[permission] === true;
  await audit(env, user, `permission.${permission}`, "operation", null, allowed ? "allowed" : "denied");
  return allowed ? jsonResponse({ ok: true }) : jsonResponse({ error: "Permission denied." }, 403);
}
var SHARED_DATA_PAGES = { rebut: "rebut", mois: "mois", datas: "ref", logi: "logi" };
var PRIVATE_DATA_PAGES = { triret: "triret", faux: "faux" };
var LOGI_LOCATION_IDS = /* @__PURE__ */ new Set(["usine", "depot1", "depot2", "yard"]);
var LOGI_LOCATION_NAMES = { usine: "Usine", depot1: "DZLINK 5", depot2: "DZLINK 4", yard: "Yard" };
function hasPageAccess(user, page) {
  return user.role === "master" || user.pages.includes(page);
}
function readStoredAppState(row) {
  try {
    const state = JSON.parse(row && row.state_json || "{}");
    if (!state || typeof state !== "object" || Array.isArray(state)) return { shared: {}, private: {} };
    if (!state.shared || typeof state.shared !== "object" || Array.isArray(state.shared)) state.shared = {};
    if (!state.private || typeof state.private !== "object" || Array.isArray(state.private)) state.private = {};
    if (state.rowLocks === void 0) state.rowLocks = [];
    if (!Array.isArray(state.rowLocks) || state.rowLocks.some(
      (lock) => !lock || typeof lock.section !== "string" || typeof lock.scope !== "string" || !Array.isArray(lock.row)
    )) throw new Error("Stored row validation data is invalid.");
    return state;
  } catch (error) {
    throw new Error("Stored application data is invalid.");
  }
}
function rowDeletionDetected(section, currentValue, nextValue) {
  const identity = /* @__PURE__ */ __name((row) => {
    if (section === "rebut") return `id:${String(row && row.id || "")}`;
    const ref = Array.isArray(row) ? String(row[0] ?? "").trim().toUpperCase() : "";
    return ref ? `ref:${ref}` : `blank:${JSON.stringify(row)}`;
  }, "identity");
  const removesFrom = /* @__PURE__ */ __name((before, after) => {
    const counts = /* @__PURE__ */ new Map();
    for (const row of after || []) {
      const key = identity(row);
      if (key.startsWith("blank:")) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const row of before || []) {
      const key = identity(row);
      if (key.startsWith("blank:")) continue;
      const count = counts.get(key) || 0;
      if (!count) return true;
      counts.set(key, count - 1);
    }
    return false;
  }, "removesFrom");
  if (section === "logi") {
    const rowsByLocation = (value) => {
      const result = {};
      for (const location of LOGI_LOCATION_IDS) {
        result[location] = [...(value && value.stock && Array.isArray(value.stock[location]) ? value.stock[location] : [])];
      }
      for (const [location, boxes] of Object.entries(value && value.boxes || {})) {
        if (!LOGI_LOCATION_IDS.has(location) || !Array.isArray(boxes)) continue;
        for (const box of boxes) if (box && Array.isArray(box.stock)) result[location].push(...box.stock);
      }
      for (const container of value && Array.isArray(value.containers) ? value.containers : []) {
        for (const box of container && Array.isArray(container.boxes) ? container.boxes : []) if (box && Array.isArray(box.stock)) result.yard.push(...box.stock);
      }
      return result;
    };
    const beforeStock = rowsByLocation(currentValue), afterStock = rowsByLocation(nextValue);
    const priorTransfers = currentValue && Array.isArray(currentValue.transfers) ? currentValue.transfers : [];
    const nextTransfers = nextValue && Array.isArray(nextValue.transfers) ? nextValue.transfers : [];
    const added = insertedTransfers(priorTransfers, nextTransfers);
    const allowedRefCounts = new Map();
    for (const transfer of added.filter(t => t && (t.type === "box" || t.type === "arrival"))) {
      const source = findLogisticsBox(currentValue, transfer.fromBox);
      for (const row of source && source.box.stock || []) {
        const ref = String(row[0] || "").trim().toUpperCase();
        if (ref) allowedRefCounts.set(ref, (allowedRefCounts.get(ref) || 0) + 1);
      }
    }
    const removesWithTransferAllowance = (before, after) => {
      const counts = new Map();
      for (const row of after || []) {
        const key = identity(row);
        if (key.startsWith("blank:")) continue;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      for (const row of before || []) {
        const key = identity(row);
        if (key.startsWith("blank:")) continue;
        const count = counts.get(key) || 0;
        if (!count) {
          const ref = Array.isArray(row) ? String(row[0] ?? "").trim().toUpperCase() : "";
          const allowed = ref ? allowedRefCounts.get(ref) || 0 : 0;
          if (allowed > 0) { allowedRefCounts.set(ref, allowed - 1); continue; }
          return true;
        }
        counts.set(key, count - 1);
      }
      return false;
    };
    return [...LOGI_LOCATION_IDS].some(location => removesWithTransferAllowance(beforeStock[location], afterStock[location]));
  }
  return removesFrom(currentValue || [], nextValue || []);
}
function validRows(rows, maxRows = 5e4) {
  return Array.isArray(rows) && rows.length <= maxRows && rows.every(
    (row) => Array.isArray(row) && row.length <= 32 && row.every(
      (value) => typeof value === "string" && value.length <= 4e3 || typeof value === "number" && Number.isFinite(value) || value === null
    )
  );
}
function mergeMonthlySynthesis(existingRows, sourceRows, date) {
  const rows = existingRows.map((row) => [...row]);
  const month = String(date).slice(3);
  const normalize = (value) => String(value ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");
  const dateParts = (value) => {
    const match = String(value ?? "").trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[\sT]+(\d{1,2}):(\d{2}))?/);
    if (!match) return null;
    const day = Number(match[1]);
    const monthNumber = Number(match[2]);
    const year = Number(match[3]);
    const hour = match[4] === void 0 ? null : Number(match[4]);
    const minute = match[5] === void 0 ? null : Number(match[5]);
    const stamp = Date.UTC(year, monthNumber - 1, day);
    const parsed = new Date(stamp);
    if (monthNumber < 1 || monthNumber > 12 || day < 1 || day > 31 || parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== monthNumber - 1 || parsed.getUTCDate() !== day || hour !== null && (hour > 23 || minute > 59)) return null;
    return { day, month: monthNumber, year, hour, minute, stamp };
  };
  const dateOnly = (value) => {
    const parts = dateParts(value);
    if (!parts) return String(value ?? "").trim().slice(0, 10);
    const pad = (number) => String(number).padStart(2, "0");
    return `${pad(parts.day)}/${pad(parts.month)}/${parts.year}`;
  };
  // Same shift boundaries as Tri/Ret. HH:MM determines the shift; the full
  // source timestamp is retained in Synthèse mensuelle.
  const shiftKey = (value) => {
    const parts = dateParts(value);
    if (!parts || parts.hour === null) return "sans-shift";
    const weekday = (stamp) => new Date(stamp).getUTCDay();
    const previousDay = parts.stamp - 864e5;
    const weekendStart = (stamp) => weekday(stamp) === 4 || weekday(stamp) === 5;
    const hour = parts.hour;
    if (hour >= 22) return weekendStart(parts.stamp) ? "vsd" : "nuit";
    if (hour < 6) return weekendStart(previousDay) ? "vsd" : "nuit";
    if (hour < 10 && weekendStart(previousDay)) return "vsd";
    return hour < 14 ? "matin" : "apres";
  };
  const keyFor = (row) => JSON.stringify([
    normalize(row[0]),
    normalize(row[1]),
    normalize(row[3]),
    normalize(row[7]),
    dateOnly(row[8]),
    shiftKey(row[8])
  ]);
  const indexes = new Map();
  rows.forEach((row, index) => {
    if (dateOnly(row[8]).slice(3) === month) indexes.set(keyFor(row), index);
  });
  let created = 0;
  let accumulated = 0;
  const number = (value) => {
    const parsed = Number.parseFloat(String(value ?? ""));
    return Number.isFinite(parsed) ? parsed : 0;
  };
  for (const source of sourceRows) {
    const reference = String(source[0] || "").trim();
    if (!reference) continue;
    const key = keyFor(source);
    const sourceDateTime = String(source[8] || "").trim() || date;
    const index = indexes.get(key);
    if (index !== void 0) {
      const current = rows[index];
      [2, 4, 5, 6].forEach((column) => {
        current[column] = number(current[column]) + number(source[column]);
      });
      // Preserve an existing full timestamp; never replace it with date-only.
      if (!/^\d{1,2}\/\d{1,2}\/\d{4}[\sT]+\d{1,2}:\d{2}/.test(String(current[8] || ""))) current[8] = sourceDateTime;
      accumulated++;
    } else {
      rows.push([
        reference.toUpperCase(),
        source[1],
        number(source[2]),
        source[3],
        number(source[4]),
        number(source[5]),
        number(source[6]),
        source[7],
        sourceDateTime
      ]);
      indexes.set(key, rows.length - 1);
      created++;
    }
  }
  return { rows, created, accumulated };
}
function validRebutRows(rows) {
  if (!Array.isArray(rows) || rows.length > 5e4) return false;
  const ids = /* @__PURE__ */ new Set();
  return rows.every((item) => {
    if (!item || typeof item !== "object" || typeof item.id !== "string" || !/^[0-9a-f-]{36}$/i.test(item.id) || ids.has(item.id) || !validRows([item.row], 1)) return false;
    ids.add(item.id);
    return true;
  });
}
function validLogistics(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Array.isArray(value.locations) || !value.stock || typeof value.stock !== "object" || Array.isArray(value.stock) || !Array.isArray(value.transfers) || value.transfers.length > 5e4) return false;
  const locationIds = new Set();
  if (value.locations.length !== LOGI_LOCATION_IDS.size || value.locations.some(location => {
    if (!location || !LOGI_LOCATION_IDS.has(location.id) || location.name !== LOGI_LOCATION_NAMES[location.id] || locationIds.has(location.id)) return true;
    locationIds.add(location.id); return false;
  }) || locationIds.size !== LOGI_LOCATION_IDS.size) return false;
  if (Object.keys(value.stock).some(id => !LOGI_LOCATION_IDS.has(id)) || [...LOGI_LOCATION_IDS].some(id => !validRows(value.stock[id] || []))) return false;
  const boxIds = new Set();
  const validBox = (box, location) => {
    if (!box || typeof box !== "object" || Array.isArray(box) || typeof box.id !== "string" || !box.id || box.id.length > 120 || boxIds.has(box.id) || typeof box.number !== "string" || !box.number.trim() || box.number.length > 60 || !validRows(box.stock || [])) return false;
    if (location === "yard") { if (box.zone || box.lot) return false; }
    else if (typeof box.zone !== "string" || !box.zone.trim() || box.zone.length > 60 || typeof box.lot !== "string" || !box.lot.trim() || box.lot.length > 60) return false;
    boxIds.add(box.id); return true;
  };
  if (!value.boxes || typeof value.boxes !== "object" || Array.isArray(value.boxes) || Object.keys(value.boxes).some(id => !["usine", "depot1", "depot2"].includes(id))) return false;
  for (const location of ["usine", "depot1", "depot2"]) {
    const boxes = value.boxes[location] || [];
    if (!Array.isArray(boxes) || boxes.length > 10000 || boxes.some(box => !validBox(box, location))) return false;
  }
  if (value.arrivals !== void 0) {
    if (!Array.isArray(value.arrivals) || value.arrivals.length > 10000) return false;
    const arrivalIds = new Set();
    for (const arrival of value.arrivals) {
      if (!arrival || typeof arrival !== "object" || Array.isArray(arrival) || typeof arrival.id !== "string" || !arrival.id || arrival.id.length > 120 || arrivalIds.has(arrival.id) || !LOGI_LOCATION_IDS.has(arrival.destination) || !Array.isArray(arrival.stock) || !validRows(arrival.stock) || typeof (arrival.sourceNumber || "") !== "string" || String(arrival.sourceNumber || "").length > 60 || typeof (arrival.originAddress || "") !== "string" || String(arrival.originAddress || "").length > 500 || typeof (arrival.origin || "") !== "string") return false;
      arrivalIds.add(arrival.id);
    }
  }
  if (!Array.isArray(value.containers) || value.containers.length > 10000) return false;
  const containerIds = new Set();
  for (const container of value.containers) {
    if (!container || typeof container !== "object" || Array.isArray(container) || typeof container.id !== "string" || !container.id || container.id.length > 120 || containerIds.has(container.id) || typeof container.tc !== "string" || !container.tc.trim() || container.tc.length > 80 || typeof (container.seal || "") !== "string" || String(container.seal || "").length > 80 || typeof (container.color || "") !== "string" || String(container.color || "").length > 60 || typeof (container.comment || "") !== "string" || String(container.comment || "").length > 1000 || !Array.isArray(container.boxes) || container.boxes.length > 10000) return false;
    containerIds.add(container.id);
    if (container.boxes.some(box => !validBox(box, "yard"))) return false;
  }
  return value.transfers.every(transfer => {
    if (!transfer || typeof transfer !== "object" || !LOGI_LOCATION_IDS.has(transfer.from) || !LOGI_LOCATION_IDS.has(transfer.to)) return false;
    if (transfer.type === "box") return typeof transfer.fromBox === "string" && typeof transfer.toBox === "string" && transfer.fromBox !== transfer.toBox && Number.isFinite(Number(transfer.qty)) && Number(transfer.qty) >= 0 && Number.isSafeInteger(Number(transfer.rows)) && transfer.rows >= 0 && Array.isArray(transfer.refs) && transfer.refs.length <= 10000 && transfer.refs.every(ref => typeof ref === "string" && ref.length <= 200) && typeof (transfer.note || "") === "string";
    if (transfer.type === "arrival") return typeof transfer.fromBox === "string" && typeof transfer.toArrival === "string" && Number.isFinite(Number(transfer.qty)) && Number(transfer.qty) >= 0 && Number.isSafeInteger(Number(transfer.rows)) && transfer.rows > 0 && Array.isArray(transfer.refs) && transfer.refs.length <= 10000 && transfer.refs.every(ref => typeof ref === "string" && ref.length <= 200) && typeof (transfer.note || "") === "string";
    if (transfer.type === "arrival-assigned") return typeof transfer.fromBox === "string" && typeof transfer.toBox === "string" && Number.isFinite(Number(transfer.qty)) && Number(transfer.qty) >= 0 && Number.isSafeInteger(Number(transfer.rows)) && transfer.rows > 0 && Array.isArray(transfer.refs) && transfer.refs.length <= 10000 && transfer.refs.every(ref => typeof ref === "string" && ref.length <= 200) && typeof (transfer.note || "") === "string";
    return transfer.from !== transfer.to && typeof transfer.ref === "string" && transfer.ref.length <= 200 && Number.isFinite(Number(transfer.qty)) && Number(transfer.qty) > 0;
  });
}
function findLogisticsBox(value, boxId) {
  for (const [location, boxes] of Object.entries(value && value.boxes || {})) for (const box of boxes || []) if (box && box.id === boxId) return { location, box };
  for (const container of value && value.containers || []) for (const box of container && container.boxes || []) if (box && box.id === boxId) return { location: "yard", box };
  return null;
}
function removedLogisticsBoxes(previous, next) {
  const nextIds = new Set();
  for (const boxes of Object.values(next && next.boxes || {})) {
    for (const box of boxes || []) if (box && typeof box.id === "string") nextIds.add(box.id);
  }
  for (const container of next && next.containers || []) {
    for (const box of container && container.boxes || []) if (box && typeof box.id === "string") nextIds.add(box.id);
  }
  const removed = [];
  for (const [location, boxes] of Object.entries(previous && previous.boxes || {})) {
    for (const box of boxes || []) if (box && typeof box.id === "string" && !nextIds.has(box.id)) removed.push({ location, box });
  }
  for (const container of previous && previous.containers || []) {
    for (const box of container && container.boxes || []) {
      if (box && typeof box.id === "string" && !nextIds.has(box.id)) removed.push({ location: "yard", box, containerId: container.id });
    }
  }
  return removed;
}
function validNewBoxTransfers(previous, next, addedTransfers) {
  for (const transfer of addedTransfers || []) {
    if (!transfer) continue;
    if (transfer.type === "arrival") {
      const oldSource = findLogisticsBox(previous, transfer.fromBox), newSource = findLogisticsBox(next, transfer.fromBox);
      const arrival = (next.arrivals || []).find(item => item && item.id === transfer.toArrival);
      const existedBefore = (previous.arrivals || []).some(item => item && item.id === transfer.toArrival);
      if (!oldSource || newSource || oldSource.location !== transfer.from || !oldSource.box.stock.length || existedBefore || !arrival || arrival.destination !== transfer.to || arrival.stock.length !== oldSource.box.stock.length || JSON.stringify(arrival.stock) !== JSON.stringify(oldSource.box.stock)) return false;
      const refs = [...new Set(oldSource.box.stock.map(row => String(row[0] || "").trim().toUpperCase()).filter(Boolean))].sort();
      if (JSON.stringify(refs) !== JSON.stringify([...new Set(transfer.refs.map(ref => String(ref || "").trim().toUpperCase()).filter(Boolean))].sort())) return false;
      const totalQty = oldSource.box.stock.reduce((sum,row)=>sum+Number(row[2]||0),0);
      if (Number(transfer.qty) !== totalQty || Number(transfer.rows) !== oldSource.box.stock.length) return false;
      continue;
    }
    if (transfer.type === "arrival-assigned") {
      const oldArrival = (previous.arrivals || []).find(item => item && item.id === transfer.fromBox);
      const newArrival = (next.arrivals || []).some(item => item && item.id === transfer.fromBox);
      const newBox = findLogisticsBox(next, transfer.toBox);
      const oldBox = findLogisticsBox(previous, transfer.toBox);
      if (!oldArrival || newArrival || !newBox || oldBox || newBox.location !== transfer.to || !oldArrival.stock.length || JSON.stringify(newBox.box.stock) !== JSON.stringify(oldArrival.stock)) return false;
      const refs = [...new Set(oldArrival.stock.map(row => String(row[0] || "").trim().toUpperCase()).filter(Boolean))].sort();
      if (JSON.stringify(refs) !== JSON.stringify([...new Set(transfer.refs.map(ref => String(ref || "").trim().toUpperCase()).filter(Boolean))].sort())) return false;
      const totalQty = oldArrival.stock.reduce((sum,row)=>sum+Number(row[2]||0),0);
      if (Number(transfer.qty) !== totalQty || Number(transfer.rows) !== oldArrival.stock.length) return false;
      continue;
    }
    if (transfer.type !== "box") continue;
    const oldSource = findLogisticsBox(previous, transfer.fromBox), oldDestination = findLogisticsBox(previous, transfer.toBox);
    const newSource = findLogisticsBox(next, transfer.fromBox), newDestination = findLogisticsBox(next, transfer.toBox);
    if (!oldSource || !newSource || !newDestination || oldSource.location !== transfer.from || (oldDestination && oldDestination.location !== transfer.to) || newSource.location !== transfer.from || newDestination.location !== transfer.to || !oldSource.box.stock.length || newSource.box.stock.length !== 0) return false;
    const refs = [...new Set(oldSource.box.stock.map(row => String(row[0] || "").trim().toUpperCase()).filter(Boolean))].sort();
    if (JSON.stringify(refs) !== JSON.stringify([...new Set(transfer.refs.map(ref => String(ref || "").trim().toUpperCase()).filter(Boolean))].sort())) return false;
    const totalQty = oldSource.box.stock.reduce((sum,row)=>sum+Number(row[2]||0),0);
    if (Number(transfer.qty) !== totalQty || Number(transfer.rows) !== oldSource.box.stock.length) return false;
    const required = new Map();
    for (const row of oldSource.box.stock) {
      const key = String(row[0]||"").trim().toUpperCase() + "\0" + String(row[3]||"Conforme");
      required.set(key, (required.get(key) || 0) + Number(row[2] || 0));
    }
    for (const [key, movedQty] of required) {
      const [ref, status] = key.split("\0");
      const match = newDestination.box.stock.find(item => String(item[0]||"").trim().toUpperCase()===ref && String(item[3]||"Conforme")===status);
      const oldMatch = oldDestination ? oldDestination.box.stock.find(item => String(item[0]||"").trim().toUpperCase()===ref && String(item[3]||"Conforme")===status) : null;
      if (!match || Number(match[2]||0) < movedQty + Number(oldMatch && oldMatch[2]||0)) return false;
    }
  }
  return true;
}

function countTransfers(transfers) {
  const counts = /* @__PURE__ */ new Map();
  for (const transfer of transfers || []) {
    const key = JSON.stringify(transfer);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}
function insertedTransfers(previous, next) {
  const counts = countTransfers(previous);
  const added = [];
  for (const transfer of next || []) {
    const key = JSON.stringify(transfer);
    const count = counts.get(key) || 0;
    if (count) counts.set(key, count - 1);
    else added.push(transfer);
  }
  return added;
}
function removesTransfers(previous, next) {
  const counts = countTransfers(next);
  for (const transfer of previous || []) {
    const key = JSON.stringify(transfer);
    const count = counts.get(key) || 0;
    if (!count) return true;
    counts.set(key, count - 1);
  }
  return false;
}
function appStateView(state, user) {
  const shared = {};
  const personal = state.private[user.userId] || {};
  for (const [key, page] of Object.entries(SHARED_DATA_PAGES)) {
    if (!hasPageAccess(user, page)) continue;
    if (state.shared[key] !== void 0) shared[key] = state.shared[key];
    else if (key === "logi") {
      shared.logi = {
        locations: [{ id: "usine", name: "Usine" }, { id: "depot1", name: "DZLINK 5" }, { id: "depot2", name: "DZLINK 4" }, { id: "yard", name: "Yard" }],
        stock: { usine: [], depot1: [], depot2: [], yard: [] },
        boxes: { usine: [], depot1: [], depot2: [] }, containers: [],
        transfers: []
      };
    } else shared[key] = [];
  }
  const privateData = {};
  for (const [key, page] of Object.entries(PRIVATE_DATA_PAGES)) {
    if (hasPageAccess(user, page)) privateData[key] = personal[key] || [];
  }
  const rowLocks = (state.rowLocks || []).filter((lock) => {
    if (lock.section === "triret" || lock.section === "faux") {
      return lock.scope === user.userId && hasPageAccess(user, lock.section);
    }
    if (lock.section === "logi") return hasPageAccess(user, "logi");
    const page = SHARED_DATA_PAGES[lock.section];
    return !!page && hasPageAccess(user, page);
  }).map((lock) => ({
    ...lock,
    scope: lock.section === "triret" || lock.section === "faux" ? "session" : lock.scope
  }));
  return { shared, private: privateData, rowLocks };
}
function rowGroups(section, value, user) {
  if (section === "rebut") {
    return [{ section, scope: "shared", rows: value.map((item) => item.row) }];
  }
  if (section === "logi") {
    const groups = [];
    for (const scope of LOGI_LOCATION_IDS) {
      const rows = [...(value.stock && Array.isArray(value.stock[scope]) ? value.stock[scope] : [])];
      for (const box of value.boxes && Array.isArray(value.boxes[scope]) ? value.boxes[scope] : []) if (box && Array.isArray(box.stock)) rows.push(...box.stock);
      if (scope === "yard") for (const container of value.containers || []) for (const box of container && Array.isArray(container.boxes) ? container.boxes : []) if (box && Array.isArray(box.stock)) rows.push(...box.stock);
      groups.push({ section, scope, rows });
    }
    return groups;
  }
  const scope = section === "triret" || section === "faux" ? user.userId : "shared";
  return [{ section, scope, rows: value }];
}
function validatedRowCount(locks, section, scope, rows, lockedRow) {
  const signature = JSON.stringify(lockedRow);
  return locks.some((lock) => lock.section === section && lock.scope === scope && JSON.stringify(lock.row) === signature) ? rows.filter((row) => JSON.stringify(row) === signature).length : 0;
}
function hasValidatedRowChanges(locks, section, currentValue, nextValue, user) {
  const currentGroups = rowGroups(section, currentValue, user);
  const nextGroups = rowGroups(section, nextValue, user);
  for (const lock of locks) {
    if (lock.section !== section) continue;
    const currentRows = currentGroups.find((group) => group.scope === lock.scope);
    const nextRows = nextGroups.find((group) => group.scope === lock.scope);
    const before = currentRows ? validatedRowCount(locks, section, lock.scope, currentRows.rows, lock.row) : 0;
    const after = nextRows ? validatedRowCount(locks, section, lock.scope, nextRows.rows, lock.row) : 0;
    if (after < before) return true;
  }
  return false;
}
function hasValidatedRowChangesExcept(locks, section, currentValue, nextValue, user, allowed) {
  const currentGroups = rowGroups(section, currentValue, user);
  const nextGroups = rowGroups(section, nextValue, user);
  for (const lock of locks) {
    if (lock.section !== section) continue;
    const ref = String(lock.row && lock.row[0] || "").trim().toUpperCase();
    if (allowed && allowed[lock.scope] && allowed[lock.scope].has(ref)) continue;
    const currentRows = currentGroups.find((group) => group.scope === lock.scope);
    const nextRows = nextGroups.find((group) => group.scope === lock.scope);
    const before = currentRows ? validatedRowCount(locks, section, lock.scope, currentRows.rows, lock.row) : 0;
    const after = nextRows ? validatedRowCount(locks, section, lock.scope, nextRows.rows, lock.row) : 0;
    if (after < before) return true;
  }
  return false;
}
function transferAllowance(transfers) {
  const allowed = {};
  for (const transfer of transfers || []) {
    const ref = String(transfer && transfer.ref || "").trim().toUpperCase();
    if (!ref) continue;
    for (const scope of [transfer.from, transfer.to]) {
      if (!LOGI_LOCATION_IDS.has(scope)) continue;
      if (!allowed[scope]) allowed[scope] = /* @__PURE__ */ new Set();
      allowed[scope].add(ref);
    }
  }
  return allowed;
}
function applyTransferValidation(state, currentValue, nextValue, transfers) {
  const rowsOf = /* @__PURE__ */ __name((value, scope) => value && value.stock && Array.isArray(value.stock[scope]) ? value.stock[scope] : [], "rowsOf");
  const findRow = /* @__PURE__ */ __name((value, scope, ref) => rowsOf(value, scope).find((row) => String(row && row[0] || "").trim().toUpperCase() === ref) || null, "findRow");
  const signature = /* @__PURE__ */ __name((row) => row ? JSON.stringify(row) : null, "signature");
  const isLocked = /* @__PURE__ */ __name((scope, row) => !!row && (state.rowLocks || []).some((lock) => lock.section === "logi" && lock.scope === scope && JSON.stringify(lock.row) === signature(row)), "isLocked");
  const items = [];
  for (const transfer of transfers || []) {
    if (!transfer || !LOGI_LOCATION_IDS.has(transfer.from) || !LOGI_LOCATION_IDS.has(transfer.to)) continue;
    const ref = String(transfer.ref || "").trim().toUpperCase();
    if (!ref) continue;
    const oldSource = findRow(currentValue, transfer.from, ref);
    const oldDestination = findRow(currentValue, transfer.to, ref);
    items.push({
      from: transfer.from,
      to: transfer.to,
      oldSourceSignature: signature(oldSource),
      oldDestinationSignature: signature(oldDestination),
      sourceWasValidated: isLocked(transfer.from, oldSource),
      destinationWasValidated: isLocked(transfer.to, oldDestination),
      newSource: findRow(nextValue, transfer.from, ref),
      newDestination: findRow(nextValue, transfer.to, ref)
    });
  }
  const stale = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (item.oldSourceSignature) stale.add(item.from + "\0" + item.oldSourceSignature);
    if (item.oldDestinationSignature) stale.add(item.to + "\0" + item.oldDestinationSignature);
  }
  state.rowLocks = (state.rowLocks || []).filter((lock) => !(lock.section === "logi" && stale.has(lock.scope + "\0" + JSON.stringify(lock.row))));
  const ensureLock = /* @__PURE__ */ __name((scope, row) => {
    if (!row) return;
    const sig = signature(row);
    const exists = (state.rowLocks || []).some((lock) => lock.section === "logi" && lock.scope === scope && JSON.stringify(lock.row) === sig);
    if (!exists) state.rowLocks.push({ section: "logi", scope, row: [...row] });
  }, "ensureLock");
  for (const item of items) {
    if (item.sourceWasValidated) ensureLock(item.from, item.newSource);
    if (item.sourceWasValidated || item.destinationWasValidated) ensureLock(item.to, item.newDestination);
  }
  for (const transfer of transfers || []) {
    if (!transfer || transfer.type !== "box") continue;
    const oldSource = findLogisticsBox(currentValue, transfer.fromBox);
    const newDestination = findLogisticsBox(nextValue, transfer.toBox);
    if (!oldSource || !newDestination) continue;
    for (const oldRow of oldSource.box.stock || []) {
      if (!isLocked(transfer.from, oldRow)) continue;
      const ref = String(oldRow[0] || "").trim().toUpperCase();
      const status = String(oldRow[3] || "Conforme");
      const destinationRow = newDestination.box.stock.find(row => String(row[0] || "").trim().toUpperCase() === ref && String(row[3] || "Conforme") === status);
      ensureLock(transfer.to, destinationRow);
    }
  }
}
function removeStaleRowLocks(locks, section, nextValue, user) {
  const nextGroups = rowGroups(section, nextValue, user);
  return locks.filter((lock) => {
    if (lock.section !== section) return true;
    const group = nextGroups.find((item) => item.scope === lock.scope);
    return group && group.rows.some((row) => JSON.stringify(row) === JSON.stringify(lock.row));
  });
}
async function ensureUserPrivateScope(env, user) {
  const sessions = await env.DB.prepare(
    "SELECT id FROM app_sessions WHERE user_id = ?"
  ).bind(user.userId).all();
  const legacyIds = (sessions.results || []).map((row) => row.id).filter((id) => id && id !== user.userId);
  if (!legacyIds.length) return;
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await env.DB.prepare("SELECT revision, state_json FROM app_state WHERE id = 'main'").first();
    if (!row) return;
    const state = readStoredAppState(row);
    let changed = false;
    if (!state.private[user.userId]) state.private[user.userId] = {};
    for (const legacyId of legacyIds) {
      const legacy = state.private[legacyId];
      if (legacy && typeof legacy === "object") {
        for (const section of Object.keys(PRIVATE_DATA_PAGES)) {
          if (!Array.isArray(legacy[section]) || !legacy[section].length) continue;
          const current = state.private[user.userId][section];
          state.private[user.userId][section] = Array.isArray(current) ? current.concat(legacy[section]) : legacy[section];
          changed = true;
        }
        delete state.private[legacyId];
        changed = true;
      }
      for (const lock of state.rowLocks) {
        if ((lock.section === "triret" || lock.section === "faux") && lock.scope === legacyId) {
          lock.scope = user.userId;
          changed = true;
        }
      }
    }
    if (!changed) return;
    const nextRevision = Number(row.revision) + 1;
    const result = await env.DB.prepare(
      "UPDATE app_state SET state_json = ?, revision = ?, updated_at = ? WHERE id = 'main' AND revision = ?"
    ).bind(JSON.stringify(state), nextRevision, (/* @__PURE__ */ new Date()).toISOString(), Number(row.revision)).run();
    if (Number(result.meta && result.meta.changes) === 1) return;
  }
  throw new Error("Could not migrate legacy private session data safely.");
}
// --- Reference catalog (DATAS) -------------------------------------------------
// Role-scoped Manager permissions and detailed session audit events are enabled.
// The `reference_catalog` table (migration 0010_reference_catalog.sql) is the
// source of truth for the DATAS referential. The legacy copy kept in
// app_state.shared.datas stays readable through /api/data but can no longer be
// modified through it. Only the master account may import or restore it.
var REFERENCE_CATALOG_MAX_ROWS = 20000;
var REFERENCE_CATALOG_SEARCH_LIMIT = 500;
function normalizeReference(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}
function referenceCell(row, index) {
  const value = Array.isArray(row) ? row[index] : row ? [row.reference, row.designation, row.type][index] : void 0;
  return value === null || value === void 0 ? "" : String(value);
}
function toCatalogRow(row) {
  return {
    reference: referenceCell(row, 0),
    designation: referenceCell(row, 1),
    type: referenceCell(row, 2)
  };
}
function parseReferenceRows(value) {
  if (!Array.isArray(value) || value.length > REFERENCE_CATALOG_MAX_ROWS) return null;
  const rows = [];
  for (const row of value) {
    if (Array.isArray(row)) {
      if (row.length > 32 || !row.every((item) => typeof item === "string" && item.length <= 4000 || typeof item === "number" && Number.isFinite(item) || item === null)) return null;
    } else if (!row || typeof row !== "object" || [row.reference, row.designation, row.type].some((item) => !(typeof item === "string" && item.length <= 4000 || typeof item === "number" && Number.isFinite(item) || item === null || item === void 0))) {
      return null;
    }
    rows.push(toCatalogRow(row));
  }
  return rows;
}
async function referenceChecksum(rows) {
  let payload = "";
  for (const row of rows) payload += `${row.reference}|${row.designation}|${row.type}`;
  return sha256(payload);
}
async function referenceCatalogAvailable(env) {
  const row = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'reference_catalog'"
  ).first();
  return !!row;
}
async function loadReferenceCatalog(env) {
  const rows = await env.DB.prepare(
    "SELECT reference, designation, type FROM reference_catalog ORDER BY position_origin ASC, id ASC"
  ).all();
  return (rows.results || []).map((row) => ({
    reference: row.reference || "",
    designation: row.designation || "",
    type: row.type || ""
  }));
}
async function requireMaster(request, env) {
  const user = await getSession(request, env);
  if (!user) return { response: jsonResponse({ error: "Authentication required." }, 401) };
  if (user.role !== "master") return { response: jsonResponse({ error: "Master permission required." }, 403) };
  return { user };
}
function escapeLikePattern(value) {
  return String(value).replace(/[\\%_]/g, (character) => `\\${character}`);
}
async function replaceReferenceCatalog(env, user, action, rows, metadata = {}) {
  const before = await loadReferenceCatalog(env);
  const checksumBefore = await referenceChecksum(before);
  const checksumAfter = await referenceChecksum(rows);
  const importId = crypto.randomUUID();
  const insertFor = (row, index) => env.DB.prepare(
    `INSERT INTO reference_catalog_staging
       (import_id, position_origin, reference, designation, type, reference_normalized)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).bind(importId, index, row.reference, row.designation, row.type, normalizeReference(row.reference));

  // Charger la zone de préparation par lots. Le catalogue actif reste intact
  // tant que tous les lots n'ont pas été écrits avec succès.
  for (let start = 0; start < rows.length; start += 400) {
    const chunk = rows.slice(start, start + 400).map((row, index) => insertFor(row, start + index));
    if (chunk.length) await env.DB.batch(chunk);
  }

  // D1 exécute ce batch dans une transaction : le catalogue n'est remplacé
  // que si l'insertion finale, l'historique et l'audit réussissent ensemble.
  const finalBatch = [
    env.DB.prepare("DELETE FROM reference_catalog"),
    env.DB.prepare(
      `INSERT INTO reference_catalog (reference, designation, type, position_origin, reference_normalized)
       SELECT reference, designation, type, position_origin, reference_normalized
       FROM reference_catalog_staging WHERE import_id = ? ORDER BY position_origin ASC`
    ).bind(importId),
    env.DB.prepare(
      `INSERT INTO reference_catalog_history
         (actor_user_id, actor_label, action, lines_before, lines_after, checksum_before, checksum_after, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      user.userId,
      user.id,
      action,
      before.length,
      rows.length,
      checksumBefore,
      checksumAfter,
      JSON.stringify({ ...metadata, checksumBefore, checksumAfter }).slice(0, 2e3)
    ),
    env.DB.prepare(
      `INSERT INTO audit_log
         (id, actor_user_id, actor_label, action, resource, outcome, metadata_json)
       VALUES (?, ?, ?, ?, 'reference_catalog', 'success', ?)`
    ).bind(
      crypto.randomUUID(),
      user.userId,
      user.id,
      action === "restore" ? "references.restore" : "references.import",
      JSON.stringify({ linesBefore: before.length, linesAfter: rows.length, ...metadata }).slice(0, 2e3)
    ),
    env.DB.prepare("DELETE FROM reference_catalog_staging WHERE import_id = ?").bind(importId)
  ];
  await env.DB.batch(finalBatch);
  return { linesBefore: before.length, linesAfter: rows.length, checksumBefore, checksumAfter };
}
function referencesPayload(rows) {
  return rows.map((row) => [row.reference || "", row.designation || "", row.type || ""]);
}
async function referencesApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;
  const isWrite = path === "/api/references/import" || path === "/api/references/restore";
  const isHistory = path === "/api/references/history";
  let user;
  if (isWrite || isHistory) {
    const auth = await requireMaster(request, env);
    if (auth.response) return auth.response;
    user = auth.user;
  } else {
    user = await getSession(request, env);
    if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  }
  if (!(await referenceCatalogAvailable(env))) {
    return jsonResponse({ error: "Reference catalog is not available. Apply migration 0010_reference_catalog.sql first." }, 503);
  }
  if (path === "/api/references") {
    if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
    const rows = await loadReferenceCatalog(env);
    const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
    const limitParam = url.searchParams.get("limit");
    const slice = limitParam === null ? rows.slice(offset) : rows.slice(offset, offset + Math.max(1, Math.min(REFERENCE_CATALOG_MAX_ROWS, Number(limitParam) || REFERENCE_CATALOG_MAX_ROWS)));
    return jsonResponse({ ok: true, count: rows.length, checksum: await referenceChecksum(rows), references: referencesPayload(slice) });
  }
  if (path === "/api/references/search") {
    if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
    const query = String(url.searchParams.get("q") || "").trim();
    const type = String(url.searchParams.get("type") || "").trim();
    const limit = Math.max(1, Math.min(REFERENCE_CATALOG_SEARCH_LIMIT, Number(url.searchParams.get("limit")) || 50));
    const conditions = [];
    const bindings = [];
    if (query) {
      const normalized = normalizeReference(query);
      const like = `%${escapeLikePattern(query)}%`;
      const parts = ["reference LIKE ? ESCAPE '\\'", "designation LIKE ? ESCAPE '\\'"];
      bindings.push(like, like);
      if (normalized) {
        parts.push("reference_normalized LIKE ? ESCAPE '\\'");
        bindings.push(`%${escapeLikePattern(normalized)}%`);
      }
      conditions.push(`(${parts.join(" OR ")})`);
    }
    if (type) {
      conditions.push("type LIKE ? ESCAPE '\\'");
      bindings.push(`%${escapeLikePattern(type)}%`);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    bindings.push(limit);
    const rows = await env.DB.prepare(
      `SELECT reference, designation, type FROM reference_catalog${where} ORDER BY position_origin ASC, id ASC LIMIT ?`
    ).bind(...bindings).all();
    const references = referencesPayload((rows.results || []).map((row) => ({ reference: row.reference || "", designation: row.designation || "", type: row.type || "" })));
    return jsonResponse({ ok: true, query, type: type || null, count: references.length, references });
  }
  if (path === "/api/references/lookup") {
    if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
    const raw = String(url.searchParams.get("reference") ?? url.searchParams.get("ref") ?? "").trim();
    if (!raw) return jsonResponse({ error: "Query parameter 'reference' is required." }, 400);
    const normalized = normalizeReference(raw);
    const rows = await env.DB.prepare(
      "SELECT reference, designation, type FROM reference_catalog WHERE reference_normalized = ? ORDER BY position_origin ASC, id ASC"
    ).bind(normalized).all();
    const matches = referencesPayload((rows.results || []).map((row) => ({ reference: row.reference || "", designation: row.designation || "", type: row.type || "" })));
    return jsonResponse({ ok: true, reference: raw, normalized, found: matches.length > 0, count: matches.length, matches });
  }
  if (isHistory) {
    if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
    const limit = Math.max(1, Math.min(REFERENCE_CATALOG_SEARCH_LIMIT, Number(url.searchParams.get("limit")) || 100));
    const action = String(url.searchParams.get("action") || "").trim();
    const rows = action ?
      await env.DB.prepare(
        `SELECT id, actor_user_id, actor_label, action, lines_before, lines_after, checksum_before, checksum_after, metadata_json, created_at
         FROM reference_catalog_history WHERE action = ? ORDER BY id DESC LIMIT ?`
      ).bind(action, limit).all() :
      await env.DB.prepare(
        `SELECT id, actor_user_id, actor_label, action, lines_before, lines_after, checksum_before, checksum_after, metadata_json, created_at
         FROM reference_catalog_history ORDER BY id DESC LIMIT ?`
      ).bind(limit).all();
    const history = (rows.results || []).map((row) => {
      let metadata = {};
      try {
        metadata = JSON.parse(row.metadata_json || "{}");
      } catch (error) {
        metadata = { detail: "Invalid history metadata" };
      }
      return {
        id: row.id,
        actorUserId: row.actor_user_id,
        actor: row.actor_label || "",
        action: row.action,
        linesBefore: Number(row.lines_before),
        linesAfter: Number(row.lines_after),
        checksumBefore: row.checksum_before,
        checksumAfter: row.checksum_after,
        metadata,
        createdAt: row.created_at
      };
    });
    return jsonResponse({ ok: true, count: history.length, history });
  }
  if (path === "/api/references/import") {
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
    if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
    const parsed = await readJson(request, 5 * 1024 * 1024);
    if (parsed.error) return parsed.error;
    const body = parsed.body;
    if (body && !Array.isArray(body) && body.mode !== void 0 && body.mode !== "replace") {
      return jsonResponse({ error: "Unsupported import mode. Only 'replace' is supported." }, 400);
    }
    const rawRows = Array.isArray(body) ? body : body && (body.rows ?? body.references ?? body.datas);
    const rows = parseReferenceRows(rawRows);
    if (!rows) return jsonResponse({ error: "Invalid reference rows. Expected [reference, designation, type] rows or {reference, designation, type} objects." }, 400);
    if (!rows.length && !(body && body.allowEmpty === true)) {
      return jsonResponse({ error: "Refusing to replace the reference catalog with an empty row set without allowEmpty." }, 400);
    }
    const metadata = { source: body && typeof body.source === "string" && body.source ? body.source.slice(0, 120) : "api" };
    const result = await replaceReferenceCatalog(env, user, "import", rows, metadata);
    return jsonResponse({ ok: true, action: "import", ...result });
  }
  if (path === "/api/references/restore") {
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
    if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
    let body = {};
    if (Number(request.headers.get("content-length") || 0) > 0) {
      const parsed = await readJson(request, 5 * 1024 * 1024);
      if (parsed.error) return parsed.error;
      body = parsed.body || {};
    }
    const explicit = Array.isArray(body) ? body : body.rows ?? body.references ?? body.datas;
    let rows;
    let metadata;
    if (explicit !== void 0 && explicit !== null) {
      rows = parseReferenceRows(explicit);
      if (!rows) return jsonResponse({ error: "Invalid reference rows. Expected [reference, designation, type] rows or {reference, designation, type} objects." }, 400);
      metadata = { source: body && typeof body.source === "string" && body.source ? body.source.slice(0, 120) : "request" };
    } else {
      const stateRow = await env.DB.prepare(
        "SELECT revision, state_json FROM app_state WHERE id = 'main'"
      ).first();
      if (!stateRow) return jsonResponse({ error: "Application data is not initialized." }, 503);
      const state = readStoredAppState(stateRow);
      rows = parseReferenceRows(state.shared.datas || []);
      if (!rows || !rows.length) return jsonResponse({ error: "No legacy DATAS references found in app_state.shared.datas to restore." }, 409);
      metadata = { source: "app_state.shared.datas", revision: Number(stateRow.revision) };
    }
    if (!rows.length && !(body && body.allowEmpty === true)) {
      return jsonResponse({ error: "Refusing to replace the reference catalog with an empty row set without allowEmpty." }, 400);
    }
    const result = await replaceReferenceCatalog(env, user, "restore", rows, metadata);
    return jsonResponse({ ok: true, action: "restore", ...result });
  }
  return jsonResponse({ error: "Not found." }, 404);
}
async function appDataApi(request, env) {
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  await ensureUserPrivateScope(env, user);
  if (request.method === "GET") {
    const row = await env.DB.prepare(
      "SELECT revision, state_json FROM app_state WHERE id = 'main'"
    ).first();
    if (!row) return jsonResponse({ error: "Application data is not initialized." }, 503);
    const state = readStoredAppState(row);
    const view = appStateView(state, user);
    const baselineJson = JSON.stringify({ shared: view.shared, private: { [user.userId]: view.private }, rowLocks: view.rowLocks });
    await env.DB.prepare(
      `INSERT INTO app_session_state (session_id, base_revision, baseline_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         base_revision = excluded.base_revision,
         baseline_json = excluded.baseline_json,
         updated_at = excluded.updated_at`
    ).bind(user.sessionId, Number(row.revision), baselineJson, (/* @__PURE__ */ new Date()).toISOString()).run();
    return jsonResponse({ revision: Number(row.revision), state: view });
  }
  if (request.method !== "PUT") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const parsed = await readJson(request, 5 * 1024 * 1024);
  if (parsed.error) return parsed.error;
  const body = parsed.body;
  if (!body || !Number.isSafeInteger(body.revision) || body.revision < 0 || !body.state || typeof body.state !== "object" || Array.isArray(body.state) || !body.state.shared || typeof body.state.shared !== "object" || Array.isArray(body.state.shared) || !body.state.private || typeof body.state.private !== "object" || Array.isArray(body.state.private)) {
    return jsonResponse({ error: "Invalid application data payload." }, 400);
  }
  const sharedKeys = Object.keys(body.state.shared);
  const privateKeys = Object.keys(body.state.private);
  if (sharedKeys.some((key) => !Object.prototype.hasOwnProperty.call(SHARED_DATA_PAGES, key)) || privateKeys.some((key) => !Object.prototype.hasOwnProperty.call(PRIVATE_DATA_PAGES, key))) {
    return jsonResponse({ error: "Unknown application data section." }, 400);
  }
  if (sharedKeys.some((key) => !hasPageAccess(user, SHARED_DATA_PAGES[key])) || privateKeys.some((key) => !hasPageAccess(user, PRIVATE_DATA_PAGES[key]))) {
    return jsonResponse({ error: "Page permission required." }, 403);
  }
  for (const key of sharedKeys) {
    const value = body.state.shared[key];
    const valid = key === "rebut" ? validRebutRows(value) : key === "logi" ? validLogistics(value) : validRows(value);
    if (!valid) return jsonResponse({ error: `Invalid ${key} data.` }, 400);
  }
  for (const key of privateKeys) {
    if (!validRows(body.state.private[key])) return jsonResponse({ error: `Invalid ${key} data.` }, 400);
  }
  const sessionState = await env.DB.prepare(
    "SELECT base_revision, baseline_json FROM app_session_state WHERE session_id = ?"
  ).bind(user.sessionId).first();
  if (!sessionState || Number(sessionState.base_revision) !== body.revision) {
    return jsonResponse({ error: "Application data changed in this session. Reload before saving." }, 409);
  }
  const baseline = readStoredAppState({ state_json: sessionState.baseline_json });
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await env.DB.prepare(
      "SELECT revision, state_json FROM app_state WHERE id = 'main'"
    ).first();
    if (!row) return jsonResponse({ error: "Application data is not initialized." }, 503);
    const state = readStoredAppState(row);
    if (!state.private[user.userId]) state.private[user.userId] = {};
    const currentView = appStateView(state, user);
    const baselinePrivate = baseline.private[user.userId] || {};
    const previousLogistics = state.shared.logi || {};
    const nextTransfers = body.state.shared.logi && body.state.shared.logi.transfers;
    if (sharedKeys.includes("logi") && removesTransfers(previousLogistics.transfers, nextTransfers)) {
      return jsonResponse({ error: "Logistics transfer history cannot be changed or removed." }, 403);
    }
    const addedTransfers = sharedKeys.includes("logi") && Array.isArray(nextTransfers) ? insertedTransfers(previousLogistics.transfers, nextTransfers) : [];
    if (sharedKeys.includes("logi") && !validNewBoxTransfers(previousLogistics, body.state.shared.logi, addedTransfers)) return jsonResponse({ error: "Invalid box transfer operation." }, 400);
    const removedBoxes = sharedKeys.includes("logi") ? removedLogisticsBoxes(previousLogistics, body.state.shared.logi) : [];
    const transferredBoxIds = new Set(addedTransfers.filter(transfer => transfer && transfer.type === "arrival").map(transfer => transfer.fromBox));
    const deletedBoxes = removedBoxes.filter(item => !transferredBoxIds.has(item.box.id));
    if (deletedBoxes.some(item => (item.box.stock || []).length > 0)) {
      return jsonResponse({ error: "A box containing stock cannot be deleted. Transfer or empty it first." }, 403);
    }
    if (deletedBoxes.length && user.role !== "master" && user.permissions.deleteLogiBox !== true) {
      return jsonResponse({ error: "Permission to delete logistics boxes is required." }, 403);
    }
    if (addedTransfers.some(transfer => transfer && (transfer.type === "box" || transfer.type === "arrival")) && user.permissions.editValidatedRows !== true) {
      for (const transfer of addedTransfers.filter(item => item && (item.type === "box" || item.type === "arrival"))) {
        const source = findLogisticsBox(previousLogistics, transfer.fromBox);
        if (source && (state.rowLocks || []).some(lock => lock.section === "logi" && lock.scope === transfer.from && source.box.stock.some(row => JSON.stringify(row) === JSON.stringify(lock.row)))) {
          return jsonResponse({ error: "A box contains validated rows and cannot be transferred without the required permission." }, 403);
        }
      }
    }
    if (addedTransfers.length && user.role !== "master" && user.permissions.transferStock !== true) {
      return jsonResponse({ error: "Permission to transfer logistics stock is required." }, 403);
    }
    const allowedTransferRows = addedTransfers.length ? transferAllowance(addedTransfers) : null;
    const changedSections = [];
    for (const key of sharedKeys) {
      const nextValue = body.state.shared[key];
      const baseValue = baseline.shared[key];
      const currentValue = currentView.shared[key];
      if (JSON.stringify(nextValue) === JSON.stringify(baseValue)) continue;
      if (JSON.stringify(currentValue) !== JSON.stringify(baseValue) && JSON.stringify(currentValue) !== JSON.stringify(nextValue)) {
        return jsonResponse({ error: `The ${key} data changed in another session. Reload before saving.` }, 409);
      }
      if (JSON.stringify(currentValue) === JSON.stringify(nextValue)) continue;
      if (key === "datas") {
        return jsonResponse({ error: "The DATAS reference catalog can no longer be modified through /api/data. Use the master-only /api/references/import or /api/references/restore endpoints." }, 403);
      }
      if (user.permissions.editValidatedRows !== true) {
        const blocked = key === "logi" && allowedTransferRows ? hasValidatedRowChangesExcept(state.rowLocks, key, currentValue, nextValue, user, allowedTransferRows) : hasValidatedRowChanges(state.rowLocks, key, currentValue, nextValue, user);
        if (blocked) return jsonResponse({ error: "Permission to modify validated rows is required." }, 403);
      }
      if (user.permissions.deleteRows !== true && rowDeletionDetected(key, currentValue, nextValue)) {
        return jsonResponse({ error: "Permission to delete rows in shared tables is required." }, 403);
      }
      state.shared[key] = nextValue;
      if (key === "logi" && addedTransfers.length) applyTransferValidation(state, currentValue, nextValue, addedTransfers);
      if (user.permissions.editValidatedRows === true) {
        state.rowLocks = removeStaleRowLocks(state.rowLocks, key, nextValue, user);
      }
      changedSections.push(key);
    }
    for (const key of privateKeys) {
      const nextValue = body.state.private[key];
      const baseValue = baselinePrivate[key];
      const currentValue = currentView.private[key];
      if (JSON.stringify(nextValue) === JSON.stringify(baseValue)) continue;
      if (JSON.stringify(currentValue) !== JSON.stringify(baseValue) && JSON.stringify(currentValue) !== JSON.stringify(nextValue)) {
        return jsonResponse({ error: `The ${key} data changed in another session. Reload before saving.` }, 409);
      }
      if (JSON.stringify(currentValue) === JSON.stringify(nextValue)) continue;
      if (hasValidatedRowChanges(state.rowLocks, key, currentValue, nextValue, user) && user.permissions.editValidatedRows !== true) {
        return jsonResponse({ error: "Permission to modify validated rows is required." }, 403);
      }
      if (key !== "triret" && user.permissions.deleteRows !== true && rowDeletionDetected(key, currentValue, nextValue)) {
        return jsonResponse({ error: "Permission to delete rows in tables other than Tri/Ret is required." }, 403);
      }
      state.private[user.userId][key] = nextValue;
      if (user.permissions.editValidatedRows === true) {
        state.rowLocks = removeStaleRowLocks(state.rowLocks, key, nextValue, user);
      }
      changedSections.push(key);
    }
    const nextRevision = Number(row.revision) + 1;
    if (!changedSections.length) {
      const refreshed = await env.DB.prepare(
        `UPDATE app_session_state SET base_revision = ?, baseline_json = ?, updated_at = ?
         WHERE session_id = ? AND base_revision = ?`
      ).bind(Number(row.revision), sessionState.baseline_json, (/* @__PURE__ */ new Date()).toISOString(), user.sessionId, body.revision).run();
      if (Number(refreshed.meta && refreshed.meta.changes) === 1) {
        return jsonResponse({ ok: true, revision: Number(row.revision) });
      }
      return jsonResponse({ error: "Application data changed in this session. Reload before saving." }, 409);
    }
    const nextBaseline = readStoredAppState({ state_json: sessionState.baseline_json });
    for (const section of changedSections) {
      if (Object.prototype.hasOwnProperty.call(SHARED_DATA_PAGES, section)) {
        nextBaseline.shared[section] = state.shared[section];
      } else {
        nextBaseline.private[user.userId][section] = state.private[user.userId][section];
      }
    }
    nextBaseline.rowLocks = appStateView(state, user).rowLocks;
    const nextBaselineJson = JSON.stringify(nextBaseline);
    const stateJson = JSON.stringify(state);
    if (new TextEncoder().encode(stateJson).length > 5 * 1024 * 1024) {
      return jsonResponse({ error: "Application data is too large." }, 413);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const statements = [
      env.DB.prepare(
        `UPDATE app_state SET state_json = ?, revision = ?, updated_at = ?
         WHERE id = 'main' AND revision = ?
           AND EXISTS (SELECT 1 FROM app_session_state WHERE session_id = ? AND base_revision = ?)`
      ).bind(stateJson, nextRevision, now, Number(row.revision), user.sessionId, body.revision),
      env.DB.prepare(
        `UPDATE app_session_state SET base_revision = ?, baseline_json = ?, updated_at = ?
         WHERE session_id = ? AND base_revision = ?
           AND EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(nextRevision, nextBaselineJson, now, user.sessionId, body.revision, nextRevision, stateJson)
    ];
    const transferAuditResourceId = (transfer) => {
      if (!transfer || typeof transfer !== "object") return "transfer:unknown";
      if (transfer.type === "box") return `${String(transfer.fromBox || "box:unknown")} -> ${String(transfer.toBox || "box:unknown")}`;
      if (transfer.type === "arrival") return `arrival:${String(transfer.toArrival || transfer.fromBox || "unknown")}`;
      if (transfer.type === "arrival-assigned") return `arrival-assigned:${String(transfer.fromBox || "unknown")} -> ${String(transfer.toBox || "unknown")}`;
      return `transfer:${String(transfer.ref || transfer.fromBox || "unknown")}`;
    };
    const addConditionalAudit = /* @__PURE__ */ __name((action, resource, resourceId, metadata) => statements.push(
      env.DB.prepare(
        `INSERT INTO audit_log
          (id, actor_user_id, actor_label, action, resource, resource_id, outcome, metadata_json)
         SELECT ?, ?, ?, ?, ?, ?, 'success', ?
         WHERE EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(
        crypto.randomUUID(),
        user.userId,
        user.id,
        action,
        resource,
        resourceId,
        JSON.stringify(metadata).slice(0, 2e3),
        nextRevision,
        stateJson
      )
    ), "addConditionalAudit");
    for (const section of changedSections) addConditionalAudit("data.update", "application_data", section, {});
    for (const transfer of addedTransfers.slice(0, 100)) {
      addConditionalAudit("logistics.transfer", "logistics", transferAuditResourceId(transfer), {
        type: transfer.type || "reference",
        from: transfer.from,
        to: transfer.to,
        fromBox: transfer.fromBox || null,
        toBox: transfer.toBox || null,
        rows: transfer.rows || null,
        quantity: Number(transfer.qty)
      });
    }
    for (const item of deletedBoxes.slice(0, 100)) {
      addConditionalAudit("logistics.box_deleted", "logistics", item.box.id, {
        location: item.location,
        number: item.box.number,
        containerId: item.containerId || null
      });
    }
    const results = await env.DB.batch(statements);
    if (!results[0] || !results[0].meta || Number(results[0].meta.changes) !== 1) continue;
    if (!results[1] || !results[1].meta || Number(results[1].meta.changes) !== 1) {
      return jsonResponse({ error: "Application data changed in this session. Reload before saving." }, 409);
    }
    return jsonResponse({ ok: true, revision: nextRevision });
  }
  return jsonResponse({ error: "Application data changed in another session. Reload before saving." }, 409);
}
async function dataRevisionApi(request, env) {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, 405);
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  const row = await env.DB.prepare(
    "SELECT revision FROM app_state WHERE id = 'main'"
  ).first();
  if (!row) return jsonResponse({ error: "Application data is not initialized." }, 503);
  return jsonResponse({ revision: Number(row.revision) });
}
function getValidationRows(state, user, section, scope) {
  if (section === "triret" || section === "faux") {
    if (scope !== "session") return null;
    return state.private[user.userId] && state.private[user.userId][section] || [];
  }
  if (section === "rebut") {
    if (scope !== "shared") return null;
    return (state.shared.rebut || []).map((item) => item.row);
  }
  if (section === "mois") {
    if (scope !== "shared") return null;
    return state.shared.mois || [];
  }
  if (section === "logi" && LOGI_LOCATION_IDS.has(scope)) {
    const value = state.shared.logi || {};
    const rows = [...(value.stock && Array.isArray(value.stock[scope]) ? value.stock[scope] : [])];
    for (const box of value.boxes && Array.isArray(value.boxes[scope]) ? value.boxes[scope] : []) if (box && Array.isArray(box.stock)) rows.push(...box.stock);
    if (scope === "yard") for (const container of value.containers || []) for (const box of container && Array.isArray(container.boxes) ? container.boxes : []) if (box && Array.isArray(box.stock)) rows.push(...box.stock);
    return rows;
  }
  return null;
}
async function rowValidationApi(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  await ensureUserPrivateScope(env, user);
  const parsed = await readJson(request, 32 * 1024);
  if (parsed.error) return parsed.error;
  const body = parsed.body;
  const page = body && (body.section === "datas" ? "ref" : body.section);
  if (!body || !["triret", "faux", "rebut", "mois", "datas", "logi"].includes(body.section) || !hasPageAccess(user, page) || typeof body.scope !== "string" || !Number.isSafeInteger(body.index) || body.index < 0 || typeof body.validated !== "boolean" || !validRows([body.row], 1)) {
    return jsonResponse({ error: "Invalid row validation request." }, 400);
  }
  if ((body.section === "triret" || body.section === "faux") && body.scope !== "session" || ["rebut", "mois", "datas"].includes(body.section) && body.scope !== "shared" || body.section === "logi" && !LOGI_LOCATION_IDS.has(body.scope)) {
    return jsonResponse({ error: "Invalid row validation scope." }, 400);
  }
  if (!body.validated && !isManagerRole(user.role) && user.permissions.editValidatedRows !== true) {
    return jsonResponse({ error: "Permission to modify validated rows is required." }, 403);
  }
  const scope = body.section === "triret" || body.section === "faux" ? user.userId : body.scope;
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await env.DB.prepare(
      "SELECT revision, state_json FROM app_state WHERE id = 'main'"
    ).first();
    if (!row) return jsonResponse({ error: "Application data is not initialized." }, 503);
    const state = readStoredAppState(row);
    let selectedRow;
    if (body.section === "datas") {
      const catalogRow = await env.DB.prepare(
        "SELECT reference, designation, type FROM reference_catalog WHERE position_origin = ?"
      ).bind(body.index).first();
      selectedRow = catalogRow ? [catalogRow.reference || "", catalogRow.designation || "", catalogRow.type || ""] : null;
    } else {
      const rows = getValidationRows(state, user, body.section, body.scope);
      selectedRow = rows && rows[body.index];
    }
    if (!selectedRow || JSON.stringify(selectedRow) !== JSON.stringify(body.row)) {
      return jsonResponse({ error: "The selected row changed. Reload before validating it." }, 409);
    }
    const existingIndex = state.rowLocks.findIndex(
      (lock) => lock.section === body.section && lock.scope === scope && JSON.stringify(lock.row) === JSON.stringify(body.row)
    );
    if (body.validated && existingIndex !== -1 || !body.validated && existingIndex === -1) {
      return jsonResponse({ ok: true, validated: body.validated, revision: Number(row.revision) });
    }
    if (body.validated) {
      state.rowLocks.push({ section: body.section, scope, row: body.row });
    } else {
      state.rowLocks.splice(existingIndex, 1);
    }
    const nextRevision = Number(row.revision) + 1;
    const stateJson = JSON.stringify(state);
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const view = appStateView(state, user);
    const baselineJson = JSON.stringify({
      shared: view.shared,
      private: { [user.userId]: view.private },
      rowLocks: view.rowLocks
    });
    const sessionState = await env.DB.prepare(
      "SELECT base_revision FROM app_session_state WHERE session_id = ?"
    ).bind(user.sessionId).first();
    const statements = [
      env.DB.prepare(
        `UPDATE app_state SET state_json = ?, revision = ?, updated_at = ?
         WHERE id = 'main' AND revision = ?`
      ).bind(stateJson, nextRevision, now, Number(row.revision))
    ];
    if (sessionState) {
      statements.push(env.DB.prepare(
        `UPDATE app_session_state SET base_revision = ?, baseline_json = ?, updated_at = ?
         WHERE session_id = ? AND base_revision = ?
           AND EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(nextRevision, baselineJson, now, user.sessionId, Number(sessionState.base_revision), nextRevision, stateJson));
    }
    statements.push(env.DB.prepare(
      `INSERT INTO audit_log
        (id, actor_user_id, actor_label, action, resource, resource_id, outcome, metadata_json)
       SELECT ?, ?, ?, 'row.validation', ?, ?, 'success', ?
       WHERE EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
    ).bind(
      crypto.randomUUID(),
      user.userId,
      user.id,
      body.section,
      body.scope,
      JSON.stringify({ validated: body.validated, row: body.row.slice(0, 4) }),
      nextRevision,
      stateJson
    ));
    const results = await env.DB.batch(statements);
    if (!results[0] || !results[0].meta || Number(results[0].meta.changes) !== 1) continue;
    return jsonResponse({ ok: true, validated: body.validated, revision: nextRevision });
  }
  return jsonResponse({ error: "Application data changed in another session. Reload before validating the row." }, 409);
}
async function monthlySynthesisApi(request, env) {
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);
  if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
  const user = await getSession(request, env);
  if (!user) return jsonResponse({ error: "Authentication required." }, 401);
  await ensureUserPrivateScope(env, user);
  if (!hasPageAccess(user, "triret")) return jsonResponse({ error: "Tri/Ret page permission required." }, 403);
  const parsed = await readJson(request, 5 * 1024 * 1024);
  if (parsed.error) return parsed.error;
  const body = parsed.body;
  if (!body || typeof body.operationId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.operationId) || typeof body.date !== "string" || !/^\d{2}\/\d{2}\/\d{4}$/.test(body.date) || !Array.isArray(body.sourceRows) || !validRows(body.sourceRows) || body.sourceRows.some((row) => row.length !== 9)) {
    return jsonResponse({ error: "Invalid monthly synthesis request." }, 400);
  }
  const [day, month, year] = body.date.split("/").map(Number);
  const parsedDate = new Date(Date.UTC(year, month - 1, day));
  if (parsedDate.getUTCFullYear() !== year || parsedDate.getUTCMonth() !== month - 1 || parsedDate.getUTCDate() !== day) {
    return jsonResponse({ error: "Invalid monthly synthesis date." }, 400);
  }
  const priorOperation = await env.DB.prepare(
    "SELECT user_id FROM monthly_synthesis_ops WHERE operation_id = ?"
  ).bind(body.operationId).first();
  if (priorOperation) {
    if (priorOperation.user_id !== user.userId) return jsonResponse({ error: "Operation identifier already used." }, 409);
    return jsonResponse({ ok: true, duplicate: true });
  }
  if (!body.sourceRows.some((row) => String(row[0] || "").trim())) {
    return jsonResponse({ error: "No Tri/Ret rows to synthesize." }, 400);
  }
  const sessionState = await env.DB.prepare(
    "SELECT base_revision, baseline_json FROM app_session_state WHERE session_id = ?"
  ).bind(user.sessionId).first();
  if (!sessionState) {
    return jsonResponse({ error: "Application data changed in this session. Reload before generating the synthesis." }, 409);
  }
  const baseline = readStoredAppState({ state_json: sessionState.baseline_json });
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await env.DB.prepare(
      "SELECT revision, state_json FROM app_state WHERE id = 'main'"
    ).first();
    if (!row) return jsonResponse({ error: "Application data is not initialized." }, 503);
    const state = readStoredAppState(row);
    if (!state.private[user.userId]) state.private[user.userId] = {};
    const currentRows = state.private[user.userId].triret || [];
    const remainingRows = [...currentRows];
    const normalizedRow = /* @__PURE__ */ __name((source) => Array.from({ length: 9 }, (_, index) => source[index] ?? ""), "normalizedRow");
    for (const source of body.sourceRows) {
      const sourceJson = JSON.stringify(normalizedRow(source));
      const index = remainingRows.findIndex((current) => JSON.stringify(normalizedRow(current)) === sourceJson);
      if (index !== -1) remainingRows.splice(index, 1);
    }
    if (user.permissions.editValidatedRows !== true && hasValidatedRowChanges(state.rowLocks, "triret", currentRows, remainingRows, user)) {
      return jsonResponse({ error: "Permission to modify validated rows is required." }, 403);
    }
    const merged = mergeMonthlySynthesis(state.shared.mois || [], body.sourceRows, body.date);
    if (user.permissions.editValidatedRows !== true && hasValidatedRowChanges(state.rowLocks, "mois", state.shared.mois || [], merged.rows, user)) {
      return jsonResponse({ error: "Permission to modify validated rows is required." }, 403);
    }
    state.shared.mois = merged.rows;
    state.private[user.userId].triret = remainingRows;
    if (user.permissions.editValidatedRows === true) {
      state.rowLocks = removeStaleRowLocks(state.rowLocks, "triret", remainingRows, user);
      state.rowLocks = removeStaleRowLocks(state.rowLocks, "mois", merged.rows, user);
    }
    const nextRevision = Number(row.revision) + 1;
    baseline.private[user.userId] = baseline.private[user.userId] || {};
    baseline.private[user.userId].triret = remainingRows;
    if (hasPageAccess(user, "mois")) baseline.shared.mois = merged.rows;
    baseline.rowLocks = appStateView(state, user).rowLocks;
    const baselineJson = JSON.stringify(baseline);
    const stateJson = JSON.stringify(state);
    if (new TextEncoder().encode(stateJson).length > 5 * 1024 * 1024) {
      return jsonResponse({ error: "Application data is too large." }, 413);
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const results = await env.DB.batch([
      env.DB.prepare(
        `UPDATE app_state SET state_json = ?, revision = ?, updated_at = ?
         WHERE id = 'main' AND revision = ?`
      ).bind(stateJson, nextRevision, now, Number(row.revision)),
      env.DB.prepare(
        `UPDATE app_session_state SET base_revision = ?, baseline_json = ?, updated_at = ?
         WHERE session_id = ? AND base_revision = ?
           AND EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(nextRevision, baselineJson, now, user.sessionId, Number(sessionState.base_revision), nextRevision, stateJson),
      env.DB.prepare(
        `INSERT INTO monthly_synthesis_ops
          (operation_id, user_id, created_at, source_session_id, synthesis_date, source_rows_json)
         SELECT ?, ?, ?, ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(
        body.operationId,
        user.userId,
        now,
        user.sessionId,
        body.date,
        JSON.stringify(body.sourceRows).slice(0, 5 * 1024 * 1024),
        nextRevision,
        stateJson
      ),
      env.DB.prepare(
        `INSERT INTO audit_log
          (id, actor_user_id, actor_label, action, resource, resource_id, outcome, metadata_json)
         SELECT ?, ?, ?, 'synthesis.generate', 'monthly_synthesis', ?, 'success', ?
         WHERE EXISTS (SELECT 1 FROM app_state WHERE id = 'main' AND revision = ? AND state_json = ?)`
      ).bind(
        crypto.randomUUID(),
        user.userId,
        user.id,
        body.operationId,
        JSON.stringify({ created: merged.created, accumulated: merged.accumulated, sourceSessionId: user.sessionId, date: body.date }),
        nextRevision,
        stateJson
      )
    ]);
    if (!results[0] || !results[0].meta || Number(results[0].meta.changes) !== 1) continue;
    return jsonResponse({
      ok: true,
      duplicate: false,
      revision: nextRevision,
      created: merged.created,
      accumulated: merged.accumulated
    });
  }
  return jsonResponse({ error: "Application data changed in another session. Reload before generating the synthesis." }, 409);
}

async function logisticsQrApi(request, env) {
  const url = new URL(request.url);
  try {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS logistics_qr_snapshots (token TEXT PRIMARY KEY, payload_json TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL)`).run();
  } catch (error) {
    return jsonResponse({ error: "Temporary QR storage is unavailable." }, 503);
  }
  if (request.method === "POST" && url.pathname === "/api/logistics/qr") {
    const user = await getSession(request, env);
    if (!user) return jsonResponse({ error: "Authentication required." }, 401);
    if (!sameOrigin(request)) return jsonResponse({ error: "Origin not allowed." }, 403);
    const parsed = await readJson(request, 512 * 1024);
    if (parsed.error) return parsed.error;
    const payload = parsed.body?.payload;
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.content) || payload.content.length > 10000) return jsonResponse({ error: "Invalid QR payload." }, 400);
    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const created = new Date();
    const expires = new Date(created.getTime() + 24 * 60 * 60 * 1000);
    await env.DB.prepare("INSERT INTO logistics_qr_snapshots (token, payload_json, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(token, JSON.stringify(payload), created.toISOString(), expires.toISOString()).run();
    await env.DB.prepare("DELETE FROM logistics_qr_snapshots WHERE expires_at < ?").bind(created.toISOString()).run();
    return jsonResponse({ url: `${url.origin}/api/logistics/qr/${token}`, expiresAt: expires.toISOString() }, 201);
  }
  const match = url.pathname.match(/^\/api\/logistics\/qr\/([a-f0-9]{64})$/);
  if (request.method === "GET" && match) {
    const row = await env.DB.prepare("SELECT payload_json, expires_at FROM logistics_qr_snapshots WHERE token = ?").bind(match[1]).first();
    if (!row || row.expires_at <= new Date().toISOString()) return new Response("<h1>QR expiré ou introuvable</h1><p>Veuillez scanner une étiquette plus récente.</p>", { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    let payload;
    try { payload = JSON.parse(row.payload_json); } catch { return new Response("Données invalides", { status: 500 }); }
    const esc = value => String(value ?? "").replace(/[&<>\"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
    const rows = payload.content.map(item => `<tr><td>${esc(item.reference)}</td><td>${esc(item.designation)}</td><td>${Number(item.quantity) || 0}</td><td>${esc(item.etat)}</td></tr>`).join("");
    const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contenu box ${esc(payload.box)}</title><style>body{font:16px system-ui,sans-serif;margin:0;padding:20px;background:#f5f6f8;color:#20242a}.card{max-width:900px;margin:auto;background:white;padding:20px;border-radius:14px;box-shadow:0 2px 14px #0001}h1{margin:0 0 8px}p{color:#555}table{border-collapse:collapse;width:100%;margin-top:20px}th,td{padding:10px;border:1px solid #ddd;text-align:left}th{background:#f1f3f5}.expire{font-size:12px}</style><main class="card"><h1>Box ${esc(payload.box)}</h1><p>${esc(payload.address)}</p><p class="expire">Copie temporaire — expire le ${new Date(row.expires_at).toLocaleString("fr-FR")}</p><table><thead><tr><th>Référence</th><th>Désignation</th><th>Quantité</th><th>État</th></tr></thead><tbody>${rows || '<tr><td colspan="4">Box vide</td></tr>'}</tbody></table></main></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  }
  return jsonResponse({ error: "Not found." }, 404);
}

async function route(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/api/logistics/qr" || url.pathname.startsWith("/api/logistics/qr/")) return logisticsQrApi(request, env);
  if (url.pathname === "/api/health" && request.method === "GET") {
    return jsonResponse({ ok: true, service: "synthese-qualite-api", stage: "server-data" });
  }
  if (url.pathname === "/api/data") return appDataApi(request, env);
  if (url.pathname === "/api/data/revision") return dataRevisionApi(request, env);
  if (url.pathname === "/api/data/row-validation") return rowValidationApi(request, env);
  if (url.pathname === "/api/data/monthly-synthesis") return monthlySynthesisApi(request, env);
  if (url.pathname === "/api/references" || url.pathname.startsWith("/api/references/")) return referencesApi(request, env);
  if (url.pathname === "/api/recovery/verify") return verifyRecoveryPin(request, env);
  if (url.pathname === "/api/auth/bootstrap") return bootstrapManager(request, env);
  if (url.pathname === "/api/auth/login") return login(request, env);
  if (url.pathname === "/api/auth/session") return authSession(request, env);
  if (url.pathname === "/api/auth/logout") return logout(request, env);
  if (url.pathname === "/api/users") {
    if (request.method === "POST") return createUser(request, env);
    return listUsers(request, env);
  }
  if (url.pathname.startsWith("/api/users/")) {
    let loginName;
    try {
      loginName = decodeURIComponent(url.pathname.slice("/api/users/".length));
    } catch (error) {
      return jsonResponse({ error: "Invalid user identifier." }, 400);
    }
    if (!loginName || loginName.length > 20) return jsonResponse({ error: "Invalid user identifier." }, 400);
    if (request.method === "DELETE") return deleteUser(request, env, loginName);
    return updateUser(request, env, loginName);
  }
  if (url.pathname === "/api/audit") return auditApi(request, env);
  if (url.pathname === "/api/audit/event") return auditEventApi(request, env);
  if (url.pathname === "/api/audit/export") return auditExportApi(request, env);
  if (url.pathname === "/api/authorize") return authorize(request, env);
  return jsonResponse({ error: "Not found." }, 404);
}
var index_default = {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith("/api/")) {
      if (!env.ASSETS) return jsonResponse({ error: "Static assets are not configured." }, 503);
      const assetResponse = await env.ASSETS.fetch(request);
      const headers = new Headers(assetResponse.headers);
      headers.set("x-content-type-options", "nosniff");
      headers.set("x-frame-options", "DENY");
      headers.set("referrer-policy", "no-referrer");
      headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
      headers.set("permissions-policy", "camera=(self), microphone=(), geolocation=(), payment=()");
      headers.set("cross-origin-opener-policy", "same-origin");
      return new Response(assetResponse.body, { status: assetResponse.status, statusText: assetResponse.statusText, headers });
    }
    if (!env.DB) return jsonResponse({ error: "Database is not configured." }, 503);
    try {
      return await route(request, env);
    } catch (error) {
      console.error("Request failed.", error);
      return jsonResponse({ error: "Internal service error." }, 500);
    }
  }
};
export {
  index_default as default
};

