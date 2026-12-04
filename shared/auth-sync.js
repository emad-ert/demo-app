window.EduSync = (function () {
  'use strict';

  const API_BASE = 'https://demo-api.emad-edu.ir';
  const STORAGE_KEY = 'gmc_v4_student_profile';
  const HASH_KEY = 'gmc_v4_student_hash';
  const SALT = 'EMAD_EDU_AZADEGAN_2026_SALT';

  function normalizeDigits(str) {
    return String(str || '')
      .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/\D/g, '');
  }

  async function hashNationalId(rawId) {
    const clean = normalizeDigits(rawId);
    if (clean.length !== 10) throw new Error('کد ملی باید دقیقاً ۱۰ رقم باشد.');
    const data = new TextEncoder().encode(`${SALT}:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  function getSavedHash() {
    return localStorage.getItem(HASH_KEY) || '';
  }

  function loadLocalProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveLocalProfile(p) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch (e) {}
  }

  async function loginWithNationalId(rawId, name) {
    const hash = await hashNationalId(rawId);
    localStorage.setItem(HASH_KEY, hash);

    try {
      const res = await fetch(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash, name })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok && data.profile) {
          saveLocalProfile(data.profile);
          return { ok: true, online: true, profile: data.profile };
        }
      }
    } catch (e) {}

    const fallback = loadLocalProfile() || {
      name: name || 'دانش‌آموز', xp: 0, level: 1, coins: 20,
      completedStages: [], completedFractionStages: [],
      ownedAvatars: ['astronaut'], equippedAvatar: 'astronaut', mastery: {}
    };
    if (name) fallback.name = name;
    saveLocalProfile(fallback);
    return { ok: true, online: false, profile: fallback };
  }

  async function syncNow() {
    const hash = getSavedHash();
    const profile = loadLocalProfile();
    if (!hash || !profile || !navigator.onLine) return false;
    try {
      const res = await fetch(`${API_BASE}/api/sync`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash, profile })
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async function submitExam(report) {
    const hash = getSavedHash();
    if (!hash || !navigator.onLine) return false;
    try {
      const res = await fetch(`${API_BASE}/api/exam`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hash, report })
      });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  async function fetchLeaderboard() {
    const res = await fetch(`${API_BASE}/api/leaderboard`);
    if (!res.ok) return [];
    const data = await res.json();
    return data.leaderboard || [];
  }

  function logout() {
    localStorage.removeItem(HASH_KEY);
    localStorage.removeItem(STORAGE_KEY);
  }

  window.addEventListener('online', () => { syncNow(); });

  return {
    API_BASE,
    normalizeDigits,
    hashNationalId,
    getSavedHash,
    loadLocalProfile,
    saveLocalProfile,
    loginWithNationalId,
    syncNow,
    submitExam,
    fetchLeaderboard,
    logout
  };
})();