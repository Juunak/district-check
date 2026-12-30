// 구역 설계 진단 - 계산 부분. 화면은 여기 결과만 씁니다. 좌표 단위는 미터, y는 북쪽이 큼.
(function (root) {
  // ---- 기준값. law: 법령 숫자, ours: 우리가 정한 값(법에 없음) ----
  const LAW = {
    gap: { '주간선|주간선': 1000, '보조간선|주간선': 500, '보조간선|집산': 250 },
    ratio: { 주거: [15, 30], 상업: [25, 35], 공업: [8, 20] },
    walk: 2, walkMin: 1.5,
    child: { dist: 250, area: 1500 }, near: { dist: 500, area: 10000 },
    perCapita: 6, buffer: 10
  };
  const OURS = { gapOk: 1.2, gapCheck: 1.5, farOk: 5, farCheck: 20 };
  const OK = '충족', BAD = '부족', ASK = '확인 필요';
  // ---- 법 원문: 근거로 보여주는 글. 판정에는 쓰지 않음 ----
  // 판정은 위 LAW의 숫자로만 함. 원문 글에서 숫자를 뽑아 쓰지 않고, 시험(test.js)이 원문과 LAW의 숫자가 맞는지 봄
  // 출처는 국가법령정보센터(law.go.kr). day는 이 글이 그곳의 조문과 글자까지 같은지 견준 날, from은 그 법의 시행일
  // key: 이 원문이 근거가 되는 LAW의 숫자, soft: 조정하거나 예외를 둘 수 있다는 조항, sum: 표(별표)를 줄여 적은 글이라 원문 그대로가 아님
  const BASIS = {
    day: '2026-12-26',
    acts: {
    시설: { name: "도시·군계획시설의 결정·구조 및 설치기준에 관한 규칙", path: "도시ㆍ군계획시설의결정ㆍ구조및설치기준에관한규칙", from: "2026-11-16" },
    도로: { name: "도로의 구조·시설 기준에 관한 규칙", path: "도로의구조ㆍ시설기준에관한규칙", from: "2026-06-03" },
    공원: { name: "도시공원 및 녹지 등에 관한 법률 시행규칙", path: "도시공원및녹지등에관한법률시행규칙", from: "2026-08-27" }
    },
    of: { gap: ['g1', 'g2', 'g3', 'g0'], ratio: ['r1', 'r2', 'r3', 'r0'], walk: ['w1'], dist: ['p0', 'p1', 'p2', 'p4'], size: ['p0', 'p1', 'p2', 'p3', 'p4'], capita: ['c1'], buffer: ['b1', 'b2', 'b0'] },
    text: {
    g1: { act: "시설", art: "제10조제3호가목", text: "가. 주간선도로와 주간선도로의 배치간격 : 1천미터 내외", key: "gap.주간선|주간선" },
    g2: { act: "시설", art: "제10조제3호나목", text: "나. 주간선도로와 보조간선도로의 배치간격 : 500미터 내외", key: "gap.보조간선|주간선" },
    g3: { act: "시설", art: "제10조제3호다목", text: "다. 보조간선도로와 집산도로의 배치간격 : 250미터 내외", key: "gap.보조간선|집산" },
    g0: { act: "시설", art: "제10조제3호", text: "3. 도로의 배치간격은 다음 각목의 기준에 의하되, 시ㆍ군의 규모, 지형조건, 토지이용계획, 인구밀도 등을 고려할 것", soft: 1 },
    r1: { act: "시설", art: "제11조제1항제1호", text: "1. 주거지역 : 15퍼센트 이상 30퍼센트 미만. 이 경우 간선도로(주간선도로와 보조간선도로를 말한다. 이하 같다)의 도로율은 8퍼센트 이상 15퍼센트 미만이어야 한다.", key: "ratio.주거" },
    r2: { act: "시설", art: "제11조제1항제2호", text: "2. 상업지역 : 25퍼센트 이상 35퍼센트 미만. 이 경우 간선도로의 도로율은 10퍼센트 이상 15퍼센트 미만이어야 한다.", key: "ratio.상업" },
    r3: { act: "시설", art: "제11조제1항제3호", text: "3. 공업지역 : 8퍼센트 이상 20퍼센트 미만. 이 경우 간선도로의 도로율은 4퍼센트 이상 10퍼센트 미만이어야 한다.", key: "ratio.공업" },
    r0: { act: "시설", art: "제11조제1항", text: "제11조(용도지역별 도로율) ①용도지역별 도로율은 다음 각 호의 구분에 따르며, 「도시교통정비 촉진법」 제15조에 따른 교통영향평가, 건축물의 용도ㆍ밀도, 주택의 형태 및 지역여건에 따라 적절히 증감할 수 있다.", soft: 1 },
    w1: { act: "도로", art: "제16조제3항", text: "③ 보도의 유효폭은 보행자의 통행량과 주변 토지 이용 상황을 고려하여 결정하되, 최소 2미터 이상으로 하여야 한다. 다만, 지방지역의 도로와 도시지역의 국지도로는 지형상 불가능하거나 기존 도로의 증설ㆍ개설 시 불가피하다고 인정되는 경우에는 1.5미터 이상으로 할 수 있다.", key: "walk" },
    p0: { act: "공원", art: "제6조제1항, 별표 3", text: "제6조(도시공원의 설치 및 규모의 기준) ①법 제15조제2항의 규정에 의하여 법 제15조제1항 각 호의 도시공원이 갖추어야 하는 규모는 별표 3과 같다. 이 경우 별표 3에 의하여 도시공원을 설치함에 있어서는 법 제15조제1항 각 호의 도시공원이 지니고 있는 기능이 서로 조화될 수 있도록 해당도시지역 전반에 걸친 환경보전, 휴양ㆍ오락, 재해방지ㆍ공해완화 등을 종합적으로 검토하여 도시공원이 균형있게 분포되도록 하여야 한다." },
    p1: { act: "공원", art: "별표 3 제1호나목 (제6조제1항 관련)", text: "나. 어린이공원: 설치기준 제한 없음, 유치거리 250미터 이하, 규모 1천5백제곱미터 이상", key: "child", sum: 1 },
    p2: { act: "공원", art: "별표 3 제1호다목(1) (제6조제1항 관련)", text: "다. 근린공원 (1) 근린생활권 근린공원(주로 인근에 거주하는 자의 이용에 제공할 것을 목적으로 하는 근린공원): 설치기준 제한 없음, 유치거리 500미터 이하, 규모 1만제곱미터 이상", key: "near", sum: 1 },
    p3: { act: "공원", art: "제6조제2항", text: "②제1항의 규정에 불구하고 토지이용계획상 또는 이미 시가지가 조성되어 새로이 별표 3의 규모에 적합한 도시공원을 설치하는 것이 어려운 지역에는 그 면적을 별표 3의 기준 이하로 설치할 수 있다.", soft: 1 },
    p4: { act: "공원", art: "제6조제3항", text: "③제1항의 규정에 불구하고 새로이 설치하는 도시공원의 유치권 안에 이미 설치되어 있는 도시공원이 새로이 설치하는 도시공원과 같은 기능을 하거나 같은 기능을 포함한 복합기능을 하는 경우 새로이 설치하는 도시공원의 유치거리 및 규모는 새로이 설치하는 도시공원의 기능에 지장이 없는 범위 안에서 별표 3의 기준 이하로 할 수 있다.", soft: 1 },
    c1: { act: "공원", art: "제4조", text: "제4조(도시공원의 면적기준) 법 제14조제1항의 규정에 의하여 하나의 도시지역 안에 있어서의 도시공원의 확보기준은 해당도시지역 안에 거주하는 주민 1인당 6제곱미터 이상으로 하고, 개발제한구역 및 녹지지역을 제외한 도시지역 안에 있어서의 도시공원의 확보기준은 해당도시지역 안에 거주하는 주민 1인당 3제곱미터 이상으로 한다.", key: "perCapita" },
    b1: { act: "공원", art: "제18조제1항제1호라목", text: "라. 완충녹지의 폭은 원인시설에 접한 부분부터 최소 10미터 이상이 되도록 할 것. 다만, 주택 또는 상가와 연접하지 아니한 산업단지(「산업입지 및 개발에 관한 법률」 제2조제8호에 따른 산업단지를 말한다)의 경우에는 5미터 이상의 범위에서 국토교통부장관이 정하여 고시하는 폭 이상으로 할 수 있다.", key: "buffer" },
    b2: { act: "공원", art: "제18조제1항제2호라목", text: "라. 완충녹지의 폭은 원인시설에 접한 부분부터 최소 10미터 이상이 되도록 할 것", key: "buffer" },
    b0: { act: "공원", art: "제18조제4항", text: "④다음 각 호의 어느 하나에 해당하는 경우로서 녹지의 설치가 필요하지 아니하다고 인정되는 구간에 대하여는 녹지를 설치하지 아니할 수 있다.\n1. 원인시설이 도로ㆍ하천 그 밖에 이와 유사한 다른 시설과 접속되어 있는 경우로서 그 다른 시설이 녹지기능의 용도로 대체될 수 있는 경우\n2. 「철도안전법」 제45조에 따른 철도보호지구인 지역으로서 이미 시가지가 조성되어 녹지의 설치가 곤란한 지역 중 방음벽 등 안전시설을 설치한 지역의 경우\n3. 도심을 관통하는 도로인접지역으로서 이미 시가지가 조성되어 녹지의 설치가 곤란한 지역의 경우\n4. 도심을 관통하는 도로인접지역인 개발제한구역의 경우", soft: 1 }
    }
  };
  // 점검 항목 하나의 근거 원문. 법 이름, 주소, 시행일을 붙여 돌려줌
  const basis = id => (BASIS.of[id] || []).map(k => { const q = BASIS.text[k], a = BASIS.acts[q.act]; return { ...q, id: k, law: a.name, url: 'https://www.law.go.kr/법령/' + a.path, from: a.from, day: BASIS.day }; });

  // ---- 도형 ----
  const area = r => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const center = r => { const b = bbox(r); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
  const bbox = pts => pts.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [1e12, 1e12, -1e12, -1e12]);
  function inside(p, r) {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  }
  function dSeg(p, a, b) {
    const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y;
    const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0;
    return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y);
  }
  const dLine = (p, pts) => { let m = 1e12; for (let i = 1; i < pts.length; i++) m = Math.min(m, dSeg(p, pts[i - 1], pts[i])); return m; };
  const dPoly = (p, r) => inside(p, r) ? 0 : Math.min(dLine(p, r), dSeg(p, r[r.length - 1], r[0]));
  const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const cross = (a, b, c, d) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
  const dSegs = (a, b, c, d) => cross(a, b, c, d) ? 0 : Math.min(dSeg(a, c, d), dSeg(b, c, d), dSeg(c, a, b), dSeg(d, a, b));
  function lineHits(pts, half, ring) {
    const u = bbox(pts), v = bbox(ring); if (u[0] - half > v[2] || u[2] + half < v[0] || u[1] - half > v[3] || u[3] + half < v[1]) return false;
    if (pts.some(p => inside(p, ring))) return true;
    for (let i = 1; i < pts.length; i++) for (let j = 0; j < ring.length; j++)
      if (dSegs(pts[i - 1], pts[i], ring[j], ring[(j + 1) % ring.length]) < half) return true;
    return false;
  }
  const polyHits = (a, b) => inside(b[0], a) || lineHits([...a, a[0]], 0.01, b);
  const square = (c, s) => [[c[0] - s / 2, c[1] - s / 2], [c[0] + s / 2, c[1] - s / 2], [c[0] + s / 2, c[1] + s / 2], [c[0] - s / 2, c[1] + s / 2]];
  // 가장 좁은 방향의 폭과 그 방향
  function thin(r) {
    let best = { w: 1e12, n: [1, 0] };
    r.forEach((p, i) => {
      const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.01) return;
      const n = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l], v = r.map(k => k[0] * n[0] + k[1] * n[1]), w = Math.max(...v) - Math.min(...v);
      if (w < best.w) best = { w, n };
    });
    return best;
  }
  function strip(r) {
    const P = r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0) / 2, A = area(r), k = P * P - 4 * A;
    return Math.min(thin(r).w, k > 0 ? (P - Math.sqrt(k)) / 2 : 1e12);
  }
  const dir = pts => { const a = pts[0], b = pts[pts.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  // 도로를 옮기는 방향. 세로 도로는 오른쪽이 +, 가로 도로는 위쪽이 +
  const normal = pts => { const d = dir(pts), n = [-d[1], d[0]], big = Math.abs(n[0]) >= Math.abs(n[1]) ? n[0] : n[1]; return big < 0 ? [-n[0], -n[1]] : n; };
  // 건물은 바뀌지 않고 수천 채라서 복사하지 않고 함께 씀
  const clone = o => { if (!o || !(o.blds || o.news)) return JSON.parse(JSON.stringify(o)); const { blds, news, ...rest } = o, n = JSON.parse(JSON.stringify(rest)); if (blds) n.blds = blds; if (news) n.news = news; return n; };
  // 조사 붙이기: J('학교길','을/를') -> 학교길을
  function J(w, pair) {
    const [a, b] = pair.split('/'), c = String(w).trim().slice(-1), k = c.charCodeAt(0);
    const has = k >= 0xAC00 && k <= 0xD7A3 ? (k - 0xAC00) % 28 > 0 : '013678'.includes(c);
    return w + (has ? a : b);
  }
  const r1 = x => Math.round(x * 10) / 10;

  // ---- 점검 1: 도로 간격 ----
  function gaps(plan) {
    const out = [];
    // 도로를 따라 일정 간격으로 점을 찍고, 그 자리의 직각 방향으로 가장 가까운 나란한 도로까지 잼
    const scan = (classes, want) => {
      const set = plan.roads.filter(r => classes.includes(r.cls)).map(r => ({ r, b: bbox(r.pts) })), far = LAW.gap[want] * 4, found = {};
      set.forEach(({ r: a }) => {
        const total = a.pts.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - a.pts[i][0], q[1] - a.pts[i][1]), 0), step = Math.max(20, total / 40); let next = step / 2, run = 0, count = 0; const got = {};
        a.pts.slice(1).forEach((q, i) => {
          const o = a.pts[i], l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l < 0.01) return; const v = [(q[0] - o[0]) / l, (q[1] - o[1]) / l];
          for (; next <= run + l; next += step) {
            const c = [o[0] + v[0] * (next - run), o[1] + v[1] * (next - run)]; count++;
            const ends = { 1: [c[0] - v[1] * far, c[1] + v[0] * far], '-1': [c[0] + v[1] * far, c[1] - v[0] * far] };
            [1, -1].forEach(s => {
              const e = ends[s], w = [e[0] - c[0], e[1] - c[1]], x1 = Math.min(c[0], e[0]), x2 = Math.max(c[0], e[0]), y1 = Math.min(c[1], e[1]), y2 = Math.max(c[1], e[1]); let best = null;
              set.forEach(({ r: k, b: t }) => {
                if (k === a || t[0] > x2 || t[2] < x1 || t[1] > y2 || t[3] < y1) return;
                for (let j = 1; j < k.pts.length; j++) {
                  const m = k.pts[j - 1], z = [k.pts[j][0] - m[0], k.pts[j][1] - m[1]], det = w[0] * z[1] - w[1] * z[0], zl = Math.hypot(z[0], z[1]); if (!zl || Math.abs(det) < 1e-9 || Math.abs(v[0] * z[0] + v[1] * z[1]) / zl < 0.9) continue;
                  const p = ((m[0] - c[0]) * z[1] - (m[1] - c[1]) * z[0]) / det, u = ((m[0] - c[0]) * w[1] - (m[1] - c[1]) * w[0]) / det;
                  if (p > 0 && p <= 1 && u >= 0 && u <= 1 && p * far > 1 && (!best || p * far < best.gap)) best = { k, gap: p * far, c, e: [c[0] + w[0] * p, c[1] + w[1] * p] };
                }
              });
              if (best) (got[best.k.id] = got[best.k.id] || []).push(best);
            });
          }
          run += l;
        });
        Object.values(got).forEach(list => {
          const h = list[0].k; if ([a.cls, h.cls].sort().join('|') !== want || list.length < 0.3 * count) return;
          list.sort((x, y) => x.gap - y.gap); const m = list[Math.floor(list.length / 2)], id = [a.id, h.id].sort().join('/');
          if (found[id]) return; found[id] = 1;
          const std = LAW.gap[want], q = m.gap / std;
          out.push({ a: a.id, b: h.id, gap: Math.round(m.gap), std, from: m.c, to: m.e, status: q <= OURS.gapOk ? OK : q <= OURS.gapCheck ? ASK : BAD, text: `${a.name} ~ ${h.name}: ${Math.round(m.gap)}m (기준 ${std}m 내외)` });
        });
      });
    };
    scan(['주간선'], '주간선|주간선');
    scan(['주간선', '보조간선'], '보조간선|주간선');
    scan(['주간선', '보조간선', '집산'], '보조간선|집산');
    return out;
  }

  // ---- 칸으로 나눠 면적과 거리 재기 ----
  // 한 줄(y)에서 면 안쪽인 x 구간. 구멍은 짝수-홀수 규칙으로 빠짐
  function spans(o, y) {
    const xs = []; [o.ring, ...(o.holes || [])].forEach(r => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y)) xs.push((r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]); });
    return xs.sort((p, q) => p - q);
  }
  const hit = (xs, x) => { let n = 0; while (n < xs.length && xs[n] <= x) n++; return n % 2 === 1; };
  const net = o => area(o.ring) - (o.holes || []).reduce((t, h) => t + area(h), 0);
  // 도로율: 1m 간격의 줄마다 용도지역과 도로가 바뀌는 지점을 찾아 길이를 직접 더함 (칸 크기에 영향받지 않음)
  function ratios(plan) {
    const b = bbox(plan.boundary), n = Math.min(2500, Math.max(1, Math.round(b[3] - b[1]))), h = (b[3] - b[1]) / n, zone = {}, put = o => ({ o, y1: bbox(o.ring)[1], y2: bbox(o.ring)[3] });
    const road = [...(plan.areas || []).map(put), ...plan.roads.flatMap(r => r.pts.slice(1).map((q, i) => { const p = r.pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, x = -(q[1] - p[1]) / l * r.w / 2, y = (q[0] - p[0]) / l * r.w / 2; return put({ ring: [[p[0] + x, p[1] + y], [q[0] + x, q[1] + y], [q[0] - x, q[1] - y], [p[0] - x, p[1] - y]] }); }))];
    const zones = plan.zones.map(put);
    for (let i = 0; i < n; i++) {
      const y = b[1] + h * (i + 0.5), e = spans({ ring: plan.boundary }, y), on = k => y >= k.y1 && y <= k.y2, zs = zones.map(k => on(k) ? spans(k.o, y) : []), rs = road.filter(on).map(k => spans(k.o, y)).filter(k => k.length);
      const xs = [...e, ...zs.flat(), ...rs.flat()].sort((p, q) => p - q);
      for (let j = 1; j < xs.length; j++) {
        const w = xs[j] - xs[j - 1], x = (xs[j] + xs[j - 1]) / 2; if (w < 1e-9 || !hit(e, x)) continue;
        const z = zs.findIndex(k => hit(k, x)); if (z < 0) continue; const u = zone[plan.zones[z].use] || (zone[plan.zones[z].use] = { all: 0, road: 0 }); u.all += w * h; if (rs.some(k => hit(k, x))) u.road += w * h;
      }
    }
    return zone;
  }
  function grid(plan, size) {
    const b = bbox(plan.boundary), c = size || Math.max(5, Math.ceil(Math.sqrt(area(plan.boundary) / 24000)));
    const box = p => ({ p, b: bbox(p.ring) }), kids = plan.parks.filter(p => p.type === '어린이공원').map(box), hoods = plan.parks.filter(p => p.type === '근린공원').map(box), other = plan.parks.filter(p => p.type === '기타').map(box);
    const near = (p, list, lim) => list.some(({ p: k, b: t }) => p[0] >= t[0] - lim && p[0] <= t[2] + lim && p[1] >= t[1] - lim && p[1] <= t[3] + lim && dPoly(p, k.ring) <= lim);
    const far = [], farHood = [], cells = { home: 0, farKid: 0, farHood: 0, maybe: 0 };
    const segs = plan.roads.flatMap(r => r.pts.slice(1).map((q, i) => ({ a: r.pts[i], q, h: r.w / 2, x1: Math.min(r.pts[i][0], q[0]) - r.w / 2, x2: Math.max(r.pts[i][0], q[0]) + r.w / 2, y1: Math.min(r.pts[i][1], q[1]) - r.w / 2, y2: Math.max(r.pts[i][1], q[1]) + r.w / 2 })));
    const all = { ring: plan.boundary }, skip = [...plan.parks, ...plan.buffers, ...plan.facs], row = (list, y) => list.map(o => spans(o, y));
    for (let y = b[1] + c / 2; y < b[3]; y += c) {
      const line = segs.filter(s => y >= s.y1 && y <= s.y2), edge = spans(all, y), zs = row(plan.zones, y), ar = row(plan.areas || [], y), sk = row(skip, y);
      for (let x = b[0] + c / 2; x < b[2]; x += c) {
        if (!hit(edge, x)) continue; const zi = zs.findIndex(k => hit(k, x)); if (zi < 0) continue;
        const p = [x, y], use = plan.zones[zi].use;
        if (ar.some(k => hit(k, x)) || line.some(s => x >= s.x1 && x <= s.x2 && dSeg(p, s.a, s.q) <= s.h)) continue;
        if (use !== '주거' || sk.some(k => hit(k, x))) continue;
        cells.home++;
        if (!near(p, kids, LAW.child.dist)) { cells.farKid++; far.push(p); }
        if (!near(p, hoods, LAW.near.dist)) { cells.farHood++; farHood.push(p); if (near(p, other, LAW.near.dist)) cells.maybe++; }
      }
    }
    return { size: c, far, farHood, cells };
  }

  // 여러 결과 중 가장 나쁜 상태
  const worst = list => list.includes(BAD) ? BAD : list.includes(ASK) ? ASK : OK;

  function check(plan, size) {
    const g = grid(plan, size), zone = ratios(plan), out = [];
    const add = (id, group, name, items, head, status) => out.push({ id, group, name, items, head, status: status || (items.length ? worst(items.map(i => i.status)) : ASK) });

    const gp = gaps(plan), bad = gp.filter(i => i.status !== OK);
    add('gap', '교통', '도로 간격', gp, !gp.length ? (plan.roads.length ? '나란한 큰 도로가 없음' : (plan.areas || []).length ? '도로가 면이라 간격은 못 잼. 중심선이 필요함' : '비교할 도로가 없음') : bad.length ? `기준보다 넓은 곳 ${bad.length}곳, 최대 ${Math.max(...bad.map(i => i.gap))}m` : `${gp.length}곳 모두 기준의 1.2배 이내`);

    const rt = Object.keys(LAW.ratio).filter(u => zone[u]).map(u => {
      const v = r1(zone[u].road / zone[u].all * 100), [lo, hi] = LAW.ratio[u];
      return { status: v < lo ? BAD : v >= hi ? ASK : OK, value: v, use: u, text: `${u}지역 ${v}% (기준 ${lo}% 이상 ${hi}% 미만)` };
    });
    add('ratio', '교통', '도로율', rt, rt.length ? rt.map(i => `${i.use} ${i.value}%`).join(', ') : '용도지역이 없음');

    const wk = plan.roads.map(r => {
      const none = typeof r.walk !== 'number', st = none ? ASK : r.walk >= LAW.walk ? OK : r.cls === '국지' && r.walk >= LAW.walkMin ? ASK : BAD;
      return { road: r.id, status: st, text: none ? `${r.name}: 보도 폭 값이 없음` : `${r.name}: ${r.walk}m` };
    });
    const wb = wk.filter(i => i.status !== OK);
    add('walk', '교통', '보도 폭', wk, !wk.length ? ((plan.areas || []).length ? '보도 폭 값이 없음' : '도로가 없음') : wb.every(i => /값이 없음/.test(i.text)) && wb.length ? `도로 ${wb.length}개에 보도 폭 값이 없음` : wb.length ? `2m가 안 되거나 확인할 도로 ${wb.length}개` : `${wk.length}개 도로 모두 2m 이상`);

    const share = (n) => g.cells.home ? r1(n / g.cells.home * 100) : 0, st = v => v <= OURS.farOk ? OK : v <= OURS.farCheck ? ASK : BAD;
    const k = share(g.cells.farKid), h = share(g.cells.farHood);
    add('dist', '공원녹지', '공원까지 거리', g.cells.home ? [
      { status: st(k), value: k, text: `어린이공원이 250m보다 먼 주거지: ${k}%` },
      { status: st(h) === BAD && g.cells.maybe && st(share(g.cells.farHood - g.cells.maybe)) !== BAD ? ASK : st(h), value: h, text: `근린공원이 500m보다 먼 주거지: ${h}%` + (g.cells.maybe ? ` (종류를 안 정한 공원을 근린공원으로 정하면 ${share(g.cells.farHood - g.cells.maybe)}%)` : '') }] : [], g.cells.home ? `먼 주거지: 어린이공원 ${k}%, 근린공원 ${h}%` : '주거지역이 없음');

    const ps = plan.parks.map(p => {
      const a = Math.round(net(p)), need = p.type === '어린이공원' ? LAW.child.area : p.type === '근린공원' ? LAW.near.area : 0;
      return { park: p.id, status: p.type === '기타' ? ASK : a >= need ? OK : BAD, text: `${p.name}: ${a.toLocaleString()}㎡ ${need ? `(기준 ${need.toLocaleString()}㎡ 이상)` : p.type === '소공원' ? '(크기 제한 없음)' : '(공원 종류를 정하지 않음)'}` };
    });
    const pb = ps.filter(i => i.status !== OK);
    add('size', '공원녹지', '공원 크기', ps, !ps.length ? '공원이 없음' : pb.length ? [pb.some(i => i.status === BAD) && `작은 공원 ${pb.filter(i => i.status === BAD).length}개`, pb.some(i => i.status === ASK) && `종류를 안 정한 공원 ${pb.filter(i => i.status === ASK).length}개`].filter(Boolean).join(', ') : `${ps.length}개 모두 기준 이상`, ps.length ? '' : BAD);

    const tot = plan.parks.reduce((s, p) => s + net(p), 0), pc = plan.pop > 0 ? r1(tot / plan.pop) : null;
    add('capita', '공원녹지', '1인당 공원 면적', [{ status: pc !== null && pc >= LAW.perCapita ? OK : ASK, value: pc, text: pc === null ? '계획 인구를 적어주세요' : `공원 ${Math.round(tot).toLocaleString()}㎡ ÷ ${plan.pop.toLocaleString()}명 = ${pc}㎡ (기준 6㎡ 이상)` }], pc === null ? '계획 인구가 없음' : `한 사람당 ${pc}㎡`);

    const bf = plan.buffers.map(b => { const w = r1(strip(b.ring)); return { buffer: b.id, status: w >= LAW.buffer ? OK : BAD, text: `${b.name}: 폭 ${w}m (기준 10m 이상)` }; });
    if (!bf.length && plan.zones.some(z => z.use === '공업') && plan.zones.some(z => z.use === '주거')) bf.push({ status: ASK, text: '공업지역과 주거지역이 있는데 완충녹지가 없음' });
    const bb = bf.filter(i => i.status !== OK);
    add('buffer', '공원녹지', '완충녹지 폭', bf, !bf.length ? '완충녹지가 필요한지 확인' : bb.length ? bb[0].text.replace(/ \(.*/, '') : `${bf.length}곳 모두 10m 이상`);

    // 기준에서 벗어난 정도(1배 = 기준). 먼저 고칠 순서에만 씀
    const top = l => l.length ? Math.max(...l) : 0, bads = id => out.find(c => c.id === id).items.filter(i => i.status === BAD), over = {
      gap: () => top(bads('gap').map(i => i.gap / i.std)), ratio: () => top(bads('ratio').map(i => Math.min(9, LAW.ratio[i.use][0] / Math.max(0.1, i.value)))), walk: () => top(bads('walk').map(i => Math.min(9, LAW.walk / Math.max(0.1, plan.roads.find(r => r.id === i.road).walk)))), dist: () => top(bads('dist').map(i => i.value / OURS.farCheck)),
      size: () => plan.parks.length ? top(bads('size').map(i => { const k = plan.parks.find(o => o.id === i.park); return Math.min(9, (k.type === '근린공원' ? LAW.near.area : LAW.child.area) / Math.max(1, net(k))); })) : 1, buffer: () => top(bads('buffer').map(i => Math.min(9, LAW.buffer / Math.max(0.1, strip(plan.buffers.find(o => o.id === i.buffer).ring))))) };
    out.forEach(c => c.over = c.status === BAD && over[c.id] ? r1(over[c.id]()) : 0);
    return { checks: out, far: g.far, farHood: g.farHood, cell: g.size, conflicts: conflicts(plan) };
  }

  // ---- 먼저 고칠 것: 부족한 것을 많이 벗어난 순서로. 빈 값 때문에 못 본 것은 따로 ----
  function first(plan, checks) {
    const blank = [], none = plan.roads.filter(r => typeof r.walk !== 'number').length, etc = plan.parks.filter(k => k.type === '기타').length;
    if (none) blank.push({ id: 'walk', text: `도로 ${none}개의 보도 폭` }); if (etc) blank.push({ id: 'dist', text: `공원 ${etc}개의 종류` }); if (!(plan.pop > 0)) blank.push({ id: 'capita', text: '계획 인구' }); if (plan.noZone && !plan.zones.some(z => z.seed)) blank.push({ id: 'ratio', text: '땅의 용도' });
    return { list: checks.filter(c => c.status === BAD).sort((a, b) => b.over - a.over), blank };
  }
  // ---- 맨 위 한 문장: 판정한 것을 세어 말로 옮김. 하나도 판정하지 못했을 때 '부족한 곳이 없다'고 읽히지 않게 따로 말함 ----
  // parts는 [앞, 색으로 짚을 글자, 뒤]. 화면은 가운데만 status 색으로 칠함
  function headline(checks) {
    const n = s => checks.filter(c => c.status === s).length, t = checks.length, b = n(BAD), a = n(ASK), o = n(OK);
    const say = (status, x, y = '', z = '') => ({ status, parts: [x, y, z], text: x + y + z });
    if (!t) return say(ASK, '점검할 항목이 없습니다');
    if (b) return say(BAD, `${t}개 중 `, `${b}개`, '가 부족합니다');
    if (a && !o) return say(ASK, '아직 판정한 항목이 없습니다');
    if (a) return say(ASK, '부족한 항목은 없고 ', `${a}개`, '는 확인이 필요합니다');
    return say(OK, `${t}개 항목을 `, '모두 충족', '합니다');
  }
  // ---- 읽은 값 확인 ----
  function review(plan) {
    const n = (l, f) => l.filter(f).length, R = plan.roads, b = bbox(plan.boundary), ha = area(plan.boundary) / 10000, odd = [], out = o => !o.some(p => inside(p, plan.boundary));
    const thinRoad = R.filter(r => r.w < 3 || r.w > 80); if (thinRoad.length) odd.push(`폭이 3m보다 좁거나 80m보다 넓은 도로가 ${thinRoad.length}개 있습니다. (${thinRoad.slice(0, 3).map(r => `${r.name} ${r1(r.w)}m`).join(', ')})`);
    const fat = R.filter(r => typeof r.walk === 'number' && r.walk * 2 > r.w && r.walk > 0); if (fat.length) odd.push(`양쪽 보도를 더하면 도로 폭보다 넓은 도로가 ${fat.length}개 있습니다. (${fat.slice(0, 3).map(r => r.name).join(', ')})`);
    const away = n(R, r => !r.pts.slice(1).some((q, i) => { const p = r.pts[i]; return [0, .25, .5, .75, 1].some(t => dPoly([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], plan.boundary) <= r.w / 2 + 1); })) + n(plan.parks, k => out(k.ring) && !inside(center(k.ring), plan.boundary)); if (away) odd.push(`구역 밖에 있는 도로나 공원이 ${away}개 있습니다.`);
    if (ha < 1 || ha > 3000) odd.push(`구역 넓이가 ${ha < 1 ? r1(ha * 10000) + '㎡' : Math.round(ha).toLocaleString() + 'ha'}로 나옵니다. 너무 ${ha < 1 ? '작으면' : '크면'} ${plan.geo && plan.geo.cad ? '캐드 도면의 단위(mm, m)를' : 'QGIS에서 저장할 때 고른 좌표계를'} 확인해 주세요.`);
    const by = k => ({ guess: n(R, r => r.how && r.how[k] === '짐작'), bulk: n(R, r => r.how && r.how[k] === '한꺼번에'), layer: n(R, r => r.how && r.how[k] === '레이어') });
    return { roads: R.length, cls: by('cls'), w: by('w'), walk: { none: n(R, r => typeof r.walk !== 'number'), ...by('walk') }, areas: (plan.areas || []).length, parks: plan.parks.length, type: { none: n(plan.parks, k => k.type === '기타'), bulk: n(plan.parks, k => k.how && k.how.type === '한꺼번에'), layer: n(plan.parks, k => k.how && k.how.type === '레이어') }, cad: plan.geo && plan.geo.cad ? plan.geo.cad.unit : '',
      zones: USES.map(u => [u, n(plan.zones, z => z.use === u)]).filter(k => k[1]), noZone: !!plan.noZone, facs: plan.facs.length, buffers: plan.buffers.length, blds: (plan.blds || []).length, noYear: n(plan.blds || [], o => !o.y), news: (plan.news || []).length, ha: r1(ha), odd };
  }
  // 등급을 폭으로 정하기. cut: [집산, 보조간선, 주간선]이 시작되는 폭. 파일에 적힌 등급은 건드리지 않음
  function setClass(plan, cut) {
    const [a, b, c] = cut.map(Number); if (!(a > 0 && a < b && b < c)) return { error: '집산도로, 보조간선, 주간선 순서로 폭이 커지게 적어주세요.' };
    const n = clone(plan), t = n.roads.filter(r => r.how && r.how.cls && r.how.cls !== '레이어'); t.forEach(r => { r.cls = r.w >= c ? '주간선' : r.w >= b ? '보조간선' : r.w >= a ? '집산' : '국지'; setHow(r, 'cls', '한꺼번에'); }); return { plan: n, count: t.length };
  }
  // 보도 폭을 등급별로 넣기. 파일에 적힌 값과 하나씩 고친 값은 건드리지 않음
  function setWalks(plan, by) {
    const n = clone(plan); let count = 0; n.roads.forEach(r => { const v = parseFloat(by[r.cls]); if (!(v >= 0) || (typeof r.walk === 'number' && !(r.how && r.how.walk))) return; r.walk = v; setHow(r, 'walk', '한꺼번에'); count++; });
    return count ? { plan: n, count } : { error: '넣을 보도 폭을 적어주세요. 이미 값이 있는 도로는 바꾸지 않습니다.' };
  }
  // 처음 계획과 견줄 때, 빈칸을 채운 것은 고친 것으로 치지 않도록 처음 계획에도 똑같이 채움
  function baseline(start, plan) {
    const n = clone(start), same = (a, b) => JSON.stringify(a) === JSON.stringify(b); n.pop = plan.pop; if (n.noZone) n.zones = clone(plan.zones);
    n.roads.forEach(r => { const o = plan.roads.find(k => k.id === r.id); if (!o) return; if (typeof r.walk !== 'number' && typeof o.walk === 'number') r.walk = o.walk; if (r.how && r.how.w && !same(r.w, o.w)) r.w = o.w; if (r.how && r.how.cls) r.cls = o.cls; });
    n.parks.forEach(k => { const o = plan.parks.find(q => q.id === k.id); if (o && (k.type === '기타' || k.how && k.how.type) && same(k.ring, o.ring)) k.type = o.type; else if (k.type === '기타') { const t = typeParks({ ...n, parks: [k] }); if (t.plan) k.type = t.plan.parks[0].type; } }); return n;
  }
  // 결과 한 장 맨 아래에 꼭 적을 것
  function caveats(plan) {
    const r = review(plan), t = []; const say = (n, a) => n && t.push(a);
    say(r.cls.guess, `도로 등급 ${r.cls.guess}개는 폭으로 짐작`); say(r.cls.bulk, `도로 등급 ${r.cls.bulk}개는 폭 기준으로 한꺼번에 정함`); say(r.w.guess, `도로 폭 ${r.w.guess}개는 등급별 흔한 폭으로 짐작`); say(r.w.bulk, `도로 폭 ${r.w.bulk}개는 레이어별로 한꺼번에 넣음`); say(r.walk.bulk, `보도 폭 ${r.walk.bulk}개는 등급별로 한꺼번에 넣음`); say(r.walk.none, `보도 폭 ${r.walk.none}개는 값이 없음`); say(r.type.none, `공원 ${r.type.none}개는 종류가 없음`); say(r.type.bulk, `공원 종류 ${r.type.bulk}개는 크기로 나눔`); const plot = plan.zones.filter(z => z.how && z.how.use === '짐작').length; say(plot, `땅 ${plot}곳의 용도는 토지이용 이름으로 짐작`); const lay = r.cls.layer + r.w.layer + r.type.layer + plan.zones.filter(z => z.how && z.how.use === '레이어').length; say(lay, `값 ${lay}개(도로 등급·폭, 공원 종류, 용도)는 캐드 레이어 이름에서 읽음`); say(r.cad, `캐드 도면을 ${r.cad} 단위로 읽음`); say(r.noZone, '용도지역 파일이 없어 직접 칠한 용도나 주거지역으로 봄'); say(!(plan.pop > 0), '계획 인구가 없음'); return t;
  }

  // ---- 걸림돌: 판정하지 않고 세기만 함 ----
  const kind = f => /철길|철도|철로|선로|rail/i.test(f.name) ? '철길' : /하천|[가-힣]천$|[가-힣]강$|river|stream/i.test(f.name) ? '하천' : '';
  // 도로가 철길·하천을 지나는 구간. 30m 안에서 끊긴 것은 한 곳으로 봄
  function crossings(plan, road, only) {
    const out = [], len = road.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - road.pts[i][0], q[1] - road.pts[i][1]), 0), rb = bbox(road.pts);
    ['철길', '하천'].filter(k => !only || k === only).forEach(k => {
      const list = plan.facs.filter(f => kind(f) === k).map(f => ({ f, b: bbox(f.ring) })).filter(({ b }) => b[0] <= rb[2] && b[2] >= rb[0] && b[1] <= rb[3] && b[3] >= rb[1]); if (!list.length) return;
      let run = null, at = 0; const step = 2;
      road.pts.slice(1).forEach((q, i) => {
        const p = road.pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(l / step));
        for (let j = 0; j < n; j++) { const s = at + l * (j + 0.5) / n, x = [p[0] + (q[0] - p[0]) * (j + 0.5) / n, p[1] + (q[1] - p[1]) * (j + 0.5) / n], h = list.find(({ f, b }) => x[0] >= b[0] && x[0] <= b[2] && x[1] >= b[1] && x[1] <= b[3] && inside(x, f.ring)); if (!h) continue;
          if (run && s - run.to <= 30) { run.to = s; run.b = x; } else out.push(run = { road: road.name, kind: k, name: h.f.name, from: s, to: s, a: x, b: x }); }
        at += l;
      });
    });
    return out.map(o => ({ ...o, len: Math.round(o.to - o.from) + 2, at: [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], through: o.from > 3 && o.to < len - 3 && o.to - o.from <= 200 }));
  }
  const justCross = (plan, road, k) => { const c = crossings(plan, road, k); return c.length > 0 && c.every(o => o.through); };
  // 건물을 60m 칸에 나눠 담아 가까운 것만 비교
  const shelf = new WeakMap();
  function near60(blds, b) {
    let s = shelf.get(blds); if (!s) { s = { box: blds.map(o => bbox(o.ring)), cell: new Map() }; s.box.forEach((q, i) => { for (let x = Math.floor(q[0] / 60); x <= Math.floor(q[2] / 60); x++) for (let y = Math.floor(q[1] / 60); y <= Math.floor(q[3] / 60); y++) { const k = x + ',' + y; s.cell.has(k) ? s.cell.get(k).push(i) : s.cell.set(k, [i]); } }); shelf.set(blds, s); }
    const out = new Set(); for (let x = Math.floor(b[0] / 60); x <= Math.floor(b[2] / 60); x++) for (let y = Math.floor(b[1] / 60); y <= Math.floor(b[3] / 60); y++) (s.cell.get(x + ',' + y) || []).forEach(i => { const q = s.box[i]; if (q[0] <= b[2] && q[2] >= b[0] && q[1] <= b[3] && q[3] >= b[1]) out.add(i); });
    return out;
  }
  const lanes = (r, cut) => r.pts.slice(1).map((q, i) => { const p = r.pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, h = Math.max(0.1, r.w / 2 - cut), x = -(q[1] - p[1]) / l * h, y = (q[0] - p[0]) / l * h; return { ring: [[p[0] + x, p[1] + y], [q[0] + x, q[1] + y], [q[0] - x, q[1] - y], [p[0] - x, p[1] - y]] }; });
  // 땅 모양들에 걸리는 건물 번호. 도로 폭은 0.3m씩 줄여 살짝 닿은 것은 빼고 셈
  function bldHits(plan, shapes) {
    const s = new Set(); shapes.forEach(o => near60(plan.blds, bbox(o.ring)).forEach(i => { if (s.has(i)) return; const g = plan.blds[i].ring; if (areaHits(o, g) || inside(o.ring[0], g)) s.add(i); })); return s;
  }
  // 우리가 새로 놓기로 한 건물(계획 건물)과 겹치는 번호
  const newHits = (plan, shapes) => plan.news && plan.news.length ? bldHits({ blds: plan.news }, shapes) : new Set();
  const roadBlds = (plan, r) => bldHits(plan, lanes(r, 0.3));
  // 새 도로 면적과 용도가 바뀌는 넓이. 줄마다 길이를 더함
  function landScan(plan) {
    const b = bbox(plan.boundary), n = Math.min(1500, Math.max(1, Math.round(b[3] - b[1]))), h = (b[3] - b[1]) / n, put = o => { const q = bbox(o.ring); return { o, y1: q[1], y2: q[3] }; }, base = plan.zones.filter(z => !z.seed).map(put), mine = plan.zones.filter(z => z.seed).map(put), swap = {}; let road = 0;
    const fresh = [...plan.roads.filter(r => !r.fixed).flatMap(r => lanes(r, 0)), ...(plan.areas || []).filter(o => o.plan)].map(put), old = [...plan.roads.filter(r => r.fixed).flatMap(r => lanes(r, 0)), ...(plan.areas || []).filter(o => !o.plan)].map(put);
    for (let i = 0; i < n; i++) {
      const y = b[1] + h * (i + 0.5), cut = list => list.filter(k => y >= k.y1 && y <= k.y2).map(k => ({ z: k.o, x: spans(k.o, y) })).filter(k => k.x.length), e = spans({ ring: plan.boundary }, y), f = cut(fresh), m = cut(mine);
      const walk = (sets, go) => { const xs = [e, ...sets.map(k => k.x)].flat().sort((p, q) => p - q); for (let j = 1; j < xs.length; j++) { const w = xs[j] - xs[j - 1], x = (xs[j] + xs[j - 1]) / 2; if (w > 1e-9 && hit(e, x)) go(x, w * h); } };
      if (f.length) { const o = cut(old); walk([...f, ...o], (x, a) => { if (f.some(k => hit(k.x, x)) && !o.some(k => hit(k.x, x))) road += a; }); }
      if (m.length && !plan.noZone) { const o = cut(base); walk([...m, ...o], (x, a) => { const u = m.find(k => hit(k.x, x)), v = o.find(k => hit(k.x, x)); if (u && v && u.z.use !== v.z.use) { const k = v.z.use + '|' + u.z.use; swap[k] = (swap[k] || 0) + a; } }); }
    }
    return { road, swap };
  }
  const ha = a => (a / 10000).toFixed(1) + 'ha', useName = u => u === '기타' ? '녹지·기타' : u;
  function hurdles(plan) {
    const roads = plan.roads.filter(r => !r.fixed), lands = [...plan.parks, ...plan.buffers].filter(p => !p.fixed), areas = (plan.areas || []).filter(o => o.plan), items = [], sum = landScan(plan); let hits = [], clash = [];
    const add = (id, name, value, short, head, list) => items.push({ id, name, value, short, head, list: list || [] });
    if (!plan.blds || !plan.blds.length) add('bld', '헐어야 하는 건물', null, '모름', '건물 파일이 없어 셀 수 없음');
    else {
      const br = [...roads.map(r => [r.name, roadBlds(plan, r)]), ['그 밖의 계획 도로', bldHits(plan, areas)]], bl = lands.map(p => [p.name, bldHits(plan, [p])]), many = l => new Set(l.flatMap(k => [...k[1]])).size, by = [...br, ...bl].filter(k => k[1].size).sort((a, b) => b[1].size - a[1].size), all = new Set(by.flatMap(k => [...k[1]])), now = new Date().getFullYear();
      hits = [...all].sort((a, b) => area(plan.blds[b].ring) - area(plan.blds[a].ring)); const old = hits.filter(i => plan.blds[i].y && now - plan.blds[i].y >= 30).length, dark = hits.filter(i => !plan.blds[i].y).length, names = [...new Set(hits.map(i => plan.blds[i].name).filter(Boolean))];
      add('bld', '헐어야 하는 건물', hits.length, `${hits.length.toLocaleString()}채`, hits.length ? [`지은 지 30년 넘은 것 ${old.toLocaleString()}채`, dark && `나이 모름 ${dark.toLocaleString()}채`].filter(Boolean).join(', ') : '도로와 공원에 걸리는 건물이 없음',
        [...(many(br) && many(bl) ? [`도로에 걸리는 것 ${many(br).toLocaleString()}채, 공원·녹지에 걸리는 것 ${many(bl).toLocaleString()}채${many(br) + many(bl) > hits.length ? ` (양쪽에 다 걸리는 ${(many(br) + many(bl) - hits.length).toLocaleString()}채는 한 번만 셈)` : ''}`] : []), ...by.slice(0, 6).map(k => `${k[0]}: ${k[1].size.toLocaleString()}채`), ...(by.length > 6 ? [`그 밖에 ${by.length - 6}곳`] : []), ...(names.length ? [`이름 있는 큰 건물: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` 등 ${names.length}곳` : ''}`] : [])]);
    }
    const len = roads.reduce((s, r) => s + r.pts.slice(1).reduce((t, q, i) => t + Math.hypot(q[0] - r.pts[i][0], q[1] - r.pts[i][1]), 0), 0);
    add('road', '새로 만드는 도로', sum.road, ha(sum.road), roads.length ? `도로 ${roads.length}개, 길이 ${(len / 1000).toFixed(1)}km` : sum.road ? '면으로 그린 도로' : '새로 만드는 도로가 없음', roads.length && !plan.roads.some(r => r.fixed) ? ["상태가 '현황'인 도로가 없어 모두 새 도로로 셌습니다."] : []);
    const has = plan.facs.some(kind), cr = roads.flatMap(r => crossings(plan, r));
    add('cross', '철길·하천을 건너는 곳', has ? cr.length : null, has ? `${cr.length}곳` : '없음', has ? (cr.length ? '다리나 지하차도가 필요한지 확인' : '새 도로가 철길이나 하천을 건너지 않음') : '계획에 철길이나 하천이 없음', cr.slice(0, 8).map(c => `${J(c.road, '이/가')} ${J(c.name, '을/를')} ${c.len}m 지나감`));
    const sw = Object.entries(sum.swap).filter(k => k[1] >= 100).sort((a, b) => b[1] - a[1]), tot = sw.reduce((s, k) => s + k[1], 0);
    add('zone', '용도를 바꿔야 하는 땅', plan.noZone ? null : tot, plan.noZone ? '모름' : ha(tot), plan.noZone ? '원래 용도지역 파일이 없어 셀 수 없음' : sw.length ? sw.map(([k, a]) => k.split('|').map(useName).join(' → ') + ' ' + ha(a)).join(', ') : '용도 칠하기로 바꾼 땅이 없음');
    if (plan.news && plan.news.length) {
      const by = [...roads.map(r => [r.name, newHits(plan, lanes(r, 0.3))]), ['그 밖의 계획 도로', newHits(plan, areas)], ...lands.map(k => [k.name, newHits(plan, [k])])].filter(k => k[1].size).sort((a, b) => b[1].size - a[1].size), all = new Set(by.flatMap(k => [...k[1]])), onRoad = new Set([...roads.flatMap(r => [...newHits(plan, lanes(r, 0.3))]), ...newHits(plan, areas)]), inPark = [...all].filter(i => !onRoad.has(i)).length;
      add('news', '계획 건물과 겹치는 곳', all.size, `${all.size.toLocaleString()}동`, all.size ? '도로나 공원이 우리가 놓기로 한 건물과 겹침' : '도로와 공원이 계획 건물과 겹치지 않음', [...(inPark ? [`도로에 걸리는 것 ${all.size - inPark}동, 공원 안에 있는 것 ${inPark}동`] : []), ...by.slice(0, 6).map(k => `${k[0]}: ${k[1].size}동`), ...(by.length > 6 ? [`그 밖에 ${by.length - 6}곳`] : [])]); clash = [...all];
    }
    return { items, hits, clash, cross: cr.map(c => c.at) };
  }
  const razed = plan => plan.blds && plan.blds.length ? hurdles(plan).items[0].value : 0;

  // ---- 겹침 ----
  function roadHits(plan, road) {
    return [...plan.facs.filter(f => lineHits(road.pts, road.w / 2 - 1, f.ring) && !(kind(f) && justCross(plan, road, kind(f)))), ...plan.parks.filter(f => lineHits(road.pts, road.w / 2 - 1, f.ring))].map(f => f.name);
  }
  // 구멍(도로로 둘러싸인 땅) 안에 쏙 들어가면 겹치지 않은 것으로 봄
  const areaHits = (o, ring) => [o.ring, ...(o.holes || [])].some(k => lineHits([...ring, ring[0]], 0.01, k) && !(inside(ring[0], k) && !crosses(ring, k))) || (inside(ring[0], o.ring) && !(o.holes || []).some(h => inside(ring[0], h)));
  const crosses = (r, k) => r.some((p, i) => k.some((q, j) => cross(p, r[(i + 1) % r.length], q, k[(j + 1) % k.length])));
  function parkHits(plan, ring, skip, slack = 0) {   // slack: 도로 가장자리에 이만큼 닿는 것은 봐줌
    const hit = [];
    if (ring.some(p => !inside(p, plan.boundary))) hit.push('구역 밖');
    plan.facs.forEach(f => polyHits(ring, f.ring) && hit.push(f.name));
    plan.parks.forEach(f => f.id !== skip && polyHits(ring, f.ring) && hit.push(f.name));
    plan.buffers.forEach(f => polyHits(ring, f.ring) && hit.push(f.name));
    plan.roads.forEach(r => lineHits(r.pts, r.w / 2 - slack, ring) && hit.push(r.name));
    (plan.areas || []).forEach(o => areaHits(o, ring) && hit.push('도로'));
    return hit;
  }
  const conflicts = plan => plan.roads.filter(r => !r.fixed).flatMap(r => roadHits(plan, r).map(n => `${J(r.name, '이/가')} ${J(n, '과/와')} 겹침`));

  // ---- 고치기. 모두 원본은 두고 새 계획을 돌려줌: { plan, note } 또는 { error } ----
  const newId = (plan, p) => { let i = 1; const all = [...plan.roads, ...plan.parks, ...plan.buffers].map(x => x.id); while (all.includes(p + i)) i++; return p + i; };
  const SIDE = { 어린이공원: 40, 근린공원: 101, 소공원: 25 };
  function addPark(plan, c, type) {
    type = SIDE[type] ? type : '어린이공원';
    const ring = square(c, SIDE[type]), hit = parkHits(plan, ring);
    if (hit.length) return { error: `그 자리는 ${J([...new Set(hit)].join(', '), '과/와')} 겹쳐서 ${type}을 넣을 수 없습니다. 조금 옆을 골라주세요.` };
    const n = clone(plan), id = newId(plan, 'np'); n.parks.push({ id, name: `새 ${type} ${id.slice(2)}`, type, ring });
    return { plan: n, focus: id, note: `${type}(${Math.round(area(ring)).toLocaleString()}㎡)을 넣었습니다.` };
  }
  // 겹치면 맨 위(나중에 칠한) 용도가 진짜 용도
  const isHome = (plan, q) => { const z = plan.zones.find(z => inside(q, z.ring) && !(z.holes || []).some(h => inside(q, h))); return !!z && z.use === '주거'; };
  // 통째로 근린공원이 될 만한 주거지 블록(1만~2만5천㎡). 도로에서 두 칸(약 3m) 안쪽으로 그림
  function parkBlocks(plan) {
    const B = blocks(plan, 2e6), { W, core, c, b } = B, now = core.slice(), n = {}, home = {}, seen = {};
    for (let k = 2 * W; k < core.length - 2 * W; k++) { const v = core[k]; if (v < 1) continue; if ([1, 2].some(e => core[k - e] !== v || core[k + e] !== v || core[k - e * W] !== v || core[k + e * W] !== v)) { now[k] = -1; continue; } n[v] = (n[v] || 0) + 1; }
    const ok = v => n[v] * c * c >= LAW.near.area && n[v] * c * c <= 25000, far = Math.max(1, Math.round(8 / c));
    for (let k = 0; k < now.length; k++) { const v = now[k], x = k % W, y = (k - x) / W; if (v < 1 || x % far || y % far || !ok(v)) continue; seen[v] = (seen[v] || 0) + 1; if (isHome(plan, [b[0] + c * (x - 0.5), b[1] + c * (y - 0.5)])) home[v] = (home[v] || 0) + 1; }
    return Object.keys(n).map(Number).filter(v => ok(v) && (home[v] || 0) > 0.6 * seen[v]).map(v => trace(B, now, v)).filter(o => o && net(o) >= LAW.near.area);
  }
  // 공원이 먼 주거지를 가장 많이 줄이는 자리 찾기. 근린공원은 네모뿐 아니라 블록 하나를 통째로 쓰는 것도 견줌
  function bestPark(plan, type) {
    type = SIDE[type] ? type : '어린이공원';
    const big = type === '근린공원', g = grid(plan, Math.max(15, Math.sqrt(area(plan.boundary) / 4000))), dist = big ? LAW.near.dist : LAW.child.dist, half = SIDE[type] / 2, b = bbox(plan.boundary), targets = big ? g.farHood : g.far, step = Math.max(20, (b[2] - b[0]) / 110);
    if (!targets.length && type !== '소공원') return { error: `${type}이 먼 주거지가 없어서 더 넣지 않아도 됩니다.` };
    const list = [], put = (o, away) => { let s = 0, m = 0; for (const p of targets) { const d = away(p); if (d <= dist) { s++; m += d; } } if (s || type === '소공원') list.push({ ...o, s, m }); };
    for (let y = b[1] + 20; y < b[3]; y += step) for (let x = b[0] + 20; x < b[2]; x += step) if (isHome(plan, [x, y])) put({ ring: square([x, y], SIDE[type]), c: [x, y] }, p => Math.hypot(Math.max(0, Math.abs(p[0] - x) - half), Math.max(0, Math.abs(p[1] - y) - half)));
    if (big) parkBlocks(plan).forEach(o => put({ ...o, block: true }, p => dPoly(p, o.ring)));
    list.sort((p, q) => q.s - p.s || p.m - q.m);
    const memo = (k, n, f) => k[n] === undefined ? (k[n] = f()) : k[n], free = k => memo(k, 'ok', () => !parkHits(plan, k.ring).length), clash = k => memo(k, 'new', () => newHits(plan, [k]).size), raze = k => memo(k, 'old', () => plan.blds && plan.blds.length ? bldHits(plan, [k]).size : 0);
    const top = list.find(free); if (!top) return { error: `${type}을 넣을 빈자리를 찾지 못했습니다.` };
    // 효과가 비슷하면 계획 건물과 덜 겹치는 자리, 근린공원은 그다음으로 헐어야 하는 건물이 적은 자리
    const pool = list.filter(k => k.s >= top.s * (plan.news ? 0.9 : 0.98)).slice(0, 600).filter(free), best = pool.sort((p, q) => clash(p) - clash(q) || (big ? raze(p) - raze(q) : 0) || q.s - p.s || p.m - q.m)[0];
    const make = (k, why) => {
      const n = clone(plan), id = newId(plan, 'np'), a = Math.round(net(k)).toLocaleString(); n.parks.push({ id, name: `새 ${type} ${id.slice(2)}`, type, ring: k.ring, ...(k.holes && k.holes.length ? { holes: k.holes } : {}) });
      return { plan: n, focus: id, note: (k.block ? `블록 하나(${a}㎡)를 통째로 ${J(type, '으로/로')} 정했습니다.` : `${type}(${a}㎡)을 넣었습니다.`) + why + (plan.news ? clash(k) ? ` 우리가 놓기로 한 건물 ${clash(k)}동은 옮겨야 합니다.` : ' 계획 건물과는 겹치지 않습니다.' : '') };
    };
    const r = make(best, ' 공원이 먼 주거지가 가장 많이 줄어드는 자리를 골랐습니다.');
    if (raze(best) && best.s) {   // 2안: 효과가 절반 이상이면서 건물이 가장 적게 걸리는 자리
      const c = list.filter(k => k.s >= best.s / 2 && raze(k) < raze(best) && clash(k) <= Math.max(clash(best), k.block ? 5 : 0)).sort((p, q) => raze(p) - raze(q) || q.s - p.s).find(free);
      if (c) r.alt = make(c, ' 효과는 조금 작아도 건물이 가장 적게 걸리는 자리를 골랐습니다.');
    }
    return r;
  }
  // 종류를 안 정한 공원을 크기로 나눔
  function typeParks(plan) {
    const n = clone(plan), c = {}; n.parks.filter(p => p.type === '기타').forEach(p => { const a = net(p); p.type = a >= LAW.near.area ? '근린공원' : a >= LAW.child.area ? '어린이공원' : '소공원'; setHow(p, 'type', '한꺼번에'); c[p.type] = (c[p.type] || 0) + 1; });
    if (!Object.keys(c).length) return { error: '모든 공원의 종류가 이미 정해져 있습니다.' };
    return { plan: n, note: `종류를 안 정한 공원을 크기로 나눴습니다. ${['근린공원', '어린이공원', '소공원'].filter(t => c[t]).map(t => `${t} ${c[t]}개`).join(', ')}입니다. 1만㎡ 이상은 근린공원, 1,500㎡ 이상은 어린이공원으로 본 것이라, 실제 쓰임이 다르면 공원을 눌러 바꾸세요.` };
  }
  // 조금만 넓히면 근린공원이 되는 공원(8천~1만㎡)
  const nearly = plan => plan.parks.filter(p => !p.fixed && net(p) < LAW.near.area && net(p) >= LAW.near.area * 0.8);
  function growPark(plan) {
    const list = nearly(plan), was = grid(plan).cells; let best = null; const stuck = [];
    if (!list.length) return { error: '조금 넓혀서 근린공원(1만㎡)이 될 만한 공원이 없습니다.' };
    list.forEach(p => {
      const a = net(p), k = LAW.near.area * 1.004 / a, m = center(p.ring), t = thin(p.ring).n, had = new Set(parkHits(plan, p.ring, p.id, 1));
      const pull = (u, f) => q => { const d = (q[0] - m[0]) * u[0] + (q[1] - m[1]) * u[1]; return [q[0] + u[0] * d * (f - 1), q[1] + u[1] * d * (f - 1)]; }, side = [-t[1], t[0]], f2 = Math.sqrt(k);
      const way = [pull(t, k), pull(side, k), q => pull(side, f2)(pull(t, f2)(q))].map(f => ({ ring: p.ring.map(f), holes: (p.holes || []).map(h => h.map(f)) })).find(o => !parkHits(plan, o.ring, p.id, 1).some(h => !had.has(h)));
      if (!way) return stuck.push(p.name);
      const n = clone(plan), o = n.parks.find(x => x.id === p.id); o.ring = way.ring; if (p.holes) o.holes = way.holes; o.type = '근린공원';
      const now = grid(n).cells, gain = was.farHood - now.farHood; if (gain > 0 && (!best || gain > best.gain)) best = { gain, plan: n, focus: p.id, note: `${J(p.name, '을/를')} ${Math.round(a).toLocaleString()}㎡에서 ${Math.round(net(o)).toLocaleString()}㎡로 조금 넓혀 근린공원으로 정했습니다. 근린공원이 먼 주거지가 ${r1(was.farHood / was.home * 100)}%에서 ${r1(now.farHood / now.home * 100)}%로 줄어듭니다.` };
    });
    if (best) { const { gain, ...r } = best; return r; }
    return { error: stuck.length ? `${J(stuck.join(', '), '은/는')} 옆에 도로나 시설이 있어 넓힐 수 없습니다.` : '넓혀도 근린공원이 먼 주거지가 줄지 않습니다.' };
  }
  function moveRoad(plan, id, d) {
    const n = clone(plan), r = n.roads.find(k => k.id === id); if (!r) return { error: '옮길 도로를 먼저 지도에서 골라주세요.' };
    if (r.fixed) return { error: `${J(r.name, '은/는')} 이미 있는 도로라 옮기지 않습니다.` };
    const v = normal(r.pts); r.pts = r.pts.map(p => [p[0] + v[0] * d, p[1] + v[1] * d]);
    const mid = [(r.pts[0][0] + r.pts[r.pts.length - 1][0]) / 2, (r.pts[0][1] + r.pts[r.pts.length - 1][1]) / 2];
    if (!inside(mid, plan.boundary)) return { error: '구역 밖으로 나가서 그만큼 옮길 수 없습니다.' };
    const hit = roadHits(n, r), way = Math.abs(v[0]) >= Math.abs(v[1]) ? (d < 0 ? '왼쪽' : '오른쪽') : (d < 0 ? '아래쪽' : '위쪽');
    return { plan: n, focus: id, hit, note: `${J(r.name, '을/를')} ${way}으로 ${Math.abs(Math.round(d))}m 옮겼습니다.` + (hit.length ? ` 다만 ${J(hit.join(', '), '과/와')} 겹칩니다.` : '') };
  }
  // 간격이 맞고 시설을 피하는 가장 가까운 자리 찾기
  function fixGap(plan, only) {
    const bad = gaps(plan).filter(i => i.status !== OK && (!only || i.a === only || i.b === only)).sort((x, y) => y.gap / y.std - x.gap / x.std);
    if (!bad.length) return { error: '고칠 도로 간격이 없습니다. 모두 기준 안에 있습니다.' };
    const rank = { 국지: 0, 집산: 1, 보조간선: 2, 주간선: 3 }, count = gaps(plan).filter(i => i.status !== OK).length;
    for (const item of bad) {
      const pair = [item.a, item.b].map(id => plan.roads.find(r => r.id === id)).sort((x, y) => rank[x.cls] - rank[y.cls]);
      for (const road of pair) for (let s = 10; s <= 400; s += 10) for (const d of [-s, s]) {
        const m = moveRoad(plan, road.id, d); if (m.error || m.hit.length) continue;
        if (tooTight(m.plan, road.id)) continue;
        const now = gaps(m.plan); if (now.some(i => (i.a === road.id || i.b === road.id) && i.status !== OK)) continue;
        if (now.filter(i => i.status !== OK).length >= count) continue;
        const mine = now.filter(i => i.a === road.id || i.b === road.id).map(i => `${i.gap}m`);
        const away = plan.facs.filter(f => !kind(f)); m.note += ` 양옆 간격은 ${mine.join('와 ')}가 되고, ${away.length ? away.map(f => f.name).join(', ') + '도 피합니다.' : '기준에 맞습니다.'}`;
        const alt = gapLess(plan, pair, m, bad.filter(i => i.status === BAD).length); if (alt) m.alt = alt;
        return m;
      }
    }
    return { error: '도로를 옮기는 것만으로는 맞출 수 없습니다. 사이에 집산도로를 하나 더 넣는 것을 검토해 보세요.' };
  }
  // 2안: 기준의 1.5배(확인 필요)까지 받아들이는 대신 건물을 가장 적게 허는 자리
  function gapLess(plan, pair, first, was) {
    if (!plan.blds || !plan.blds.length) return null; const goal = razed(first.plan), list = [];
    for (const road of pair) for (let s = 10; s <= 400; s += 10) for (const d of [-s, s]) { const m = moveRoad(plan, road.id, d); if (!m.error && !m.hit.length) list.push({ m, road, s, n: roadBlds(m.plan, m.plan.roads.find(r => r.id === road.id)).size }); }
    list.sort((a, b) => a.n - b.n || a.s - b.s);
    for (const { m, road } of list) {
      const now = gaps(m.plan), mine = now.filter(i => i.a === road.id || i.b === road.id); if (!mine.length || mine.some(i => i.status === BAD) || now.filter(i => i.status === BAD).length > Math.max(0, was - 1) || tooTight(m.plan, road.id)) continue;
      if (razed(m.plan) >= goal) continue;
      m.note += ` 양옆 간격은 ${mine.map(i => i.gap + 'm').join('와 ')}가 됩니다. 간격은 덜 맞추는 대신 건물을 가장 적게 허는 자리입니다.`; return m;
    }
    return null;
  }
  // 나란한 도로와 너무 붙었는지
  function tooTight(plan, id) {
    const me = plan.roads.find(r => r.id === id), v = dir(me.pts), a = me.pts[0], z = me.pts[me.pts.length - 1];
    return plan.roads.some(o => { if (o === me) return false; const e = dir(o.pts); return Math.abs(v[0] * e[0] + v[1] * e[1]) > 0.94 && dLine([(a[0] + z[0]) / 2, (a[1] + z[1]) / 2], o.pts) < (o.w + me.w) / 2 + 20; });
  }
  function fixWalk(plan) {
    const n = clone(plan), t = n.roads.filter(r => typeof r.walk === 'number' && r.walk < LAW.walk); if (!t.length) return { error: n.roads.some(r => typeof r.walk !== 'number') ? '보도 폭 값이 없는 도로가 있어 넓혀야 하는지 알 수 없습니다. 도로를 눌러 보도 폭을 적어주세요.' : '모든 도로의 보도가 이미 2m 이상입니다.' };
    t.forEach(r => r.walk = LAW.walk); return { plan: n, note: `도로 ${t.length}개의 보도 폭을 2m로 넓혔습니다. 차로나 도로 폭을 어떻게 나눌지는 직접 확인하세요.` };
  }
  function fixSize(plan) {
    const n = clone(plan), done = [], no = [];
    n.parks.forEach(p => {
      const need = p.type === '어린이공원' ? LAW.child.area : p.type === '근린공원' ? LAW.near.area : 0, a = area(p.ring); if (a >= need) return;
      const c = center(p.ring), k = Math.sqrt(need * 1.02 / a), ring = p.ring.map(q => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k]);
      if (parkHits(n, ring, p.id).length) no.push(p.name); else { p.ring = ring; done.push(p.name); }
    });
    if (!done.length) return { error: no.length ? `${J(no.join(', '), '은/는')} 옆에 도로나 시설이 있어 그 자리에서 넓힐 수 없습니다.` : '작은 공원이 없습니다. 모두 기준 이상입니다.' };
    return { plan: n, note: `${J(done.join(', '), '을/를')} 기준 크기 이상으로 넓혔습니다.` };
  }
  function fixBuffer(plan) {
    const n = clone(plan); let c = 0, bent = 0;
    n.buffers.forEach(b => { const t = thin(b.ring); if (strip(b.ring) >= LAW.buffer) return; if (t.w >= LAW.buffer) { bent++; return; } const m = center(b.ring), k = LAW.buffer / t.w - 1; b.ring = b.ring.map(p => { const s = (p[0] - m[0]) * t.n[0] + (p[1] - m[1]) * t.n[1]; return [p[0] + t.n[0] * s * k, p[1] + t.n[1] * s * k]; }); c++; });
    return c ? { plan: n, note: `완충녹지 ${c}곳의 폭을 10m로 넓혔습니다. 양옆 땅이 그만큼 줄어듭니다.` } : { error: bent ? '휘어진 완충녹지는 자동으로 넓힐 수 없습니다. QGIS에서 직접 넓혀주세요.' : plan.buffers.length ? '완충녹지가 이미 10m 이상입니다.' : '넓힐 완충녹지가 없습니다. 먼저 QGIS에서 그려주세요.' };
  }
  // ---- 용도 칠하기 ----
  // 땅을 도로로 나뉜 블록으로 나눔. 도로는 가운데를 기준으로 양쪽 블록에 나눠 줌. 1만㎡ 넘는 공원·시설은 따로 떼어 둠
  function blocks(plan, cells = 700000) {
    const b = bbox(plan.boundary), c = Math.max(1, Math.sqrt((b[2] - b[0]) * (b[3] - b[1]) / cells)), W = Math.ceil((b[2] - b[0]) / c) + 2, H = Math.ceil((b[3] - b[1]) / c) + 2, id = new Int32Array(W * H).fill(-2);   // -2 밖, -1 도로, 0 큰 시설, -3 아직
    const segs = plan.roads.flatMap(r => r.pts.slice(1).map((q, i) => { const p = r.pts[i], h = Math.max(r.w / 2, c * 0.75); return { p, q, h, y1: Math.min(p[1], q[1]) - h, y2: Math.max(p[1], q[1]) + h, x1: Math.min(p[0], q[0]) - h, x2: Math.max(p[0], q[0]) + h }; }));
    const big = [...plan.facs, ...plan.parks].filter(o => net(o) > 10000);
    for (let j = 1; j < H - 1; j++) {
      const y = b[1] + c * (j - 0.5), e = spans({ ring: plan.boundary }, y), ar = (plan.areas || []).map(o => spans(o, y)).filter(k => k.length), bg = big.map(o => spans(o, y)).filter(k => k.length), line = segs.filter(s => y >= s.y1 && y <= s.y2);
      for (let i = 1; i < W - 1; i++) { const x = b[0] + c * (i - 0.5); if (!hit(e, x)) continue; id[j * W + i] = ar.some(k => hit(k, x)) || line.some(s => x >= s.x1 && x <= s.x2 && dSeg([x, y], s.p, s.q) <= s.h) ? -1 : bg.some(k => hit(k, x)) ? 0 : -3; }
    }
    let n = 0, now = []; const near = [1, -1, W, -W];
    for (let s = 0; s < id.length; s++) if (id[s] === -3) { n++; const st = [s]; id[s] = n; while (st.length) { const k = st.pop(); now.push(k); for (const d of near) if (id[k + d] === -3) { id[k + d] = n; st.push(k + d); } } }
    const core = cells > 700000 ? id.slice() : null; if (core) return { b, c, W, H, core, n };
    while (now.length) { const next = []; for (const k of now) for (const d of near) if (id[k + d] === -1) { id[k + d] = id[k]; next.push(k + d); } now = next; }
    return { b, c, W, H, id, n, rings: {} };
  }
  // 꺾이지 않는 점을 줄임
  function thinOut(r, e) {
    const go = (a, z) => { let m = 0, k = -1; for (let i = a + 1; i < z; i++) { const d = dSeg(r[i], r[a], r[z]); if (d > m) { m = d; k = i; } } return m > e ? [...go(a, k), ...go(k, z)] : [r[a]]; };
    let f = 0; r.forEach((p, i) => { if (Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) > Math.hypot(r[f][0] - r[0][0], r[f][1] - r[0][1])) f = i; }); const all = [...r, r[0]]; r = all; return [...go(0, f), ...go(f, all.length - 1)];
  }
  function blockAt(B, p) {   // 누른 자리의 블록 모양 { ring, holes } 또는 null
    const { b, c, W, H, id } = B, i = Math.floor((p[0] - b[0]) / c) + 1, j = Math.floor((p[1] - b[1]) / c) + 1; if (i < 1 || j < 1 || i >= W - 1 || j >= H - 1) return null;
    const k = id[j * W + i]; if (k < 1) return null; return B.rings[k] = B.rings[k] || trace(B, id, k);
  }
  // 번호 k인 칸들의 테두리
  function trace({ b, c, W }, id, k) {
    const from = {}, put = (x1, y1, x2, y2) => (from[y1 * W + x1] = from[y1 * W + x1] || []).push([x2, y2]);
    for (let s = 0; s < id.length; s++) if (id[s] === k) { const x = s % W, y = (s - x) / W; if (id[s - W] !== k) put(x, y, x + 1, y); if (id[s + 1] !== k) put(x + 1, y, x + 1, y + 1); if (id[s + W] !== k) put(x + 1, y + 1, x, y + 1); if (id[s - 1] !== k) put(x, y + 1, x, y); }
    const rings = [];
    for (const s in from) while (from[s].length) { const r = []; let q = [+s % W, Math.floor(+s / W)]; for (;;) { const o = from[q[1] * W + q[0]]; if (!o || !o.length) break; r.push([b[0] + (q[0] - 1) * c, b[1] + (q[1] - 1) * c]); q = o.pop(); } if (r.length > 3) rings.push(thinOut(r, c * 1.1)); }
    const ok = rings.filter(r => r.length > 2 && area(r) > 4 * c * c).sort((x, y) => area(y) - area(x)); if (!ok.length) return null;
    return { ring: ok[0], holes: ok.slice(1) };
  }
  // 구역 안에 들어오는 넓이
  function within(plan, s) {
    const b = bbox(s.ring), n = Math.min(400, Math.max(20, Math.round(b[3] - b[1]))), h = (b[3] - b[1]) / n; let t = 0;
    for (let i = 0; i < n; i++) { const y = b[1] + h * (i + 0.5), e = spans({ ring: plan.boundary }, y), k = spans(s, y), xs = [...e, ...k].sort((p, q) => p - q); for (let j = 1; j < xs.length; j++) { const x = (xs[j] + xs[j - 1]) / 2; if (hit(e, x) && hit(k, x)) t += (xs[j] - xs[j - 1]) * h; } }
    return t;
  }
  const USES = ['주거', '상업', '공업', '기타'];
  function addZone(plan, shape, use, seed) {
    if (!USES.includes(use)) return { error: '주거, 상업, 공업, 녹지·기타 중에서 골라주세요.' };
    const n = clone(plan), a = net(shape), real = within(plan, shape); if (real < 100) return { error: '구역 안쪽을 칠해주세요.' };
    n.zones = n.zones.filter(z => !(z.seed && Math.abs(net(z) - a) < 0.05 * a && inside(z.seed, shape.ring)));   // 같은 블록을 다시 칠하면 앞의 것은 지움
    n.zones.unshift({ use, ...clone(shape), seed }); return { plan: n, area: real, note: `${(real / 10000).toFixed(1)}ha를 ${use === '기타' ? '녹지·기타' : use + '지역으'}로 정했습니다.` };
  }
  function paint(plan, B, p, use) { const s = blockAt(B, p); return s ? addZone(plan, s, use, p) : { error: '여기는 칠할 수 없습니다. 큰 공원, 철길, 하천 같은 시설이거나 구역 밖입니다.' }; }
  function paintBox(plan, p, q, use) {
    const x1 = Math.min(p[0], q[0]), x2 = Math.max(p[0], q[0]), y1 = Math.min(p[1], q[1]), y2 = Math.max(p[1], q[1]), b = bbox(plan.boundary), r = [Math.max(x1, b[0]), Math.max(y1, b[1]), Math.min(x2, b[2]), Math.min(y2, b[3])];
    if (r[2] - r[0] < 10 || r[3] - r[1] < 10) return { error: '네모가 너무 작습니다. 10m보다 크게 끌어주세요.' };
    return addZone(plan, { ring: [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]], holes: [] }, use, [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]);
  }
  function removePark(plan, id) {
    const n = clone(plan), i = n.parks.findIndex(p => p.id === id); if (i < 0) return { error: '뺄 공원을 먼저 지도에서 골라주세요.' };
    const [p] = n.parks.splice(i, 1); return { plan: n, note: `${J(p.name, '을/를')} 뺐습니다.` };
  }
  function removeRoad(plan, id) {
    const n = clone(plan), i = n.roads.findIndex(p => p.id === id); if (i < 0) return { error: '뺄 도로를 먼저 지도에서 골라주세요.' };
    if (n.roads[i].fixed) return { error: `${J(n.roads[i].name, '은/는')} 이미 있는 도로라 빼지 않습니다.` };
    const [p] = n.roads.splice(i, 1); return { plan: n, note: `${J(p.name, '을/를')} 뺐습니다.` };
  }

  // ---- 직접 그리기 ----
  const WIDE = { 주간선: 35, 보조간선: 25, 집산: 15, 국지: 8 };   // 등급을 고르면 먼저 채워 주는 폭(우리가 정한 값)
  // 빈 구역. 좌표는 QGIS에서 미터로 열리도록 5186의 임의 자리를 씀(실제 위치가 아님)
  function blank(w, h, name) {
    w = Math.round(+w); h = Math.round(+h); if (![w, h].every(v => v >= 100 && v <= 3000)) return { error: '가로와 세로를 100m에서 3,000m 사이로 적어주세요.' };
    const boundary = [[0, 0], [w, 0], [w, h], [0, h]];
    return { plan: { name: String(name || '').trim().slice(0, 40) || '직접 그린 계획', pop: 0, boundary, roads: [], parks: [], zones: [{ use: '주거', ring: boundary.map(p => [...p]) }], noZone: true, facs: [], buffers: [], areas: [], geo: { x: 200000, y: 400000, k: 1, m: 1, crs: { type: 'name', properties: { name: 'urn:ogc:def:crs:EPSG::5186' } } } } };
  }
  const nearSeg = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return [a[0] + t * x, a[1] + t * y]; };
  const sides = r => r.map((p, i) => [p, r[(i + 1) % r.length]]), far2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const off = (plan, p) => !inside(p, plan.boundary) && Math.min(...sides(plan.boundary).map(([a, b]) => dSeg(p, a, b))) > 0.5;
  // 누른 자리를 가까운 곳에 맞춤: 구역 밖이면 경계로, 앞 점과 거의 나란하면 반듯하게, 도로를 그릴 때는 다른 도로의 끝이나 가운데 선에 붙임
  function snap(plan, q, tol, last, toRoads) {
    let p = [Math.round(q[0]), Math.round(q[1])]; const edge = sides(plan.boundary), lines = [...edge, ...(toRoads ? plan.roads.flatMap(r => r.pts.slice(1).map((b, i) => [r.pts[i], b])) : [])];
    const best = l => l.sort((a, b) => far2(a, q) - far2(b, q))[0], ends = best([...plan.boundary, ...(toRoads ? plan.roads.flatMap(r => r.pts) : [])].filter(k => far2(k, q) <= tol)); if (ends) return [...ends];
    const ax = last && Math.abs(q[0] - last[0]) <= tol ? 0 : last && Math.abs(q[1] - last[1]) <= tol ? 1 : -1; if (ax >= 0) p[ax] = last[ax];
    const hits = lines.filter(([a, b]) => dSeg(q, a, b) <= tol).map(([a, b]) => { const d = ax < 0 ? 0 : b[ax] - a[ax], t = d ? (last[ax] - a[ax]) / d : -1; return t >= 0 && t <= 1 ? [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] : nearSeg(q, a, b); }), h = best(hits); if (h) p = h;
    if (off(plan, p)) p = best(edge.map(([a, b]) => nearSeg(p, a, b))); return p.map(v => Math.round(v * 100) / 100);
  }
  const nextName = (list, t) => { let i = 1; while (list.some(k => k.name === `${t} ${i}`)) i++; return `${t} ${i}`; };
  const slim = pts => pts.filter((p, i) => !i || far2(p, pts[i - 1]) > 0.5);
  function drawRoad(plan, line, o) {
    const pts = slim(line), w = parseFloat(o.w), walk = o.walk === '' || o.walk === null || o.walk === undefined ? null : parseFloat(o.walk), len = pts.slice(1).reduce((s, p, i) => s + far2(p, pts[i]), 0);
    if (pts.length < 2 || len < 10) return { error: '도로가 너무 짧습니다. 10m보다 길게 그려주세요.' }; if (!WIDE[o.cls]) return { error: '도로 등급을 골라주세요.' };
    if (!(w >= 3 && w <= 80)) return { error: '도로 폭을 3m에서 80m 사이로 적어주세요.' }; if (walk !== null && !(walk >= 0 && walk * 2 <= w)) return { error: '양쪽 보도를 더한 폭이 도로 폭보다 넓을 수 없습니다.' };
    if (pts.some(p => off(plan, p))) return { error: '구역 안에만 그릴 수 있습니다.' };
    const n = clone(plan), id = newId(plan, 'nr'), r = { id, name: nextName(plan.roads, '도로'), cls: o.cls, w, walk, pts }; n.roads.push(r); const hit = roadHits(n, r);
    return { plan: n, focus: id, hit, note: `${r.name}(${o.cls}, 폭 ${w}m, 길이 ${Math.round(len).toLocaleString()}m)을 그렸습니다.` + (hit.length ? ` 다만 ${J(hit.join(', '), '과/와')} 겹칩니다.` : '') };
  }
  function drawPark(plan, line, type) {
    const ring = slim(line); if (ring.length > 1 && far2(ring[0], ring[ring.length - 1]) <= 0.5) ring.pop(); if (!['어린이공원', '근린공원', '소공원', '기타'].includes(type)) return { error: '공원 종류를 골라주세요.' };
    if (ring.length < 3 || area(ring) < 50) return { error: '공원이 너무 작습니다. 50㎡보다 크게 그려주세요.' };
    const s = sides(ring); if (s.some(([a, b], i) => s.some(([c, d], j) => j > i + 1 && !(i === 0 && j === s.length - 1) && dSegs(a, b, c, d) < 0.01))) return { error: '선이 서로 엇갈립니다. 공원 둘레를 차례대로 눌러주세요.' };
    if (ring.some(p => off(plan, p))) return { error: '구역 안에만 그릴 수 있습니다.' };
    const hit = [...new Set(parkHits(plan, ring).filter(k => k !== '구역 밖'))]; if (hit.length) return { error: `${J(hit.slice(0, 4).join(', '), '과/와')} 겹칩니다. 도로는 폭만큼 자리를 차지하니 조금 떨어뜨려 그려주세요.` };
    const n = clone(plan), id = newId(plan, 'np'), name = nextName(plan.parks, type === '기타' ? '공원' : type); n.parks.push({ id, name, type, ring }); return { plan: n, focus: id, note: `${name}(${Math.round(area(ring)).toLocaleString()}㎡)을 그렸습니다.` };
  }
  function fixAll(plan) {
    let p = plan, parks = 0; const notes = [];
    [typeParks, fixGap, fixWalk, fixSize, fixBuffer, growPark].forEach(f => { const r = f(p); if (r.plan) { p = r.plan; notes.push(r.note); } });
    const cell = Math.max(15, Math.sqrt(area(p.boundary) / 4000)), dist = q => check(q, cell).checks.find(c => c.id === 'dist').items; let hoods = 0, d = dist(p);
    for (let i = 0; i < 3 && d.length && d[1].status === BAD; i++) { const r = bestPark(p, '근린공원'); if (!r.plan) break; const e = dist(r.plan); if (e[1].value > d[1].value - 2) break; p = r.plan; d = e; hoods++; }
    for (let i = 0; i < 6 && d.length && d[0].status !== OK; i++) { const r = bestPark(p, '어린이공원'); if (!r.plan) break; const e = dist(r.plan); if (e[0].value >= d[0].value) break; p = r.plan; d = e; parks++; }
    if (hoods) notes.push(`근린공원 ${hoods}곳을 넣었습니다.`);
    if (parks) notes.push(`어린이공원 ${parks}곳을 넣었습니다.`);
    const did = notes.map(k => k.split(/(?<=다\.)\s/)[0]);
    const left = check(p).checks.filter(c => c.status === BAD).map(c => c.name);
    if (notes.length && left.length) notes.push(`${left.join(', ')} 항목은 아직 부족해서 직접 판단해야 합니다.`);
    return notes.length ? { plan: p, did, note: notes.join(' ') } : { error: '지금 자동으로 고칠 수 있는 항목이 없습니다.' };
  }

  // ---- 글로 쓴 부탁 알아듣기. 정해진 표현만 알아들음 ----
  const parse = t => { const a = parse0(t); if (/(건물|철거|집).*(덜|적게|피해|안\s*헐)|(덜|적게|안)\s*(헐|철거|부수)/.test(t) && ['fixGap', 'addPark', 'unknown'].includes(a.action)) return { ...(a.action === 'unknown' ? { action: 'fixGap' } : a), less: true }; return a; };
  function parse0(t) {
    const num = +(t.match(/(\d+)\s*(m|미터)/) || [])[1] || 0, on = re => re.test(t);
    if (on(/되돌|취소/)) return { action: 'undo' };
    if (on(/지\s*마|말고\s*$/)) return { action: 'unknown' };
    if (on(/(다|전부|모두|한\s*번에).*(고쳐|맞춰|해결|수정)/)) return { action: 'fixAll' };
    if (on(/먼저|부터/) && on(/뭐|무엇|뭘|어디|어느/)) return { action: 'first' };
    if (on(/걸림돌|실현|현실/)) return { action: 'explain', check: 'bld' };
    if (on(/왜|이유|설명|뭐가|무엇|어디가|알려/) && !on(/넣어|옮겨|넓혀|고쳐/)) return { action: 'explain', check: on(/건물|헐|철거/) ? 'bld' : on(/철길|하천|다리/) ? 'cross' : on(/보도|인도/) ? 'walk' : on(/도로율/) ? 'ratio' : on(/도로|길/) ? 'gap' : on(/완충/) ? 'buffer' : on(/1인당|한 사람/) ? 'capita' : on(/크기|작/) ? 'size' : on(/공원/) ? 'dist' : null };
    const use = (t.match(/(주거|상업|공업|녹지)(지역|용지)?(으)?로/) || [])[1]; if (use && on(/바꿔|바꾸|칠해|정해|해줘/)) return { action: 'setUse', use: use === '녹지' ? '기타' : use };
    if (on(/완충/)) return { action: 'fixBuffer' };
    if (on(/보도|인도/)) return { action: 'fixWalk' };
    if (on(/공원/)) {
      if (on(/옮겨|옮기|이동/)) return { action: 'dragPark' };
      if (on(/빼|없애|삭제|지워/)) return { action: 'removePark' };
      if (on(/종류/)) return { action: 'typeParks' };
      if (on(/조금/) || (on(/근린/) && on(/넓|키워|늘려/))) return { action: 'growPark' };
      if (on(/넓|키워|늘려|크기/)) return { action: 'fixSize' };
      return { action: 'addPark', type: on(/근린/) ? '근린공원' : on(/소공원/) ? '소공원' : '어린이공원', here: on(/여기|이곳|이 자리/) };
    }
    if (on(/도로|길/) || (num && on(/왼|오른|위|아래/))) {
      const way = on(/왼|서쪽|아래|남쪽/) ? -1 : on(/오른|동쪽|위로|위쪽|북쪽/) ? 1 : 0;
      return way && num ? { action: 'moveRoad', meters: way * num } : { action: 'fixGap' };
    }
    if (on(/피해서|간격/)) return { action: 'fixGap' };
    return { action: 'unknown' };
  }

  // ---- QGIS 파일(GeoJSON) 읽기 ----
  const LAYERS = ['구역 경계', '도로', '공원', '용도지역', '시설', '완충녹지', '건물', '계획 건물'], SKIP = '쓰지 않음';
  const KEY = {
    name: /^(name|이름|명칭|도로명|공원명|시설명|하천명|노선명)$/i, cls: /등급|기능|class|grade|구분/i, w: /^(도로|차도)?(폭|폭원|너비)m?$|^(road)?(width|w)m?$/i, walk: /^(?!.*(유무|여부)).*(보도|sidewalk|walk)/i,
    type: /종류|구분|유형|type/i, use: /용도|use|zone/i, year: /사용승인|준공|건축연도|건축년도|built|year/i, age: /^(건물)?(연령|나이|age)$/i
  };
  // 칸 이름이 여러 개 맞을 때, 알아들을 수 있는 값이 든 칸을 먼저 봄. 예: '구분'이 '신설'이면 등급이 아니므로 '도로등급'을 읽음
  const num = v => parseFloat(v) >= 0, FITS = { cls: v => /간선|집산|국지/.test(v), w: v => parseFloat(v) > 0, walk: num, type: v => /어린이|근린|소공원/.test(v), use: v => !!useOf(v), year: v => /(1[89]|20)\d\d/.test(v), state: v => /현황|기존|계획|신설|신축|가정/.test(v) };
  // 토지이용계획의 '단독주택용지', '산업시설용지'도 알아들음
  const useOf = v => /주거|주택/.test(v) ? '주거' : /상업/.test(v) ? '상업' : /공업|산업/.test(v) ? '공업' : '';
  // 맥에서 풀어쓴 한글을 합치고, 띄어쓰기·밑줄·괄호를 뺌: '폭(m)' -> '폭m', 'ROAD_WIDTH' -> 'ROADWIDTH'
  const nfc = t => String(t).normalize('NFC'), clean = k => nfc(k).replace(/[\s_()[\].-]/g, '');
  // 값의 출처. 파일에서 읽은 값은 적지 않고, 짐작한 값과 한꺼번에 넣은 값만 적음: { cls: '짐작', walk: '한꺼번에' }
  const readHow = t => Object.fromEntries(String(t || '').split(',').map(k => k.split('=')).filter(k => ['cls', 'w', 'walk', 'type', 'use'].includes(k[0]) && ['짐작', '한꺼번에', '레이어'].includes(k[1])));
  const putHow = h => Object.keys(h).length ? { how: h } : {}, saveHow = o => o.how && Object.keys(o.how).length ? { 값출처: Object.entries(o.how).map(k => k.join('=')).join(',') } : {};
  const setHow = (o, k, v) => { const h = { ...o.how }; v ? h[k] = v : delete h[k]; if (Object.keys(h).length) o.how = h; else delete o.how; };
  const keyOf = (props, re, fits) => { const l = Object.keys(props).filter(k => re.test(clean(k)) && props[k] !== null && props[k] !== undefined && props[k] !== '' && typeof props[k] !== 'object'); return (fits && l.find(k => fits(nfc(props[k])))) || l[0]; };
  const pick = (props, re, fits) => { const k = keyOf(props, re, fits); return k === undefined ? undefined : typeof props[k] === 'string' ? nfc(props[k]) : props[k]; };
  const tagOf = x => { const p = x && x.properties || {}, k = Object.keys(p).find(k => /^(layer|레이어)$/i.test(nfc(k)) && p[k] !== null && p[k] !== ''); return k === undefined ? '' : nfc(p[k]); };
  const guessLayer = (file, f) => {
    const l = tagOf(f); if (LAYERS.includes(l)) return l;
    const s = nfc(file).toLowerCase(), line = f && f.geometry && /Line/.test(f.geometry.type);
    if (/(계획|신축|신규|새)\s*_?\s*(건물|건축)|(건물|건축물)\s*_?\s*(계획|신축|신규)/.test(s)) return '계획 건물'; if (/완충|buffer/.test(s)) return '완충녹지'; if (/경계|boundary|구역계|대상지/.test(s) && !/도로|road|하천|철도|철길|river|rail|행정|필지|지적|건물|building|bldg/.test(s)) return '구역 경계';   // 수치지도의 '하천경계', '철도경계', '행정경계'는 구역 경계가 아님
    if (/용도|토지이용|zon|landuse/.test(s)) return '용도지역'; if (/공원|park|녹지/.test(s)) return '공원';
    if (/도로|road|street/.test(s)) return '도로'; if (/하천|철도|철길|river|rail/.test(s)) return '시설'; if (line) return '도로'; if (/건물|건축물|building|bldg/.test(s)) return '건물'; if (/시설|학교|facil|school/.test(s)) return '시설'; return '';
  };
  // 올린 파일 하나를 종류별로 나눔. QGIS에서 병합한 파일은 layer 칸에 원래 레이어 이름이 있어서, 이름마다 무엇인지 고를 수 있게 나눔
  function split(name, data) {
    name = nfc(name); const list = data.type === 'FeatureCollection' ? data.features || [] : [data], tags = [...new Set(list.map(tagOf))], known = tags.every(t => LAYERS.includes(t));
    if (known && tags.length) return [{ name, data, layer: '', auto: true }];
    if (tags.filter(Boolean).length < 2) return [{ name, data, layer: guessLayer(name, list.find(x => x && x.geometry)), auto: false }];
    return tags.map(t => { const features = list.filter(x => tagOf(x) === t); return { name: t || `${name} (이름 없는 것)`, data: { ...data, features }, layer: LAYERS.includes(t) ? t : guessLayer(t, features.find(x => x && x.geometry)), auto: false }; });
  }
  // 좌표계. 위경도는 적는 방법이 여러 가지(표시 없음, CRS84, EPSG:4326)라서 숫자를 보고 같은 것으로 침
  const isDeg = b => b[0] >= -180 && b[2] <= 180 && b[1] >= -90 && b[3] <= 90;
  const crsName = c => String(c && c.properties && c.properties.name || ''), webMap = (c, b) => /(3857|900913)$/.test(crsName(c)) || (!crsName(c) && b[0] > 13.7e6 && b[2] < 14.8e6 && b[1] > 3.8e6 && b[3] < 4.8e6);
  // 사용자가 직접 연결할 수 있는 칸
  const LINK = { 도로: { w: '폭', cls: '등급', walk: '보도 폭' }, 공원: { type: '종류' }, 용도지역: { use: '용도' }, 건물: { year: '준공 연도' } };
  function fromGeo(files, pop, link = {}) {   // files: [{ name, layer, data }], link: { 도로: { w: '칸 이름' } }
    const notes = [], plan = { name: '올린 계획', pop: pop || 0, boundary: null, roads: [], parks: [], zones: [], facs: [], buffers: [], areas: [] };
    files = files.filter(f => f.layer !== SKIP); let empty = 0; const cad = (files.find(f => f.cad) || {}).cad, app = cad ? '캐드' : 'QGIS', sum = { road: [0, 0], ring: [0, 0], open: [0, 0] };
    if (cad && files.some(f => !f.cad)) return { error: '캐드 도면과 QGIS 파일은 함께 읽을 수 없습니다. 한 가지만 올려주세요.' };
    if (cad) files = files.map(f => cadJoin(cadWidth(f), sum));
    const walk = (c, to) => typeof c[0] === 'number' ? to.push(c) : c.forEach(q => walk(q, to));
    // 점이 모자란 조각(빈 도형, 점 하나짜리 선)은 빼고 나머지만 읽음
    const tidy = g => { const okL = c => Array.isArray(c) && c.length > 1, okP = c => Array.isArray(c) && Array.isArray(c[0]) && c[0].length > 2, c = g && g.coordinates; if (!Array.isArray(c)) return null;
      if (g.type === 'LineString') return okL(c) ? g : null; if (g.type === 'Polygon') return okP(c) ? g : null; const l = g.type === 'MultiLineString' ? c.filter(okL) : g.type === 'MultiPolygon' ? c.filter(okP) : c; return l.length ? { ...g, coordinates: l } : null; };
    const kinds = {}, feats = files.flatMap(f => { const pts = [], out = (f.data.type === 'FeatureCollection' ? f.data.features || [] : [f.data]).flatMap(x => { const g = x && tidy(x.geometry); if (!g) { empty++; return []; } walk(g.coordinates, pts); return [{ x: { ...x, geometry: g }, layer: f.layer || guessLayer(f.name, x), file: f.name }]; });
      if (pts.length) { const q = bbox(pts), c = f.data.crs || null, id = cad ? '캐드 도면' : isDeg(q) ? '위경도(EPSG:4326)' : webMap(c, q) ? 'EPSG:3857' : crsName(c).replace(/^.*EPSG:+/i, 'EPSG:') || '좌표계 표시 없음'; (kinds[id] = kinds[id] || { crs: c, names: [], b: q }).names.push(f.name); } return out; });
    const ids = Object.keys(kinds); if (!ids.length) return { error: '파일에서 도형을 찾지 못했습니다.' };
    if (ids.length > 1) return { error: `파일마다 좌표계가 다릅니다. QGIS에서 같은 좌표계로 다시 저장해 주세요. (${ids.map(i => `${i}: ${[...new Set(kinds[i].names)].slice(0, 3).join(', ')}`).join(' / ')})` };
    const all = []; feats.forEach(f => walk(f.x.geometry.coordinates, all));
    // 캐드 도면은 원점 근처에 작게 그려도 위경도로 보지 않음
    const b = bbox(all), deg = !cad && isDeg(b), web = ids[0] === 'EPSG:3857'; let k = 1, m = 1;
    if (deg) { k = Math.cos((b[1] + b[3]) / 2 * Math.PI / 180) * 111320; m = 110950; }
    // 웹지도 좌표(3857)는 숫자가 미터처럼 보이지만 한국에서는 실제보다 약 1.24배 길어서, 위도에 맞게 줄임
    if (web) { const A = 6378137, e2 = 0.00669438, t = 2 * Math.atan(Math.exp((b[1] + b[3]) / 2 / A)) - Math.PI / 2, q = 1 - e2 * Math.sin(t) ** 2; k = Math.cos(t) / Math.sqrt(q); m = Math.cos(t) * (1 - e2) / q ** 1.5; }
    plan.geo = { x: b[0], y: b[1], k, m, crs: kinds[ids[0]].crs, ...(cad ? { cad: { unit: cad.unit, f: cad.f } } : {}) };
    const pt = c => [(c[0] - b[0]) * k, (c[1] - b[1]) * m];
    const ringOf = c => { const r = c.map(pt), a = r[0], z = r[r.length - 1]; if (r.length > 3 && Math.hypot(a[0] - z[0], a[1] - z[1]) < 0.01) r.pop(); return r; };
    // 어떤 칸이 있고, 그중 무엇을 읽었는지
    const cols = {}, used = {}, sure = {}, has = v => v !== null && v !== undefined && v !== '' && typeof v !== 'object';
    feats.forEach(({ x, layer }) => { if (!LINK[layer]) return; const p = x.properties || {}, c = cols[layer] = cols[layer] || {}, u = used[layer] = used[layer] || {}; Object.keys(p).forEach(k => { if (!/^(layer|레이어)$/i.test(k) && has(p[k]) && !c[k]) c[k] = String(p[k]).slice(0, 20); }); Object.keys(LINK[layer]).forEach(a => { const q = keyOf(p, KEY[a], FITS[a]); if (q !== undefined && (!u[a] || (!sure[layer + a] && FITS[a](nfc(p[q]))))) { u[a] = q; sure[layer + a] = FITS[a](nfc(p[q])); } }); });
    Object.keys(link).forEach(l => used[l] && Object.assign(used[l], link[l]));
    const get = (p, layer, a) => link[layer] && link[layer][a] ? (has(p[link[layer][a]]) ? p[link[layer][a]] : undefined) : pick(p, KEY[a], FITS[a]);
    const count = {}, odd = {}, pits = [], shut = c => c.length > 3 && Math.hypot((c[0][0] - c[c.length - 1][0]) * k, (c[0][1] - c[c.length - 1][1]) * m) < 1; let guessCls = 0, guessW = 0, skipped = 0, open = 0, plot = 0, parts = 0, tied = 0; const loose = {};
    feats.forEach(({ x, layer, file }) => {
      const p = x.properties || {}, g = x.geometry, pit = !!(cad && p['구멍']), n = pit ? 0 : (count[layer] = (count[layer] || 0) + 1), name = String(pick(p, KEY.name) || `${(layer === '시설' && kind({ name: file.replace(/\.(geo)?json$/i, '') }) || layer)} ${n}`);
      let polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [], lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      const state = String(pick(p, /상태|현황|구분/, FITS.state) || ''), fixed = /현황|기존/.test(state);
      if (layer === '도로') {
        polys.forEach(c => pit ? pits.push({ to: 'areas', ring: ringOf(c[0]) }) : plan.areas.push({ ring: ringOf(c[0]), holes: c.slice(1).map(ringOf), ...(/계획|신설/.test(state) ? { plan: true } : {}), ...(cad ? { _f: file } : {}) })); if (!lines.length && !polys.length) skipped++;
        lines.forEach((c, i) => {
          let w = parseFloat(get(p, '도로', 'w')), cls = String(get(p, '도로', 'cls') || ''); const sw = parseFloat(get(p, '도로', 'walk')), how = readHow(p['값출처']);
          cls = /주간선/.test(cls) ? '주간선' : /보조/.test(cls) ? '보조간선' : /집산/.test(cls) ? '집산' : /국지/.test(cls) ? '국지' : '';
          if (!(w > 0)) { w = { 주간선: 35, 보조간선: 25, 집산: 15 }[cls] || 8; guessW++; how.w = '짐작'; }
          if (!cls) { cls = w >= 35 ? '주간선' : w >= 20 ? '보조간선' : w >= 12 ? '집산' : '국지'; guessCls++; how.cls = '짐작'; }
          plan.roads.push({ id: `r${n}_${i}`, name, cls, w, walk: isNaN(sw) ? null : sw, pts: c.map(pt), fixed, ...putHow(how) });
        }); return;
      }
      // 면으로 그려야 할 것을 닫힌 선으로 그렸으면 면으로 봄
      if (layer && !polys.length && lines.length) { polys = lines.filter(shut).map(c => [c]); tied += polys.filter(c => Math.hypot((c[0][0][0] - c[0][c[0].length - 1][0]) * k, (c[0][0][1] - c[0][c[0].length - 1][1]) * m) > 0.01).length; if (!polys.length && layer === '구역 경계') { open++; return; } if (polys.length < lines.length) loose[layer] = (loose[layer] || 0) + lines.length - polys.length; if (!polys.length) return; }
      if (!polys.length || !layer) { skipped++; return; }
      // 캐드 도면의 '_구멍' 레이어는 면으로 세지 않고, 아래에서 같은 종류의 면에서 파냄
      if (pit && (layer === '공원' || layer === '용도지역')) { polys.forEach(c => pits.push({ to: layer === '공원' ? 'parks' : 'zones', ring: ringOf(c[0]), use: useOf(String(get(p, '용도지역', 'use') || '')) || '기타', mine: !!p['칠함'] })); return; }
      if (layer === '공원' && polys.length > 1) parts++;
      polys.forEach((c, i) => {
        const holes = c.slice(1).map(ringOf);
        const ring = ringOf(c[0]), id = `${layer}${n}_${i}`, t = String(get(p, '공원', 'type') || '') + name;
        if (layer === '계획 건물' || (layer === '건물' && /계획|신축/.test(state))) { const nm = pick(p, KEY.name); (plan.news = plan.news || []).push({ ring: ring.map(q => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]), ...(nm ? { name: String(nm) } : {}) }); }
        else if (layer === '건물') { const yr = +(String(get(p, '건물', 'year') || '').match(/(1[89]|20)\d\d/) || [])[0], ag = parseFloat(pick(p, KEY.age)), nm = pick(p, KEY.name); (plan.blds = plan.blds || []).push({ ring: ring.map(q => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]), y: yr || (ag >= 0 ? new Date().getFullYear() - Math.round(ag) : 0), ...(nm ? { name: String(nm) } : {}) }); }
        else if (layer === '구역 경계') { if (!plan.boundary || area(ring) > area(plan.boundary)) plan.boundary = ring; }
        else if (layer === '공원') plan.parks.push({ id, name, type: /어린이/.test(t) ? '어린이공원' : /근린/.test(t) ? '근린공원' : /소공원/.test(t) ? '소공원' : '기타', ring, holes, ...putHow(readHow(p['값출처'])), ...(fixed ? { fixed } : {}) });
        else if (layer === '용도지역') { const u = String(get(p, '용도지역', 'use') || name), use = useOf(u); if (!use && u !== '기타' && !/녹지|관리|농림|보전/.test(u)) odd[u.slice(0, 20)] = 1; const how = readHow(p['값출처']); if (/주택|산업/.test(u) && !/주거|공업/.test(u)) { plot++; how.use = '짐작'; } plan.zones.push({ use: use || '기타', ring, holes, ...putHow(how), ...(p['칠한자리'] ? { seed: pt(String(p['칠한자리']).split(',').map(Number)) } : cad && p['칠함'] ? { _mine: 1 } : {}), ...(cad ? { _q: x.seq } : {}) }); if (state === '가정') plan.noZone = true; }
        else if (layer === '시설') plan.facs.push({ id, name, ring });
        else plan.buffers.push({ id, name, ring, ...(fixed ? { fixed } : {}) });
      });
    });
    // 캐드 도면의 도로 면: 캐드에서는 도로 바깥 테두리와 그 안의 블록 테두리를 따로 그림. 같은 레이어에서 다른 면 안에 든 면은 도로로 둘러싸인 땅으로 보고 파내고, 그 안에 또 든 면은 다시 도로로 봄(짝수-홀수). 그대로 두면 블록까지 도로로 세어 도로율이 100%가 됨
    let blockN = 0; const blockL = {};
    if (cad) { const by = {}; plan.areas.forEach(o => (by[o._f] = by[o._f] || []).push(o));
      Object.keys(by).forEach(name => { const L = by[name], B = L.map(o => bbox(o.ring)), A = L.map(o => area(o.ring));
        const up = L.map((o, i) => { let t = -1; L.forEach((k, j) => { if (j !== i && A[j] > A[i] && (t < 0 || A[j] < A[t]) && B[j][0] <= B[i][0] && B[j][1] <= B[i][1] && B[j][2] >= B[i][2] && B[j][3] >= B[i][3] && o.ring.filter(q => inside(q, k.ring)).length * 2 > o.ring.length) t = j; }); return t; });
        const deep = i => { let d = 0; while (up[i] >= 0 && d < 99) { i = up[i]; d++; } return d; };
        L.forEach((o, i) => { if (deep(i) % 2) { (L[up[i]].holes = L[up[i]].holes || []).push(o.ring); o._cut = 1; blockN++; blockL[name] = 1; } }); });
      plan.areas = plan.areas.filter(o => !o._cut); plan.areas.forEach(o => delete o._f); }
    // 구멍은 그 자리를 감싸는 같은 종류의 면 가운데 가장 작은 것에서 파냄. 용도지역은 용도와 칠함 표시가 같은 면에서만 찾음
    let lone = 0; pits.forEach(h => { const a = area(h.ring), t = plan[h.to].filter(o => (h.to !== 'zones' || (o.use === h.use && !!(o._mine || o.seed) === h.mine)) && area(o.ring) > a && h.ring.filter(q => inside(q, o.ring)).length * 2 > h.ring.length).sort((u, v) => area(u.ring) - area(v.ring))[0]; if (t) (t.holes = t.holes || []).push(h.ring); else lone++; });
    // 캐드 도면에는 칠한 자리를 적을 수 없어, 면 안쪽의 한 점(가운데 높이에서 가장 넓은 구간의 가운데)으로 대신함
    plan.zones.forEach(z => { if (!z._mine) return; const q = bbox(z.ring), y = (q[1] + q[3]) / 2 + 1e-6, xs = spans(z, y); let w = null; for (let i = 0; i + 1 < xs.length; i += 2) if (!w || xs[i + 1] - xs[i] > w[1] - w[0]) w = [xs[i], xs[i + 1]]; z.seed = w ? [(w[0] + w[1]) / 2, y] : z.ring[0]; delete z._mine; });
    if (!plan.boundary) { const q = bbox([...plan.roads.flatMap(r => r.pts), ...plan.zones.flatMap(z => z.ring), ...plan.parks.flatMap(z => z.ring)]); if (q[0] > q[2]) return { error: '구역 경계나 도로, 공원, 용도지역으로 읽을 수 있는 도형이 없습니다.' }; plan.boundary = [[q[0], q[1]], [q[2], q[1]], [q[2], q[3]], [q[0], q[3]]]; notes.push(open ? `구역 경계 선이 닫혀 있지 않아 전체를 감싸는 네모로 대신했습니다. ${app}에서 끝점을 이어 주세요.` : '구역 경계 파일이 없어 전체를 감싸는 네모로 대신했습니다.'); }
    if (!plan.zones.length) { plan.zones.push({ use: '주거', ring: plan.boundary }); plan.noZone = true; notes.push('용도지역 파일이 없어 전체를 주거지역으로 봤습니다. 용도 칠하기로 바꿀 수 있습니다.'); }
    if (guessCls) notes.push(`도로 ${guessCls}개는 등급이 없어 폭으로 짐작했습니다.`);
    if (guessW) notes.push(`도로 ${guessW}개는 폭이 없어 등급별로 흔한 폭을 넣었습니다.`);
    if (plan.parks.some(p => p.type === '기타')) notes.push('종류를 알 수 없는 공원이 있습니다. \'공원까지 거리\'의 단추로 크기에 따라 한 번에 나누거나, 지도에서 공원을 눌러 정할 수 있습니다.');
    if (plan.areas.length && !plan.roads.length) notes.push('도로가 면으로 되어 있습니다. 도로율은 계산하지만, 도로 간격과 보도 폭을 보려면 도로 중심선(선) 파일도 필요합니다.');
    if (parts) notes.push(`여러 조각으로 된 공원 ${parts}개는 조각마다 따로 공원으로 셉니다. 공원 크기도 조각별로 봅니다.`);
    if (plot) notes.push(`땅 ${plot}곳은 용도지역이 아니라 토지이용 이름이라, 주택은 주거로, 산업은 공업으로 봤습니다.`);
    if (Object.keys(odd).length) notes.push(`무슨 용도인지 몰라 '기타'로 둔 이름이 있습니다: ${Object.keys(odd).slice(0, 5).join(', ')}`);
    // 용도지역이 겹치면 직접 칠한 곳을 먼저 보고, 나머지는 작은 면부터 봄. 파일 속 순서에 기대지 않아야 같은 구역을 QGIS 파일과 캐드 도면으로 올렸을 때 결과가 같음
    { const mine = plan.zones.filter(z => z.seed), rest = plan.zones.filter(z => !z.seed), r1 = v => Math.round(v * 10); if (cad) mine.sort((a, b) => a._q - b._q);
      rest.sort((a, b) => Math.round(net(a)) - Math.round(net(b)) || r1(a.ring[0][0]) - r1(b.ring[0][0]) || r1(a.ring[0][1]) - r1(b.ring[0][1])); plan.zones = [...mine, ...rest]; plan.zones.forEach(z => delete z._q); }
    if (blockN) notes.push(`도로 면 안쪽에 따로 그린 면 ${blockN}개는 도로로 둘러싸인 땅(블록)으로 보고 도로에서 뺐습니다. (레이어: ${Object.keys(blockL).slice(0, 4).join(', ')}${Object.keys(blockL).length > 4 ? ' 등' : ''})`);
    if (lone) notes.push(`구멍 레이어의 면 ${lone}개는 감싸는 면을 찾지 못해 뺐습니다. 구멍은 같은 종류의 면 안쪽에 그려 주세요.`);
    if (sum.road[0]) notes.push(`이어 그린 선 ${sum.road[0]}개를 도로 ${sum.road[1]}개로 합쳤습니다.`); if (sum.ring[0]) notes.push(`따로 그린 선 ${sum.ring[0]}개를 이어 면 ${sum.ring[1]}개로 읽었습니다.`);
    if (tied) notes.push(`끝이 1m 안으로 벌어진 선 ${tied}개는 이어서 면으로 읽었습니다.`);
    if (Object.keys(loose).length) notes.push(`닫히지 않은 선은 면으로 읽지 못해 뺐습니다: ${Object.entries(loose).map(k => `${k[0]} ${k[1]}개`).join(', ')}. ${app}에서 끝점을 이어 주세요.`);
    if (cad && !plan.roads.length) notes.push('도로 중심선을 찾지 못했습니다. 도로 양쪽 경계선만 있는 도면은 도로 간격과 보도 폭을 점검할 수 없으니, 중심선을 그린 레이어를 \'도로\'로 골라주세요.');
    if (empty) notes.push(`모양이 비어 있는 줄 ${empty}개는 뺐습니다.`);
    if (skipped) notes.push(`도형 ${skipped}개는 읽지 못해 뺐습니다.`);
    return { plan, notes, cols, used };
  }
  function toGeo(plan) {
    const g = plan.geo || { x: 0, y: 0, k: 1, m: 1 }, back = p => [p[0] / g.k + g.x, p[1] / g.m + g.y];
    const f = [], poly = (layer, ring, p, holes) => f.push({ type: 'Feature', properties: { layer, ...p }, geometry: { type: 'Polygon', coordinates: [ring, ...(holes || [])].map(h => [...h, h[0]].map(back)) } });
    poly('구역 경계', plan.boundary, {}); plan.zones.forEach(z => poly('용도지역', z.ring, { 용도: z.use, ...saveHow(z), ...(z.seed ? { 칠한자리: back(z.seed).join(',') } : plan.noZone ? { 상태: '가정' } : {}) }, z.holes)); (plan.areas || []).forEach(o => poly('도로', o.ring, o.plan ? { 상태: '계획' } : {}, o.holes));
    plan.roads.forEach(r => f.push({ type: 'Feature', properties: { layer: '도로', 이름: r.name, 등급: r.cls, 폭: r.w, 보도폭: r.walk, ...saveHow(r), ...(r.fixed ? { 상태: '현황' } : {}) }, geometry: { type: 'LineString', coordinates: r.pts.map(back) } }));
    plan.parks.forEach(p => poly('공원', p.ring, { 이름: p.name, 종류: p.type, ...saveHow(p), ...(p.fixed ? { 상태: '현황' } : {}) }, p.holes)); plan.facs.forEach(p => poly('시설', p.ring, { 이름: p.name })); plan.buffers.forEach(p => poly('완충녹지', p.ring, { 이름: p.name, ...(p.fixed ? { 상태: '현황' } : {}) }));
    (plan.blds || []).forEach(o => poly('건물', o.ring, { ...(o.name ? { 이름: o.name } : {}), ...(o.y ? { 준공: o.y } : {}) })); (plan.news || []).forEach(o => poly('계획 건물', o.ring, o.name ? { 이름: o.name } : {}));
    return { type: 'FeatureCollection', ...(g.crs ? { crs: g.crs } : {}), features: f };
  }

  // ---- 캐드 도면(DXF) 읽기와 쓰기 ----
  // 캐드 도면에는 좌표계가 없고 단위도 그리는 사람이 정하므로, 읽을 때 미터로 바꾸고 저장할 때 원래 단위와 자리로 되돌림
  const CAD_UNIT = { mm: 0.001, cm: 0.01, m: 1, km: 1000, inch: 0.0254, ft: 0.3048 }, INS = { 1: 'inch', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm', 7: 'km' };
  const CAD_KIND = { INSERT: '블록', HATCH: '해치', TEXT: '글자', MTEXT: '글자', ATTRIB: '글자', ATTDEF: '글자', DIMENSION: '치수', LEADER: '지시선', MLEADER: '지시선', POINT: '점', ELLIPSE: '타원', SOLID: '채운 면', IMAGE: '그림', VIEWPORT: '뷰포트', '3DFACE': '3D 면', REGION: '영역', XLINE: '무한선', RAY: '무한선' };
  // 파일 내용을 글자로. 2007년 이전 형식은 한글이 CP949로 적혀 있음
  function dxfText(buf) {
    const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf), head = String.fromCharCode(...u.slice(0, 22));
    if (/^AC10\d\d/.test(head)) return { error: 'DWG 파일은 읽을 수 없습니다. 캐드에서 \'다른 이름으로 저장\'을 눌러 DXF로 저장해 주세요.' };
    if (head.startsWith('AutoCAD Binary DXF')) return { error: '바이너리 DXF는 읽을 수 없습니다. 캐드에서 ASCII DXF로 다시 저장해 주세요.' };
    const utf = new TextDecoder('utf-8').decode(u); if (!utf.includes('\uFFFD')) return { text: utf };
    try { return { text: new TextDecoder('euc-kr').decode(u) }; } catch (e) { return { text: utf }; }
  }
  // 레이어 이름에서 값 읽기: '도로_보조간선_20' -> 등급과 폭, '공원_어린이' -> 종류, '용도_주거' -> 용도. 읽은 값은 '레이어'로 표시해 둠
  function cadName(name) {
    const s = nfc(name).trim(), parts = s.split(/[_\-\s]+/).filter(Boolean), p = {}, how = [];
    let layer = /^시설/.test(s) ? '시설' : /도로.*(경계|외곽|연석|edge)|(경계|외곽)선?.*도로/i.test(s) ? SKIP : guessLayer(s, null) || SKIP;
    if (layer === '공원' && /완충/.test(s)) layer = '완충녹지';
    // 건물은 이름만으로 이미 있는 건물인지 새로 짓는 건물인지 알 수 없음. '건물', '기존건물', '건물_현황', '건물_주변'처럼 분명할 때만 골라 두고('건물_계획', '건물_신규'는 계획 건물), 나머지(BUILDING, BLDG 등)는 사용자가 고르게 함. 잘못 고르면 헐어야 하는 건물 수가 틀리게 나옴
    if (layer === '건물' && !/^(건물|건축물)$|현황|기존|주변|exist/i.test(s)) return { layer: SKIP, props: {}, unsure: '건물' };
    if (layer === '도로') { const c = parts.map(k => /주간선/.test(k) ? '주간선' : /보조/.test(k) ? '보조간선' : /집산/.test(k) ? '집산' : /국지/.test(k) ? '국지' : '').find(Boolean), w = parts.map(k => /^\d+(\.\d+)?m?$/i.test(k) ? parseFloat(k) : 0).find(v => v >= 3 && v <= 80); if (c) { p['등급'] = c; how.push('cls=레이어'); } if (w) { p['폭'] = w; how.push('w=레이어'); } }
    if (layer === '공원') { const t = /어린이/.test(s) ? '어린이공원' : /근린/.test(s) ? '근린공원' : /소공원/.test(s) ? '소공원' : ''; if (t) { p['종류'] = t; how.push('type=레이어'); } }
    if (layer === '용도지역') { const u = useOf(s) || (/기타|녹지/.test(s) ? '기타' : ''); if (u) { p['용도'] = u; how.push('use=레이어'); } if (parts.includes('칠함')) p['칠함'] = 1; }
    // 이름 끝에 붙는 표시: '_구멍'은 같은 종류의 면에서 파낼 자리, '_현황'(또는 '_기존', '_주변')은 이미 있는 것, '도로면_계획'은 새로 만드는 도로 면, '용도_주거_가정'은 용도를 정하지 않아 임시로 둔 것
    if (parts.includes('구멍') && ['용도지역', '공원', '도로'].includes(layer)) p['구멍'] = 1;
    const st = parts.some(k => /^(현황|기존|주변)$/.test(k)) && ['도로', '공원', '완충녹지'].includes(layer) ? '현황' : parts.includes('계획') && layer === '도로' ? '계획' : parts.includes('가정') && layer === '용도지역' ? '가정' : ''; if (st) p['상태'] = st;
    if (layer === '시설') p['이름'] = s.replace(/^시설[_\-\s]*/, '') || s;
    if (how.length) p['값출처'] = how.join(',');
    return { layer, props: p };
  }
  // 굽은 구간(벌지)을 짧은 직선으로 나눔
  function bulge(a, b, g) {
    const t = 4 * Math.atan(g), k = (1 - g * g) / (4 * g), c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k], r = far2(a, c), s = Math.atan2(a[1] - c[1], a[0] - c[0]), n = Math.max(2, Math.ceil(Math.abs(t) / (Math.PI / 18))), out = [];
    for (let i = 1; i < n; i++) out.push([c[0] + r * Math.cos(s + t * i / n), c[1] + r * Math.sin(s + t * i / n)]); return out;
  }
  const arc = (c, r, a, b) => { while (b <= a) b += 360; const n = Math.max(2, Math.ceil((b - a) / 10)), out = []; for (let i = 0; i <= n; i++) { const t = (a + (b - a) * i / n) * Math.PI / 180; out.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } return out; };
  // DXF 글자를 레이어별 도형으로. unit을 주면 그 단위로 읽고, 없으면 도면에 적힌 단위나 크기로 정함
  function fromDxf(name, text, unit) {
    const L = String(text).split(/\r\n|\r|\n/), ents = [], unread = {}; let sec = '', ins = 0, ver = '', cur = null, poly = null, paper = 0, curve = 0;
    if (L.length < 8 || isNaN(parseInt(L[0], 10))) return { error: `${name}은 DXF 파일이 아닌 것 같습니다. 캐드에서 DXF로 저장한 파일인지 확인해 주세요.` };
    const fix = t => t.replace(/\\U\+([0-9A-Fa-f]{4})/g, (m, h) => String.fromCharCode(parseInt(h, 16)));
    const close = () => {
      const e = cur; cur = null; if (!e || sec !== 'ENTITIES') return; if (e.t === 'VERTEX') { if (poly) { poly.v.push({ x: e.x[0] || 0, y: e.y[0] || 0, g: e.g[0] || 0 }); } return; } if (e.t === 'SEQEND') { if (poly) ents.push(poly); poly = null; return; }
      if (e.paper) { paper++; return; } const P = e.x.map((x, i) => [x, e.y[i] || 0]);
      if (e.t === 'LINE') { if (e.x.length && e.x1 !== undefined) ents.push({ layer: e.layer, pts: [P[0], [e.x1, e.y1 || 0]] }); }
      else if (e.t === 'LWPOLYLINE') ents.push({ layer: e.layer, v: e.v, shut: !!(e.flag & 1) });
      else if (e.t === 'POLYLINE') { if (e.flag & 80) unread['3D 그물'] = (unread['3D 그물'] || 0) + 1; else poly = { layer: e.layer, v: [], shut: !!(e.flag & 1) }; }
      else if (e.t === 'ARC') { if (e.r > 0) ents.push({ layer: e.layer, pts: arc(P[0], e.r, e.a || 0, e.b === undefined ? 360 : e.b) }); }
      else if (e.t === 'CIRCLE') { if (e.r > 0) ents.push({ layer: e.layer, pts: arc(P[0], e.r, 0, 360).slice(0, -1), shut: true }); }
      else if (e.t === 'SPLINE') { const f = e.fx.map((x, i) => [x, e.fy[i] || 0]), q = f.length > 1 ? f : P; if (q.length > 1) { ents.push({ layer: e.layer, pts: q, shut: !!(e.flag & 1) }); curve++; } }
      else { const k = CAD_KIND[e.t] || e.t; unread[k] = (unread[k] || 0) + 1; }
    };
    for (let i = 0; i + 1 < L.length; i += 2) {
      const c = parseInt(L[i], 10), v = L[i + 1].trim(); if (isNaN(c)) return { error: `${name}의 ${i + 1}번째 줄을 읽을 수 없습니다. 캐드에서 DXF로 다시 저장해 주세요.` };
      if (c === 0) { close(); if (v === 'SECTION') { sec = '?'; continue; } if (v === 'ENDSEC') { sec = ''; continue; } if (v === 'EOF') break; if (sec === 'ENTITIES') cur = { t: v, layer: '0', x: [], y: [], g: [], v: [], fx: [], fy: [], flag: 0 }; continue; }
      if (sec === '?' && c === 2) { sec = v; continue; }
      if (sec === 'HEADER') { if (c === 9) cur = { t: v }; else if (cur && cur.t === '$INSUNITS' && c === 70) ins = +v; else if (cur && cur.t === '$ACADVER' && c === 1) ver = v; continue; }
      if (!cur || sec !== 'ENTITIES') continue; const n = parseFloat(v);
      if (c === 8) cur.layer = fix(v) || '0'; else if (c === 67) cur.paper = +v === 1; else if (c === 70) cur.flag = +v || 0; else if (c === 40) cur.r = n; else if (c === 50) cur.a = n; else if (c === 51) cur.b = n;
      else if (c === 10) { cur.x.push(n); cur.v.push({ x: n, y: 0, g: 0 }); } else if (c === 20) { cur.y.push(n); if (cur.v.length) cur.v[cur.v.length - 1].y = n; } else if (c === 42) { cur.g.push(n); if (cur.v.length) cur.v[cur.v.length - 1].g = n; }
      else if (c === 11) { cur.x1 = n; cur.fx.push(n); } else if (c === 21) { cur.y1 = n; cur.fy.push(n); }
    }
    close(); if (poly) ents.push(poly);
    // 꼭짓점과 굽은 구간을 점의 줄로
    const shapes = ents.map(e => { if (e.pts) return e; const pts = []; e.v.forEach((p, i) => { pts.push([p.x, p.y]); const q = e.v[i + 1] || (e.shut ? e.v[0] : null); if (p.g && q) pts.push(...bulge([p.x, p.y], [q.x, q.y], p.g)); }); return { layer: e.layer, pts, shut: e.shut }; })
      .filter(e => e.pts.length > (e.shut ? 2 : 1) && e.pts.every(p => isFinite(p[0]) && isFinite(p[1])));
    if (!shapes.length) return { error: `${name}에서 선이나 면을 찾지 못했습니다.` + (Object.keys(unread).length ? ` (읽지 못한 것: ${Object.entries(unread).map(k => `${k[0]} ${k[1]}개`).join(', ')})` : '') };
    // 단위: 도면에 적힌 단위로 본 크기가 말이 되면 그대로, 아니면 크기로 짐작(50km보다 크면 mm로 봄)
    // 크기는 도형 대부분이 모인 곳으로 잼. 멀리 떨어진 도형 몇 개(지우다 남은 선 등) 때문에 도면이 수백 km로 보이지 않게, 도형 100개에 1개꼴로 양 끝을 빼고 봄
    const box = shapes.map(e => bbox(e.pts)), span = (i, j) => { const s = box.flatMap(q => [q[i], q[j]]).sort((p, q) => p - q), k = Math.floor(s.length / 100); return [s[k], s[s.length - 1 - k]]; };
    const X = span(0, 2), Y = span(1, 3), big = Math.max(X[1] - X[0], Y[1] - Y[0]), fits = u => big * CAD_UNIT[u] >= 50 && big * CAD_UNIT[u] <= 30000; let how = '고른 단위';
    const far = {}; let farN = 0; box.forEach((q, i) => { if (q[2] < X[0] - big || q[0] > X[1] + big || q[3] < Y[0] - big || q[1] > Y[1] + big) { far[shapes[i].layer] = 1; farN++; } });
    if (!CAD_UNIT[unit]) { const w = INS[ins]; if (w && fits(w)) { unit = w; how = '도면에 적힌 단위'; } else { unit = big >= 50000 ? 'mm' : 'm'; how = w ? `도면에는 ${w}로 적혀 있지만 크기가 맞지 않아 짐작한 단위` : '크기로 짐작한 단위'; } }
    const f = CAD_UNIT[unit], cad = { unit, f, src: nfc(name) }, by = {}, r3 = v => Math.round(v * f * 1000) / 1000;
    shapes.forEach((e, i) => { const k = by[e.layer] = by[e.layer] || { ...cadName(e.layer), list: [] }, c = e.pts.map(p => [r3(p[0]), r3(p[1])]); k.list.push({ type: 'Feature', seq: i, properties: k.props, geometry: e.shut ? { type: 'Polygon', coordinates: [[...c, c[0]]] } : { type: 'LineString', coordinates: c } }); });
    const files = Object.keys(by).map(k => ({ name: k, layer: by[k].layer, auto: false, cad, count: by[k].list.length, data: { type: 'FeatureCollection', features: by[k].list } }));
    const notes = [], no = Object.entries(unread), unsure = Object.keys(by).filter(k => by[k].unsure); if (unsure.length) notes.push(`건물로 보이는 레이어(${unsure.slice(0, 3).join(', ')}${unsure.length > 3 ? ' 등' : ''})는 이미 있는 건물인지 새로 짓는 건물인지 알 수 없어 골라 두지 않았습니다. 아래에서 '건물'이나 '계획 건물'로 골라 주세요.`);
    if (no.length) notes.push(`캐드 도면에서 읽지 않은 것: ${no.map(k => `${k[0]} ${k[1]}개`).join(', ')}. 선과 닫힌 면만 읽습니다.`);
    if (farN) notes.push(`다른 도형들과 멀리 떨어진 도형 ${farN}개가 있습니다(레이어: ${Object.keys(far).slice(0, 3).join(', ')}${Object.keys(far).length > 3 ? ' 등' : ''}). 단위를 정할 때는 빼고 봤습니다. 이 레이어를 쓰면 구역이 아주 크게 나올 수 있으니 캐드에서 지워 주세요.`);
    if (paper) notes.push(`배치(종이) 공간에 그린 도형 ${paper}개는 읽지 않았습니다.`); if (curve) notes.push(`자유 곡선(스플라인) ${curve}개는 점을 직선으로 이어 읽어서 모양이 조금 다를 수 있습니다.`);
    return { files, unit, how, notes, ver };
  }
  // 고른 레이어들이 차지하는 크기(m). 단위가 맞는지 사용자가 볼 수 있게 함
  function cadSize(files) { const pts = [], walk = c => typeof c[0] === 'number' ? pts.push(c) : c.forEach(walk); files.filter(f => f.cad && f.layer !== SKIP).forEach(f => f.data.features.forEach(x => walk(x.geometry.coordinates))); if (!pts.length) return null; const b = bbox(pts); return [b[2] - b[0], b[3] - b[1]]; }
  // 끝이 맞닿은 선을 이음. 캐드에서는 도로 하나나 공원 둘레를 선 여러 개로 나누어 그리는 일이 많음. 정확히 두 끝이 만나고 꺾임이 turn도 이하일 때만 이음
  function joinLines(L, tol, turn) {
    const nodes = [], cell = {}, at = p => { const x = Math.floor(p[0] / tol), y = Math.floor(p[1] / tol); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of cell[(x + a) + ',' + (y + b)] || []) if (far2(nodes[n].p, p) <= tol) return n; nodes.push({ p, e: [] }); (cell[x + ',' + y] = cell[x + ',' + y] || []).push(nodes.length - 1); return nodes.length - 1; };
    const N = L.map((c, i) => [0, 1].map(t => { const n = at(t ? c[c.length - 1] : c[0]); nodes[n].e.push([i, t]); return n; })), out = (c, t) => { const a = t ? c[c.length - 1] : c[0], b = t ? c[c.length - 2] : c[1]; return [a[0] - b[0], a[1] - b[1]]; };
    const next = (i, t) => { const e = nodes[N[i][t]].e; if (e.length !== 2) return null; const o = e.find(k => k[0] !== i); if (!o) return null; const u = out(L[i], t), v = out(L[o[0]], o[1]), d = Math.acos(Math.max(-1, Math.min(1, -(u[0] * v[0] + u[1] * v[1]) / ((Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1])) || 1)))) * 180 / Math.PI; return d <= turn ? o : null; };
    const done = L.map(() => false), res = [], go = (i, t) => { const pts = t ? L[i].slice() : L[i].slice().reverse(); done[i] = true; let n = 1, at = [i, t], shut = false; for (;;) { const o = next(at[0], at[1]); if (!o) break; if (o[0] === i) { shut = true; break; } if (done[o[0]]) break; done[o[0]] = true; pts.push(...(o[1] ? L[o[0]].slice().reverse() : L[o[0]]).slice(1)); at = [o[0], 1 - o[1]]; n++; } res.push({ pts, n, shut }); };
    L.forEach((c, i) => [0, 1].forEach(t => { if (!done[i] && !next(i, t)) go(i, 1 - t); })); L.forEach((c, i) => { if (!done[i]) go(i, 1); });
    return res;
  }
  // 레이어 이름에 폭이 없는 도로 레이어에 사용자가 적은 폭(f.w)을 넣음
  const cadWidth = f => { const w = parseFloat(f.w); if (f.layer !== '도로' || !(w >= 3 && w <= 80)) return f; return { ...f, data: { ...f.data, features: f.data.features.map(x => x.properties['폭'] ? x : { ...x, properties: { ...x.properties, 폭: w, 값출처: [x.properties['값출처'], 'w=한꺼번에'].filter(Boolean).join(',') } }) } }; };
  // 캐드 레이어 하나의 선을 이어 줌. 도로는 곧게 이어지는 선끼리, 면이어야 하는 것은 닫힐 때까지
  function cadJoin(f, sum) {
    const F = f.data.features, road = f.layer === '도로', gap = c => far2(c[0], c[c.length - 1]), pick = x => x.geometry.type === 'LineString' && (road || !(x.geometry.coordinates.length > 3 && gap(x.geometry.coordinates) < 1));
    const lines = F.filter(pick); if (lines.length < 2 || lines.length > 20000) return f; const J = joinLines(lines.map(x => x.geometry.coordinates), 0.5, road ? 30 : 180), p = lines[0].properties;
    const made = J.map(k => { if (k.n > 1) { sum[road ? 'road' : k.shut ? 'ring' : 'open'][0] += k.n; sum[road ? 'road' : k.shut ? 'ring' : 'open'][1]++; } const c = k.pts; return { type: 'Feature', properties: p, geometry: k.shut && !road ? { type: 'Polygon', coordinates: [[...c, c[0]]] } : { type: 'LineString', coordinates: k.shut ? [...c, c[0]] : c } }; });
    return { ...f, data: { ...f.data, features: [...F.filter(x => !pick(x)), ...made] } };
  }
  // 캐드에서 열 수 있는 파일(DXF)로. 2007 형식이라 한글 레이어 이름이 UTF-8로 들어감. 레이어 이름은 cadName이 읽는 이름과 같음
  function toDxf(plan) {
    const g = plan.geo || { x: 0, y: 0, k: 1, m: 1 }, cad = g.cad, local = !cad && (g.k !== 1 || g.m !== 1), f = cad ? cad.f : 1, r4 = v => Math.round(v * 1e4) / 1e4, back = p => local ? [r4(p[0]), r4(p[1])] : [r4((p[0] + g.x) / f), r4((p[1] + g.y) / f)];
    const safe = t => nfc(t).replace(/[<>/\\":;?*|=,'`\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200), num = v => String(Math.round(v * 100) / 100), E = [], layers = {}, COLOR = { 구역경계: 7, 도로: 1, 도로면: 8, 공원: 3, 용도: 2, 시설: 5, 완충녹지: 94, 건물: 9, 계획건물: 6 };
    const put = (layer, pts, shut) => { layers[layer] = COLOR[layer.split('_')[0]] || 7; E.push({ layer, pts: pts.map(back), shut }); };
    const face = (layer, o) => { put(layer, o.ring, 1); (o.holes || []).forEach(q => put(layer + '_구멍', q, 1)); }, was = o => o.fixed ? '_현황' : '';   // 구멍은 '_구멍' 레이어에 따로 그림
    put('구역경계', plan.boundary, 1); plan.zones.forEach(z => face(`용도_${z.use}${z.seed ? '_칠함' : plan.noZone ? '_가정' : ''}`, z)); (plan.areas || []).forEach(o => [o.ring, ...(o.holes || [])].forEach(q => put(`도로면${o.plan ? '_계획' : ''}`, q, 1)));   // 도로 면의 구멍은 같은 레이어에 그림. 읽을 때 안쪽 면을 파냄
    plan.roads.forEach(r => put(`도로_${r.cls}_${num(r.w)}${was(r)}`, r.pts, 0)); plan.parks.forEach(k => face(`공원_${k.type.replace(/공원$/, '') || '기타'}`.replace('공원_소', '공원_소공원') + was(k), k));
    plan.facs.forEach(o => put(safe(`시설_${o.name}`) || '시설', o.ring, 1)); plan.buffers.forEach(o => put('완충녹지' + was(o), o.ring, 1)); (plan.blds || []).forEach(o => put('건물', o.ring, 1)); (plan.news || []).forEach(o => put('계획건물', o.ring, 1));
    // 레이어 이름에 담지 못해 빠지는 값
    const lost = [], n = (l, t) => (l || []).filter(t).length, say = (c, t) => c && lost.push(t);
    say(n(plan.roads, r => typeof r.walk === 'number'), `보도 폭 ${n(plan.roads, r => typeof r.walk === 'number')}개`); say(plan.pop > 0, '계획 인구'); say(plan.roads.length + plan.parks.length, '도로와 공원의 이름'); say(n(plan.blds, o => o.y), '건물을 지은 해'); say(n([...plan.roads, ...plan.parks, ...plan.zones], o => o.how), '짐작한 값이라는 표시');
    // 파일 쓰기. 모든 것에 번호(핸들)를 붙여야 오토캐드가 엶
    let h = 0x30; const o = [], w = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]).padStart(3, ' '), String(a[i + 1])); }, H = () => (h++).toString(16).toUpperCase();
    const b = bbox(E.flatMap(e => e.pts)), table = (name, rows, extra = []) => { const id = H(); w(0, 'TABLE', 2, name, 5, id, 330, 0, 100, 'AcDbSymbolTable', 70, rows.length, ...extra); rows.forEach(r => w(0, name, name === 'DIMSTYLE' ? 105 : 5, H(), 330, id, 100, 'AcDbSymbolTableRecord', ...r)); w(0, 'ENDTAB'); };
    w(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1021', 9, '$DWGCODEPAGE', 3, 'ANSI_949', 9, '$INSUNITS', 70, cad ? +Object.keys(INS).find(k => INS[k] === cad.unit) || 6 : 6, 9, '$MEASUREMENT', 70, 1, 9, '$EXTMIN', 10, b[0], 20, b[1], 30, 0, 9, '$EXTMAX', 10, b[2], 20, b[3], 30, 0, 9, '$HANDSEED', 5, 'FFFFF', 0, 'ENDSEC');
    w(0, 'SECTION', 2, 'CLASSES', 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES');
    table('VPORT', [[100, 'AcDbViewportTableRecord', 2, '*ACTIVE', 70, 0, 10, 0, 20, 0, 11, 1, 21, 1, 12, r4((b[0] + b[2]) / 2), 22, r4((b[1] + b[3]) / 2), 13, 0, 23, 0, 14, 10, 24, 10, 15, 10, 25, 10, 16, 0, 26, 0, 36, 1, 17, 0, 27, 0, 37, 0, 40, r4((b[3] - b[1]) * 1.1 || 100), 41, 1.6, 42, 50, 43, 0, 44, 0, 50, 0, 51, 0, 71, 0, 72, 100, 73, 1, 74, 3, 75, 0, 76, 0, 77, 0, 78, 0]]);
    table('LTYPE', ['ByBlock', 'ByLayer', 'Continuous'].map(k => [100, 'AcDbLinetypeTableRecord', 2, k, 70, 0, 3, k === 'Continuous' ? 'Solid line' : '', 72, 65, 73, 0, 40, 0]));
    table('LAYER', [['0', 7], ...Object.entries(layers)].map(([k, c]) => [100, 'AcDbLayerTableRecord', 2, k, 70, 0, 62, c, 6, 'Continuous']));
    table('STYLE', [[100, 'AcDbTextStyleTableRecord', 2, 'Standard', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 2.5, 3, 'txt', 4, '']]); table('VIEW', []); table('UCS', []); table('APPID', [[100, 'AcDbRegAppTableRecord', 2, 'ACAD', 70, 0]]);
    table('DIMSTYLE', [[100, 'AcDbDimStyleTableRecord', 2, 'Standard', 70, 0]], [100, 'AcDbDimStyleTable', 71, 1]);
    const br = [H(), H()], tb = H(); w(0, 'TABLE', 2, 'BLOCK_RECORD', 5, tb, 330, 0, 100, 'AcDbSymbolTable', 70, 2); ['*Model_Space', '*Paper_Space'].forEach((k, i) => w(0, 'BLOCK_RECORD', 5, br[i], 330, tb, 100, 'AcDbSymbolTableRecord', 100, 'AcDbBlockTableRecord', 2, k, 70, 0, 280, 1, 281, 0)); w(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS');
    ['*Model_Space', '*Paper_Space'].forEach((k, i) => { w(0, 'BLOCK', 5, H(), 330, br[i], 100, 'AcDbEntity', ...(i ? [67, 1] : []), 8, '0', 100, 'AcDbBlockBegin', 2, k, 70, 0, 10, 0, 20, 0, 30, 0, 3, k, 1, ''); w(0, 'ENDBLK', 5, H(), 330, br[i], 100, 'AcDbEntity', ...(i ? [67, 1] : []), 8, '0', 100, 'AcDbBlockEnd'); });
    w(0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    E.forEach(e => { w(0, 'LWPOLYLINE', 5, H(), 330, br[0], 100, 'AcDbEntity', 8, e.layer, 100, 'AcDbPolyline', 90, e.pts.length, 70, e.shut, 43, 0); e.pts.forEach(p => w(10, p[0], 20, p[1])); });
    const d1 = H(), d2 = H(); w(0, 'ENDSEC', 0, 'SECTION', 2, 'OBJECTS', 0, 'DICTIONARY', 5, d1, 330, 0, 100, 'AcDbDictionary', 281, 1, 3, 'ACAD_GROUP', 350, d2, 0, 'DICTIONARY', 5, d2, 330, d1, 100, 'AcDbDictionary', 281, 1, 0, 'ENDSEC', 0, 'EOF');
    return { text: o.join('\r\n') + '\r\n', lost, unit: cad ? cad.unit : 'm', local, layers: Object.keys(layers).length };
  }

  // ---- 연습용 가상 구역 ----
  const box = (x1, y1, x2, y2) => [[x1, y1], [x2, y1], [x2, y2], [x1, y2]];
  function sample() {
    const v = (id, name, cls, w, walk, x, y1 = 0, y2 = 760) => ({ id, name, cls, w, walk, pts: [[x, y1], [x, y2]] }), h = (id, name, cls, w, walk, y, x1 = 0, x2 = 1000) => ({ id, name, cls, w, walk, pts: [[x1, y], [x2, y]] });
    const plan = {
      name: '연습용 가상 구역', pop: 4000, boundary: box(0, 0, 1000, 760),
      zones: [{ use: '상업', ring: box(440, 20, 700, 260) }, { use: '공업', ring: box(750, 0, 1000, 760) }, { use: '주거', ring: box(0, 0, 750, 760) }],
      roads: [h('h1', '남쪽대로', '주간선', 35, 4, 20), h('h2', '시장길', '집산', 15, 2.5, 260), h('h3', '중앙로', '보조간선', 25, 3, 500), h('h4', '언덕길', '집산', 15, 2, 700),
        v('v1', '서쪽로', '보조간선', 25, 3, 20), v('v2', '학교길', '집산', 15, 2, 420), v('v3', '가운데로', '보조간선', 25, 3, 560), v('v4', '공장길', '집산', 15, 2, 790),
        v('l1', '골목 1', '국지', 8, 1.5, 140), h('l2', '골목 2', '국지', 8, 1.2, 140, 0, 750), h('l3', '골목 3', '국지', 8, 2, 380, 0, 750), h('l4', '골목 4', '국지', 8, 2, 600, 0, 560), v('l5', '골목 5', '국지', 8, 2, 660, 0, 500)],
      parks: [{ id: 'p1', name: '새싹어린이공원', type: '어린이공원', ring: box(165, 175, 205, 210) }, { id: 'p2', name: '햇살어린이공원', type: '어린이공원', ring: box(585, 295, 630, 335) }, { id: 'p3', name: '언덕근린공원', type: '근린공원', ring: box(585, 530, 675, 660) }],
      facs: [{ id: 'f1', name: '학교', ring: box(225, 285, 285, 362) }, { id: 'f2', name: '문화재', ring: box(60, 545, 100, 580) }],
      buffers: [{ id: 'b1', name: '공장 옆 완충녹지', ring: box(743, 45, 749, 740) }]
    };
    // 가상 건물: 35m 간격으로 놓고 학교·문화재 자리는 비움. 계획 도로에 걸린 자리는 여섯에 하나만 남김
    plan.blds = []; let k = 7; const rnd = n => (k = k * 1103 % 65521) % n;
    for (let y = 392; y < 740; y += 18) { const ring = box(312, y, 326, y + 13); if (!plan.roads.some(r => lineHits(r.pts, r.w / 2, ring))) plan.blds.push({ ring, y: y % 4 ? 1978 : 2012 }); }   // 오래된 상가 줄
    for (let x = 48; x < 960; x += 35) for (let y = 48; y < 730; y += 32) { const f = x > 750, w = (f ? 22 : 12) + rnd(8), h = (f ? 18 : 10) + rnd(8), keep = rnd(6), y0 = 1965 + rnd(58), none = rnd(7), ring = box(x, y, x + w, y + h); if (rnd(9) === 0 || (x < 330 && x + w > 308 && y > 370) || plan.facs.some(o => polyHits(o.ring, ring))) continue; if (keep && (plan.roads.some(r => lineHits(r.pts, r.w / 2, ring)) || plan.parks.concat(plan.buffers).some(o => polyHits(o.ring, ring)))) continue; plan.blds.push({ ring, y: none ? y0 : 0 }); }
    return plan;
  }

  const api = { LAW, OURS, BASIS, basis, OK, BAD, ASK, LAYERS, area, center, bbox, inside, normal, thin, square, gaps, grid, ratios, check, hurdles, crossings, kind, conflicts, addPark, bestPark, typeParks, growPark, nearly, first, headline, review, setClass, setWalks, setHow, baseline, caveats, LINK, parkBlocks, moveRoad, fixGap, fixWalk, fixSize, fixBuffer, removePark, removeRoad, blank, snap, drawRoad, drawPark, WIDE, blocks, blockAt, paint, paintBox, USES, fixAll, roadHits, parkHits, strip, net, spans, parse, J, guessLayer, split, SKIP, fromGeo, toGeo, sample, clone, CAD_UNIT, dxfText, cadName, fromDxf, cadSize, joinLines, toDxf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
