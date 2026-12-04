export default {
  async fetch(request, env) {
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Teacher-Key',
      'Content-Type': 'application/json; charset=utf-8'
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    const url = new URL(request.url);
    const path = url.pathname;
    const TEACHER_KEY = env.TEACHER_KEY || 'emad1405';

    try {
      // ۱. ورود یا ثبت‌نام با هش کد ملی
      if (path === '/api/login' && request.method === 'POST') {
        const { hash, name } = await request.json();
        if (!hash || hash.length < 16) {
          return new Response(JSON.stringify({ ok: false, error: 'کد نامعتبر است' }), { status: 400, headers: corsHeaders });
        }

        const key = `student:${hash}`;
        const existing = await env.MATH_KV.get(key, { type: 'json' });

        if (existing) {
          if (name && name.trim().length >= 2) existing.name = name.trim();
          existing.lastSeen = new Date().toISOString();
          await env.MATH_KV.put(key, JSON.stringify(existing));
          return new Response(JSON.stringify({ ok: true, isNew: false, profile: existing }), { headers: corsHeaders });
        }

        const newProfile = {
          name: (name || 'دانش‌آموز').trim(),
          xp: 0,
          level: 1,
          coins: 20,
          completedStages: [],
          completedFractionStages: [],
          ownedAvatars: ['astronaut'],
          equippedAvatar: 'astronaut',
          mastery: {},
          exams: [],
          updatedAt: new Date().toISOString()
        };
        await env.MATH_KV.put(key, JSON.stringify(newProfile));
        return new Response(JSON.stringify({ ok: true, isNew: true, profile: newProfile }), { headers: corsHeaders });
      }

      // ۲. همگام‌سازی پیشرفت دانش‌آموز
      if (path === '/api/sync' && request.method === 'POST') {
        const { hash, profile } = await request.json();
        if (!hash || !profile) {
          return new Response(JSON.stringify({ ok: false }), { status: 400, headers: corsHeaders });
        }
        const key = `student:${hash}`;
        const serverData = (await env.MATH_KV.get(key, { type: 'json' })) || {};

        const merged = {
          ...serverData,
          ...profile,
          exams: serverData.exams || profile.exams || [],
          updatedAt: new Date().toISOString()
        };
        await env.MATH_KV.put(key, JSON.stringify(merged));
        return new Response(JSON.stringify({ ok: true, updatedAt: merged.updatedAt }), { headers: corsHeaders });
      }

      // ۳. ثبت خودکار کارنامه آزمون
      if (path === '/api/exam' && request.method === 'POST') {
        const { hash, report } = await request.json();
        if (!hash || !report) {
          return new Response(JSON.stringify({ ok: false }), { status: 400, headers: corsHeaders });
        }
        const key = `student:${hash}`;
        const student = (await env.MATH_KV.get(key, { type: 'json' })) || { name: report.n || 'دانش‌آموز', exams: [] };
        if (!Array.isArray(student.exams)) student.exams = [];
        student.exams.unshift(report);
        student.exams = student.exams.slice(0, 30);
        student.updatedAt = new Date().toISOString();
        await env.MATH_KV.put(key, JSON.stringify(student));
        return new Response(JSON.stringify({ ok: true }), { headers: corsHeaders });
      }

      // ۴. جدول رتبه‌بندی زنده کلاس
      if (path === '/api/leaderboard' && request.method === 'GET') {
        const list = await env.MATH_KV.list({ prefix: 'student:' });
        const rows = [];
        for (const item of list.keys) {
          const st = await env.MATH_KV.get(item.name, { type: 'json' });
          if (!st || !st.name) continue;
          let totalXp = st.xp || 0;
          for (let l = 1; l < (st.level || 1); l++) totalXp += 100 + (l - 1) * 50;
          rows.push({
            name: st.name,
            avatar: st.equippedAvatar || 'astronaut',
            totalXp,
            level: st.level || 1
          });
        }
        rows.sort((a, b) => b.totalXp - a.totalXp);
        return new Response(JSON.stringify({ ok: true, leaderboard: rows.slice(0, 50) }), { headers: corsHeaders });
      }

      // ۵. پنل اختصاصی معلم
      if (path === '/api/teacher/reports' && request.method === 'GET') {
        const keyHeader = request.headers.get('X-Teacher-Key') || url.searchParams.get('key');
        if (keyHeader !== TEACHER_KEY) {
          return new Response(JSON.stringify({ ok: false, error: 'رمز معلم اشتباه است' }), { status: 401, headers: corsHeaders });
        }
        const list = await env.MATH_KV.list({ prefix: 'student:' });
        const students = [];
        for (const item of list.keys) {
          const st = await env.MATH_KV.get(item.name, { type: 'json' });
          if (st) students.push(st);
        }
        return new Response(JSON.stringify({ ok: true, students }), { headers: corsHeaders });
      }

      return new Response(JSON.stringify({ ok: false, error: 'Not Found' }), { status: 404, headers: corsHeaders });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: err.message }), { status: 500, headers: corsHeaders });
    }
  }
};