// Drives the real page. Run: node tests/browser.js [features|problems|soak|mobile] [url]
const { chromium } = require('playwright'), path = require('path');
const E = require('../js/engine.js'), PROBLEMS = require('../js/data-problems.js'), { LESSONS } = require('../js/content-lessons.js'), OPENINGS = require('../js/content-openings.js'), GAMES = require('../js/data-games.js');
const mode = process.argv[2] || 'features', URL_ = process.argv[3] || 'file://' + path.join(__dirname, '../index.html');
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL', m); } };
(async () => {
  const br = await chromium.launch(), mobile = mode === 'mobile';
  const page = await br.newPage({ viewport: mobile ? { width: 375, height: 740 } : { width: 1280, height: 800 }, hasTouch: mobile });
  page.on('pageerror', e => ok(false, 'page error: ' + e.message + (e.stack || '').split('\n')[1]));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text())) ok(false, 'console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
  const open = async h => { await page.goto('about:blank'); await page.goto(URL_ + (h ? '#' + h : '')); await page.waitForFunction(() => window.dojo); };
  const T = s => page.locator(s).innerText(), click = s => page.locator(s).click(), wait = ms => page.waitForTimeout(ms);
  // click a board point by name through the real pointer path
  const tap = async name => { const q = await page.evaluate(nm => { const v = dojo.board, p = v.at(nm), s = document.querySelector('#board svg'), r = s.getBoundingClientRect(), vb = s.viewBox.baseVal, n = v.size, crop = vb.width < n + 1; const X = p % v.w, Y = Math.floor(p / v.w), y0 = crop ? n - 11 : 1; return [r.left + (X - 1 + 1.15) * r.width / vb.width, r.top + (Y - y0 + 1.15) * r.height / vb.height]; }, name); await page.mouse.click(q[0], q[1]); };
  const cell = nm => page.evaluate(x => dojo.board.cells[dojo.board.at(x)], nm);
  const chat = async q => { const c = await page.locator('#log .bot').count(); await page.fill('#q', q); await page.press('#q', 'Enter'); await page.waitForFunction(() => !document.querySelector('#send').disabled, null, { timeout: 15000 }); return page.locator('#log .bot').last().innerText(); };

  if (mode === 'features' || mobile) {
    await open(''); ok(await T('#auto') === 'Pause', 'starts by itself'); 
    ok((await T('#panel h2')) === 'Liberties and capture', 'first lesson');
    await click('#next'); ok(await T('#auto') === 'Autoplay', 'Next pauses autoplay'); ok(/to play/.test(await T('#act')), 'asks for a move');
    await tap('A1'); ok(/not the move/.test(await T('#act')), 'wrong answer noticed'); await tap('E4'); ok(/Correct/.test(await T('#act')) && await cell('E5') === 0, 'right answer captures');
    await click('#next'); await click('#next'); ok(await T('#next') === 'Next lesson', 'end of lesson'); ok(await page.locator('#key').isVisible(), 'key point shown'); await click('#next'); await wait(50); ok(/Connecting/.test(await T('#panel h2')), 'next lesson');
    await open('learn-eyespace'); ok(await cell('D2') === 1, 'lesson built from a problem'); await open('nonsense-xyz'); ok(await page.locator('#panel h2').count() === 1, 'bad link is harmless');
    // openings
    await open('open-star-pincer'); if (await T('#auto') === 'Pause') await click('#auto'); for (let i = 0; i < 11; i++) await click('#next'); ok(await cell('E3') === 1 && await cell('C2') === 2, 'joseki end position'); ok(await page.locator('#next').isDisabled(), 'next disabled at end');
    await click('#test'); await tap('K10'); ok(/not the book move/.test(await T('#say')), 'memory test: wrong'); for (const m of OPENINGS.find(o => o.id === 'star-pincer').moves.split(' ').filter((_, i) => i % 2)) await tap(m); ok(/Finished with 1 mistake\./.test(await T('#say')), 'memory test finished: ' + await T('#say'));
    await open('open-sanrensei'); await click('#test'); for (const m of ['Q16', 'D4', 'Q4', 'D16', 'Q10']) await tap(m); ok(/memorised/.test(await T('#say')), 'full-board memory test');
    // drills
    for (const k of ['ladder', 'race', 'value', 'count']) { await open('calc-' + k); ok(await T('#auto') === 'Show me how', k + ' waits for you'); for (let i = 0; i < 3; i++) { await page.locator('[data-ans]').first().click(); ok(await page.locator('.right').count() === 1, k + ' marks the answer'); ok(/Correct|Not this/.test(await T('#act')), k + ' feedback'); await click('#next'); } ok(/of 3/.test(await T('#tally')), k + ' tally'); }
    // professional games
    await open('games-' + GAMES[1].id); await click('#plus'); ok(/^10 \//.test(await T('#count')), '+10'); await click('#prev'); ok(/^9 \//.test(await T('#count')), 'back'); 
    await click('#guess'); const mv = GAMES[1].moves.split(' ').filter((_, i) => i % 2); await tap(mv[9]); ok(/what the professional played/.test(await T('#act')), 'guess right'); await tap('A19'); ok(/The professional/.test(await T('#act')), 'guess wrong'); ok(/3 of 6|of 6 points/.test(await T('#act')), 'guess score');
    if (GAMES[1].an) { await page.locator('#graph').click({ position: { x: 120, y: 50 } }); ok(+(await T('#count')).split(' ')[0] > 15, 'graph jumps'); }
    await page.locator('details:has(#sgf) summary').click(); await page.fill('#sgf', 'garbage'); await click('#load'); ok(/No SGF/.test(await T('#sgfmsg')), 'bad SGF message'); await page.fill('#sgf', '(;SZ[9]PB[<img src=x onerror=alert(1)>]PW[Me]RE[B+R];B[ee]C[hi];W[cc])'); await click('#load'); ok(/<img/.test(await T('#panel h2')), 'names are shown as text'); await click('#next'); ok(await cell('E5') === 1 && /hi/.test(await T('#say')), 'own game');
    // play
    await open('play'); await tap('E5'); ok(await cell('E5') === 1, 'my move'); await page.waitForFunction(() => /Your move/.test(document.querySelector('#say').textContent), null, { timeout: 9000 }); ok(await page.evaluate(() => dojo.section.g.length) === 2, 'computer answered');
    await tap('E5'); ok(await page.evaluate(() => dojo.section.g.length) === 2, 'occupied point ignored'); await click('#hintb'); await page.waitForFunction(() => /suggest/.test(document.querySelector('#act').textContent), null, { timeout: 9000 }); await click('#estb'); await page.waitForFunction(() => /looks|even/.test(document.querySelector('#act').textContent), null, { timeout: 9000 });
    await page.reload(); await page.waitForFunction(() => window.dojo); ok(await page.evaluate(() => dojo.section.g.length) === 2, 'game survives a reload'); await click('#undo'); ok(await page.evaluate(() => dojo.section.g.length) === 0, 'undo takes back both');
    await page.selectOption('#shan', '3'); await page.selectOption('#ssize', '19'); await page.selectOption('#slev', '0'); await click('#new'); ok(await cell('Q16') === 1 && await cell('Q4') === 1, 'handicap stones'); await page.waitForFunction(() => dojo.section.g.length === 1 && !dojo.section.busy, null, { timeout: 9000 }); ok(true, 'White opens in handicap');
    await page.selectOption('#shan', '0'); await page.selectOption('#ssize', '9'); await page.selectOption('#scol', '2'); await click('#new'); await page.waitForFunction(() => dojo.section.g.length === 1 && !dojo.section.busy, null, { timeout: 9000 }); ok(true, 'computer starts as Black'); await click('#resign'); ok(/resigned/.test(await T('#say')), 'resign');
    await page.evaluate(() => dojo.section.start({ size: 19, color: 2, level: 2, hand: 0 })); await page.waitForFunction(() => dojo.section.g.length === 1 && !dojo.section.busy, null, { timeout: 15000 }); ok(/^[CDQR](3|4|16|17)$/.test(await page.evaluate(() => dojo.section.g[0])), 'network opens in a corner on 19x19'); await tap('K10'); await page.waitForFunction(() => dojo.section.g.length === 3 && !dojo.section.busy, null, { timeout: 15000 }); ok(true, 'network answers on 19x19');
    // scoring a finished board
    await page.evaluate(() => dojo.section.start({ size: 9, color: 1, level: 0, hand: 0 }, 'E1 F1 E2 F2 E3 F3 E4 F4 E5 F5 E6 F6 E7 F7 E8 F8 E9 F9 pass pass'.split(' '))); await page.waitForFunction(() => /wins by/.test(document.querySelector('#say').textContent), null, { timeout: 12000 }).catch(() => ok(false, 'finish: ')); ok(/Black wins by 1\.5/.test(await T('#say')), 'final score: ' + await T('#say')); await tap('F5'); ok(/Black has 81/.test(await T('#say')), 'marking a dead group rescores: ' + await T('#say'));
    // chat
    await open('play'); await page.evaluate(() => dojo.section.start({ size: 9, color: 1, level: 0, hand: 0 }));
    ok(/ladder/i.test(await chat('How does a ladder work?')), 'chat: ladder'); ok(/suggest/.test(await chat('What should I play here?')), 'chat: hint'); ok(/ahead|even/.test(await chat('who is winning')), 'chat: score'); ok(/reliable answer/.test(await chat('How do I bake bread?')), 'chat: off-topic'); ok(/empty/.test(await chat('liberties of D4')), 'chat: liberties'); ok(!/<b>/.test(await page.locator('#log').innerHTML()) && /&lt;b&gt;/.test((await chat('<b>x</b>'), await page.locator('#log').innerHTML())), 'chat escapes');
    await open('calc-life'); ok(/E1/.test(await chat('best move')), 'chat: problem hint'); await open('learn-net'); await click('#next'); ok(/E5/.test(await chat('what should i play')), 'chat: lesson hint'); await chat('What is sente?'); await page.locator('#log .links button').last().click(); await wait(100); ok(/^#learn|^#open/.test(await page.evaluate(() => location.hash)), 'chat link opens lesson');
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
    // keyboard
    await open('learn-liberties'); await click('#next'); await page.focus('#board'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); ok(/Correct/.test(await T('#act')), 'keyboard play');
  }
  if (mode === 'problems') { // solve every problem through the page, then get every one wrong
    await open('calc-life');
    for (let i = 0; i < PROBLEMS.length; i++) {
      const p = PROBLEMS[i]; await page.evaluate(i => dojo.section.load(PROBLEMS[i]), i);
      for (let k = 0; k < 12; k++) { const m = await page.evaluate(() => dojo.section.over ? null : dojo.section.cur()[0]); if (!m) break; await tap(m); await page.waitForFunction(() => !dojo.section.over || /Solved|does not/.test(document.querySelector('#say').textContent)); if (/Solved|does not/.test(await T('#say'))) break; }
      ok(/Solved/.test(await T('#say')), p.id + ' solve: ' + await T('#say'));
      await page.evaluate(i => dojo.section.load(PROBLEMS[i]), i); const w = p.region.split(' ').find(r => r !== p.ans[0] && E.setup(p).legal(E.parse(r, 9), p.goal === 'kill' ? 2 : 1)); await tap(w); ok(/does not work/.test(await T('#say')), p.id + ' wrong move: ' + await T('#say'));
    }
    ok(/80 solved/.test((await page.evaluate(() => dojo.section.load(PROBLEMS[0])), await T('#panel .sub'))), 'all recorded');
  }
  if (mode === 'soak') { // autopilot through the entire course with a fast clock, then random clicking
    await page.clock.install(); await open(''); const seen = new Set(); let loops = 0;
    for (let i = 0; i < 900 && loops < 1; i++) { await page.clock.runFor(20000); const h = await page.evaluate(() => location.hash); if (seen.size > 40 && (h === '#learn-' + LESSONS[0].id)) loops++; seen.add(h); }
    ok(loops === 1, 'autopilot completes the course and starts again'); for (const l of LESSONS.slice(1)) ok(seen.has('#learn-' + l.id), 'autopilot visits ' + l.id); for (const o of OPENINGS) ok(seen.has('#open-' + o.id), 'autopilot visits ' + o.id); for (const g of GAMES) ok(seen.has('#games-' + g.id), 'autopilot visits ' + g.id);
    for (const k of ['life', 'ladder', 'race', 'value', 'count']) { await open('calc-' + k); await click('#auto'); for (let i = 0; i < 30; i++) await page.clock.runFor(3000); ok(await T('#auto') === 'Pause', k + ' demonstration keeps running'); }
    let s = 99; const R = k => (s = (s * 16807) % 2147483647) % k;
    for (let i = 0; i < 700; i++) { const all = await page.locator('button:visible:not(:disabled)').count(); if (R(3)) { const b = await page.locator('#board').boundingBox(); await page.mouse.click(b.x + R(Math.floor(b.width)), b.y + R(Math.floor(b.height))); } else await page.locator('button:visible:not(:disabled)').nth(R(all)).click({ timeout: 1500 }).catch(() => { }); if (i % 10 === 0) await page.clock.runFor(1500); }
    ok(await page.locator('#board svg').count() === 1 && !/undefined|NaN/.test(await page.locator('body').innerText()), 'still healthy after 700 random actions');
  }
  if (mode.startsWith('games')) { // computer against computer to the end: games9, games13, games19 (19x19 starts from move 230 of a professional game)
    const size = +mode.slice(5) || 9, seed = size === 19 ? GAMES[2].moves.split(' ').filter((_, i) => i % 2).slice(0, 230) : [];
    await open('play'); await page.evaluate(([s, m]) => dojo.section.start({ size: s, color: 1, level: 0, hand: 0 }, m), [size, seed]); await click('#auto'); await page.waitForFunction(() => /wins by/.test(document.querySelector('#say').textContent), null, { timeout: 160000 });
    const r = await page.evaluate(() => [dojo.section.g.length, document.querySelector('#say').textContent.slice(0, 90)]); console.log(size, r.join(' moves. ')); ok(r[0] > size * 3, 'full game ' + size);
  }
  if (mode === 'claude') { // the hosted version, with a stand-in for the Claude capability
    await page.addInitScript(() => { window.sent = []; window.claude = { use: async k => k === 'sample' ? async (m, o) => { window.sent.push(m); if (window.fail) throw { code: window.fail, message: 'x' }; o.onText({ text: 'Part', delta: 'Part' }); return { text: 'Reply <i>' + window.sent.length + '</i>' }; } : null }; });
    await open('learn-ladder'); await wait(100); ok(/Claude/.test(await T('#mode')), 'mode label'); ok(/Reply <i>1<\/i>/.test(await page.evaluate(async () => { await dojo.ask('hi there'); return [...document.querySelectorAll('.bot')].map(x => x.textContent).join('|'); })), 'Claude reply, as text');
    await chat('and a second question about ladders'); const m = await page.evaluate(() => sent[1]); ok(m.length === 3 && m[0].role === 'user' && m[2].role === 'user' && /Board \(X/.test(m[0].content) && /Lesson "The ladder"/.test(m[0].content), 'context and history are sent');
    await page.evaluate(() => { window.fail = 'rate_limited'; }); ok(/sente/i.test(await page.evaluate(async () => { await dojo.ask('what is sente'); return document.querySelector('#log').textContent; })), 'falls back when Claude is busy'); await page.evaluate(() => { window.fail = 'not_granted'; }); await chat('what is gote'); ok(/Built-in/.test(await T('#mode')), 'falls back when declined');
  }
  console.log(`${mode}: ${n - bad} of ${n} checks passed`); await br.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log(mode, 'CRASH', e.message.slice(0, 600)); process.exit(1); });
