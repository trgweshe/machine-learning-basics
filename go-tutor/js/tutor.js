/* Built-in tutor: a searchable knowledge base that answers without any network connection. */
// [term, aliases, answer, link]
const GLOSSARY = [
['Aji', 'latent potential, leftover', 'Aji is the potential left in a position: moves that do not work yet but may later. Keep it. A forcing move that gains nothing now usually destroys aji of your own.', 'learn-aji'],
['Atari', 'one liberty, check', 'A stone or group is in atari when it has one liberty left and can be captured on the next move.', 'learn-liberties'],
['Approach', 'kakari, approach move', 'An approach is a move against a lone corner stone, before the opponent makes an enclosure. Approaching a 3-4 stone is big, while approaching a 4-4 stone is less urgent.', 'learn-enclosures'],
['Attachment', 'tsuke, contact move', 'A move in direct contact with an enemy stone with no support of your own beside it. Contact strengthens both sides, so attach to settle your own stones, not the ones you want to attack.', 'learn-light'],
['Avalanche joseki', 'nadare', 'A large joseki family from the 3-4 point with a one-point high approach, where White presses over Black’s attached stone. It splits into the small and the large avalanche and involves long reading. Learn attach and draw back first.', 'open-komoku-attach'],
['Bamboo joint', 'takefu', 'Two pairs of stones facing each other with one line between them. It cannot be cut directly: if the opponent plays on one side, you connect on the other. It can suffer from shortage of liberties.', 'learn-shape'],
['Base', 'eye space on the side, root', 'Enough room for a group to make two eyes, usually on the side. A two-space extension from one stone gives a minimal base.', 'learn-extensions'],
['Bent four in the corner', 'bent four', 'A corner shape the attacker can turn into a ko at a moment of their choosing, after removing all ko threats. Japanese rules count it as dead outright.', 'learn-corner'],
['Byo-yomi', 'overtime, time control', 'Overtime. In the Japanese system you have a number of periods, such as five times 30 seconds. If you move inside the period you keep it.', 'learn-mind'],
['Chinese opening', 'chinese fuseki, low chinese, high chinese, chinese', 'A 4-4 stone, a 3-4 stone and a side stone between them, on the third line (low) or fourth (high). It develops fast and makes the lower corner hard to approach.', 'open-low-chinese'],
['Cosmic style', 'takemiya, takemiya masaki, uchuryu', 'Takemiya Masaki’s centre-oriented style, usually built on the three-star opening. You can watch two of his games in the Pro games section.', 'open-sanrensei'],
['Counting', 'count territory, positional judgement, judgement, how to count, estimate score, who is ahead', 'Count safe territory only, in the same order each time, in pairs. Add prisoners and komi. For open boundaries imagine each side playing first and take the average. Do it after the opening, before each big fight and at the start of the endgame.', 'learn-judge'],
['Crosscut', 'cross-cut, crosscut then extend', 'Two stones of each colour in an X. The proverb says to extend. More exactly: extend from the stone you care most about, on the side where it helps most.', 'learn-hane'],
['Dan and kyu', 'rank, ranking, ranks, kyu, dan, grade, levels', 'Amateurs start near 30 kyu, count down to 1 kyu, then up from 1 dan to 7 dan. One grade is about one handicap stone. Professional dan is a separate and much stronger scale.', 'learn-path'],
['Direction of play', 'direction', 'The side a move develops towards. Play away from strong stones of either colour, and block invasions so that your wall faces the bigger open area.', 'learn-direction'],
['Double atari', 'ryo-atari', 'One move that puts two groups in atari. The opponent can save only one. Look for it wherever you see two cutting points.', 'learn-hane'],
['Empty triangle', 'bad shape', 'Three stones around an empty corner of a square. It has few liberties for its size and makes no eye. Sometimes it is the only move, but reading must prove it.', 'learn-shape'],
['Enclosure', 'shimari, corner enclosure', 'Two stones of one colour securing a corner. The small knight’s enclosure is solid, the one-point high enclosure looks to the centre and the two-space high one is popular in modern play.', 'learn-enclosures'],
['Endgame', 'yose, late game', 'The last phase, when borders are finished. Order: your sente moves, reverse sente, then gote moves by size. Value a gote move as the difference between the two outcomes divided by two.', 'learn-sente'],
['Extension', 'hiraki, two space extension', 'A move along the side from your own stone. From one stone extend two, from a wall of two extend three, from a wall of three extend four.', 'learn-extensions'],
['Eye', 'eyes, two eyes, alive, how do groups live', 'An eye is an empty point surrounded by one group. With two separate eyes a group can never be captured, because the opponent cannot fill both at once.', 'learn-eyes'],
['Eye shapes', 'vital point, nakade, bulky five, rabbity six, pyramid four, straight three, dead shapes', 'Straight three, bent three, pyramid four, bulky five, crossed five and rabbity six are unsettled: whoever takes the vital point first decides. Four in a row and most six-point shapes live. Four in a square is dead.', 'learn-eyespace'],
['False eye', 'kakeme, fake eye', 'A point that looks like an eye but must be filled because the stones around it can be captured separately. In the middle of the board an eye is false if the opponent holds two of its four diagonal points; on the edge or in the corner one is enough.', 'learn-eyes'],
['Framework', 'moyo, large framework, reduce moyo, invade moyo', 'A moyo is a large area with potential but not yet territory. Build it by attacking, not by surrounding. Against one: count first, then invade if you must and reduce if you can afford to.', 'learn-invade'],
['Fuseki', 'opening, whole board opening, openings, best opening, how to start, first move', 'The whole-board opening. Take empty corners, then enclose or approach, then extend along the sides. The Openings section has seven whole-board openings to play through. For a first repertoire, start with two 4-4 stones.', 'open-nirensei'],
['Golden rules', 'ten golden rules, proverbs, proverb', 'The ten golden rules are traditional advice from China. Among them: do not be greedy; when attacking, look after yourself; give up stones to gain the initiative; sacrifice small and take big; and avoid the opponent’s strong positions.', 'learn-light'],
['Gote', 'lose initiative', 'A gote move is one the opponent does not need to answer, so you give up the turn. A gote move’s value per play is half the difference it makes.', 'learn-sente'],
['Handicap', 'handicap stones, handicap go', 'Black starts with two to nine stones on star points, and White gets half a point of komi. As Black, use your stones to attack and do not just surround territory. In the Play section you can take a handicap.', 'play'],
['Hane', 'bend around', 'A move that bends around an opponent’s stone, diagonal to your own. Hane at the head of two stones is nearly always good.', 'learn-hane'],
['Influence', 'outside influence, outward', 'Strength facing open space. It becomes profit by attacking or by supporting an invasion, not by surrounding small areas.', 'learn-thickness'],
['Insei', 'professional apprentice, trainee', 'A trainee in a professional organisation’s league. Most Japanese professionals were insei first.', 'learn-path'],
['Invasion', 'invade, how to invade', 'Entering an area to live or escape. Before invading, find two different follow-ups. If one is stopped, you need the other.', 'learn-invade'],
['Joseki', 'corner sequence, corner opening, josekis', 'A corner sequence regarded as fair to both sides. Learn the purpose of each move, because a joseki in the wrong direction is a mistake. The Openings section has nine to play through and test yourself on.', 'open-star-slide'],
['KataGo', 'ai, computer, alphago, engine, strongest program', 'KataGo is a free program much stronger than any human. Use it to review after you have reviewed by yourself. The pro games here were annotated with it, but the opponent in the Play section is a smaller engine written for this app.', 'learn-review'],
['Ko', 'ko fight, ko rule, ko threat, how does ko work', 'A shape in which both sides could capture one stone back and forth for ever. The rule forbids retaking at once, so you first play a threat elsewhere. A ko is worth the difference between the outcomes divided by three.', 'learn-ko'],
['Kobayashi opening', 'kobayashi fuseki', 'A right-side formation made popular by Kobayashi Koichi: a 3-4 stone, an approach on the opponent’s corner and a point on the lower side. Its close relative, the mini-Chinese, is in the library with moves from one of his own games.', 'open-mini-chinese'],
['Komi', 'compensation, why does white get points', 'Points White receives for moving second: 6.5 under Japanese rules, 7.5 under Chinese rules.', 'learn-score'],
['Ladder', 'shicho', 'Capturing by repeated atari in a staircase. It works unless a defending stone, a ladder breaker, lies on the path. Read it to the end first.', 'learn-ladder'],
['Liberties', 'liberty, dame, breathing', 'The empty points directly next to a group along the lines. No liberties means capture. You can ask me “liberties of D4” about the board on screen.', 'learn-liberties'],
['Life and death', 'tsumego, life-and-death, problems, puzzle, kill group, how to live, killing', 'To kill: reduce the eye space from outside, then take the vital point. If that fails, reverse the order. To live: widen first, then take the vital point yourself. The Calculate section has 80 graded problems.', 'calc-life'],
['Light and heavy', 'light, heavy, karui, omoi', 'Light stones can be given up without damage. Heavy stones are too big or important to lose but have no eyes. Make the opponent heavy and keep yourself light.', 'learn-light'],
['Miai', 'equal options', 'Two points of equal value: if one is taken you take the other. Do not spend a move where you have miai.', 'learn-connect'],
['Mini-Chinese', 'mini chinese opening, micro chinese', 'The Chinese formation on the lower side, using White’s corner as its far end. Popular since the 1990s.', 'open-mini-chinese'],
['Monkey jump', 'saru-suberi, monkey slide', 'A slide from the second line to the first with a large knight’s move under the opponent’s territory. Usually worth about eight points and often sente.', 'learn-yose'],
['Net', 'geta', 'Capturing with a loose move that covers all exits without giving atari. It does not depend on distant stones, so prefer it to a ladder when both work.', 'learn-net'],
['Overconcentration', 'korigatachi, inefficient', 'Too many stones doing too little. If you can make your opponent overconcentrated in sente, do it.', 'learn-shape'],
['Peep', 'nozoki', 'A move that threatens to cut. Do not peep where you would rather cut later, and do not peep at a bamboo joint without a reason.', 'learn-aji'],
['Pincer', 'hasami, pincers', 'A move that attacks an approach stone from the other side and denies its base. The names give distance and height: one-, two- or three-space, low or high.', 'learn-pincers'],
['Ponnuki', 'pon-nuki', 'The diamond of four stones left after capturing one. In the centre it has great influence. The proverb values it at thirty points.', 'learn-shape'],
['Probe', 'yosu-miru, probing move', 'A move that asks the opponent to choose, so that you can choose the better follow-up. It works best before the surrounding area is settled.', 'learn-invade'],
['Professional', 'become professional, become a pro, how to become pro, turn pro, pro level, professional level', 'Professional status comes from a national association’s qualification, usually after years of full-time study. What you can copy is the training: daily problems, slow games against stronger players, honest review and professional games.', 'learn-path'],
['Reading', 'calculate, calculation, visualise, visualize, read ahead, think ahead, how to read, read better, better at reading', 'Seeing sequences in your head. List candidates first, then find the opponent’s strongest answer to each, and judge the end position. Daily problems train it.', 'learn-reading'],
['Reduction', 'keshi, reduce', 'A light move that makes a framework smaller without entering it. Draw a line between its outer stones and play on or just outside it.', 'learn-invade'],
['Review', 'analyse, analyze, review my game, study game', 'Review alone first and note where you were unsure. Then compare with a stronger player or an engine and study only your three largest losses.', 'learn-review'],
['Sabaki', 'handle lightly, settle', 'Settling weak stones in the opponent’s area with contact moves, sacrifices and flexible shape.', 'learn-light'],
['Sanrensei', 'three star opening, three stars', 'Three star points along one side. It aims at the centre and at attacking invaders. Takemiya Masaki’s trademark.', 'open-sanrensei'],
['Seki', 'mutual life, mutual living', 'Two groups that live together because neither can attack first without losing. No territory is counted inside under Japanese rules.', 'learn-seki'],
['Semeai', 'capturing race, liberty race, race', 'A race between two cut-off groups. With no eyes and no shared liberties the group with more wins, and if they are equal, the side to move. Fill outside liberties first and shared ones last.', 'learn-race'],
['Sente', 'initiative, forcing move, kikashi', 'A sente move must be answered, so you keep the turn. Always ask whether your opponent’s move is really sente before answering.', 'learn-sente'],
['Shape', 'good shape, katachi, efficient shape', 'How well stones work together. Good: tiger’s mouth, bamboo joint, one-point jump, table shape. Bad: empty triangle, dumpling. Shape suggests moves and reading confirms them.', 'learn-shape'],
['Shortage of liberties', 'damezumari', 'A group with so few liberties that it cannot make a connection or capture it needs. Most surprising tactics, snapbacks and throw-ins included, depend on it.', 'learn-snapback'],
['Shoulder hit', 'katatsuki, shoulder', 'A move diagonally above a stone, towards the centre, to press it down. Useful for reducing.', 'open-sansan-shoulder'],
['Shusaku', 'honinbo shusaku, ear reddening, shusaku opening', 'Honinbo Shusaku (1829–1862), one of the greatest players in history, known for winning nineteen castle games in a row. His opening with three 3-4 stones and a diagonal move bears his name.', 'open-shusaku'],
['Snapback', 'uttegaeshi', 'You sacrifice a stone so that the opponent’s capture leaves a whole group in atari, then take it by playing back on the same point.', 'learn-snapback'],
['Star point', 'hoshi, 4-4, 4-4 point, star', 'The 4-4 point. One move settles the corner loosely and faces the centre. It is open to a 3-3 invasion.', 'open-star-slide'],
['Komoku', '3-4, 3-4 point, three four point', 'The 3-4 point. It leans towards territory and wants a second move, an enclosure.', 'open-komoku-attach'],
['Taisha', 'taisha joseki, thousand variations', 'A joseki that starts from a 3-4 or 5-3 stone with a diagonal cap and branches into very complicated fighting, nicknamed “the thousand variations”. Avoid it until your reading is reliable. This library does not cover it.', 'open-komoku-attach'],
['Tedomari', 'last big move, last move', 'The last valuable move of a stage of the game. Getting it is worth about half that move’s value.', 'learn-yose'],
['Tenuki', 'play elsewhere, ignore move', 'Playing elsewhere instead of answering. Compare the size of the threat with the biggest open point.', 'learn-urgent'],
['Territory', 'points, secure territory', 'Empty points that your opponent cannot live inside. Beginners try to make it directly, while strong players receive it from attacking.', 'learn-score'],
['Tesuji', 'brilliant move, tactical move', 'The best tactical move in a local position. Common ones: net, snapback, throw-in, placement, clamp, belly attachment, and connecting underneath.', 'learn-net'],
['Thickness', 'atsumi, thick', 'A strong outside position without cutting points. Attack towards it, and never make territory right next to it.', 'learn-thickness'],
['Three-three invasion', '3-3, san-san, sansan, 3-3 invasion, 33 invasion', 'Entering under a 4-4 stone at the 3-3 point. It takes the corner in exchange for outside strength. Block on the side where your wall is worth more.', 'open-star-33'],
['Throw-in', 'horikomi, sacrifice inside', 'Playing a stone into the opponent’s mouth to cost them a liberty or an eye.', 'learn-snapback'],
['Tiger’s mouth', 'hanging connection, kaketsugi, tigers mouth', 'Three stones around an empty point, so that an enemy stone played inside is captured at once. Connects and helps make an eye.', 'learn-shape'],
['Urgent and big points', 'urgent, big point, oba, kyuba, priority, where to play', 'Weak groups first, then big open areas, then endgame. If the opponent playing there would leave your group in trouble, it is urgent.', 'learn-urgent'],
['Attack', 'attacking, how to attack, chase, weak group', 'Attack to gain, not to kill. Take the base, leave one exit, drive the group towards your strength and take profit on the way. Use knight’s moves, not contact.', 'learn-attack'],
['Study plan', 'improve, get better, get stronger, training, practice, practise, how long, how to improve, where do i start, beginner, stuck', 'Every day: 30–60 minutes of problems. Several times a week: one slow game with a review. Weekly: two professional games with the next move covered. If you are starting out, follow the lessons in order and play 9×9.', 'learn-plan'],
['Scoring rules', 'japanese rules, chinese rules, area scoring, territory scoring, scoring, win game, rules, how to play, basics', 'Players take turns placing stones on intersections, Black first. Groups without liberties are captured. Two passes end the game. Japanese rules count territory and prisoners, and Chinese rules count territory and living stones. This app’s Play section uses Chinese rules with 7.5 komi.', 'learn-score'],
];
const STOP = new Set('a an the is are was be to of in on for and or i you me my it do does did how what why when where which who should can could would tell explain about with this that at from as if there their they mean means please show give some go game play move moves player players one will have has get we us'.split(' '));
const stem = w => w.length > 4 ? w.replace(/(ings?|ed|es|s)$/, '') : w.replace(/s$/, w.length > 3 ? '' : 's');
const words = s => s.toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9-]+/).filter(w => w && !STOP.has(w)).map(stem);
const norm = s => ' ' + s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9-]+/g, ' ').trim() + ' ';

function createTutor({ lessons, openings }) {
  const docs = [];
  for (const [term, alias, text, link] of GLOSSARY) docs.push({ title: term, names: [term, ...alias.split(',').map(s => s.trim()).filter(Boolean)].map(norm), text, link, boost: 1.4 });
  for (const l of lessons) docs.push({ title: l.title, names: [norm(l.title)], text: l.key, body: l.steps.map(s => s.t).join(' '), link: 'learn-' + l.id, boost: 1, lesson: l });
  for (const o of openings) docs.push({ title: o.name, names: [o.name, ...(o.aka || '').split(',')].map(s => norm(s)).filter(s => s.trim()), text: (o.c[0] || '') + ' ' + o.next, body: Object.values(o.c).join(' '), link: 'open-' + o.id, boost: 1, opening: o });
  const df = new Map();
  for (const d of docs) {
    d.tf = new Map(); const add = (s, w) => words(s).forEach(t => d.tf.set(t, (d.tf.get(t) || 0) + w));
    d.names.forEach(n => add(n, 4)); add(d.text, 1); add(d.body || '', 0.4);
    d.len = [...d.tf.values()].reduce((a, b) => a + b, 0);
    for (const t of d.tf.keys()) df.set(t, (df.get(t) || 0) + 1);
  }
  let last = null;
  function search(q) {
    const nq = norm(q), qs = words(q);
    return docs.map(d => {
      let s = 0;
      for (const t of qs) { const f = d.tf.get(t); if (f) s += Math.log(1 + docs.length / df.get(t)) * f * 2.2 / (f + 1.2 * (0.4 + 0.6 * d.len / 60)); }
      let hit = 0; for (const n of d.names) if (n.trim().length > 1 && nq.includes(n)) hit = Math.max(hit, 5 + n.trim().length * 0.6);
      return { d, s: s * d.boost + hit };
    }).filter(r => r.s > 2.6).sort((a, b) => b.s - a.s);
  }
  // Returns { text, links:[{label, to}], action }
  function answer(q) {
    const s = q.trim(), l = s.toLowerCase();
    if (/^(hi|hello|hey|good (morning|evening|afternoon))\b[!. ]*$/.test(l)) return { text: 'Hello. Ask me about any Go term, opening or strategy, or about the board on screen: “what should I play?”, “who is ahead?”, “liberties of D4”.' };
    if (/^(thanks|thank you|thx|cheers)/.test(l)) return { text: 'You’re welcome.' };
    let m = /\b(?:libert\w*|breath\w*)\b.*?\b([a-hj-t])\s?(1?\d)\b/i.exec(s);
    if (m) return { action: 'liberties', point: (m[1] + m[2]).toUpperCase() };
    if (/(what|where|which|best|suggest|recommend|next).*(should i|do i|to play|best move|next move|good move|move (now|here)|play (now|here|next))|^hint|give me a (hint|move)|\bbest move\b/.test(l) && !/first move|opening/.test(l)) return { action: 'hint' };
    if (/(who|whos|who's|am i).*(winning|ahead|leading|losing|behind)|what.?s the score|^score\??$|estimate (the )?(score|position)|evaluate|how am i doing/.test(l)) return { action: 'score' };
    if (last && /^(more|tell me more|go on|continue|example|show me|show me an example|why|explain more|details?)[?.! ]*$/.test(l)) {
      const d = last.d, src = d.lesson || (d.link.startsWith('learn-') && lessons.find(x => 'learn-' + x.id === d.link));
      const op = d.opening || openings.find(o => 'open-' + o.id === d.link);
      if (src) return { text: src.steps.map(x => x.t).slice(0, 3).join('\n\n') + '\n\n' + src.key, links: [{ label: 'Open lesson: ' + src.title, to: 'learn-' + src.id }] };
      if (op) return { text: Object.values(op.c).join(' ') + ' ' + op.next, links: [{ label: 'Play through: ' + op.name, to: 'open-' + op.id }] };
    }
    const cmp = /difference between (.+?) and (.+?)[?.]*$|^(.+?) (?:vs\.?|versus) (.+?)[?.]*$/.exec(l);
    if (cmp) {
      const a = search(cmp[1] || cmp[3])[0], b = search(cmp[2] || cmp[4])[0];
      if (a && b && a.d !== b.d) { last = a; return { text: `${a.d.title}: ${a.d.text}\n\n${b.d.title}: ${b.d.text}`, links: links([a, b]) }; }
    }
    const r = search(s);
    if (!r.length) return { miss: true, text: 'I don’t have a reliable answer to that in the built-in notes. Try a Go term such as “ladder”, “sente” or “Chinese opening”, or ask about the board: “what should I play?”', links: [{ label: 'Browse lessons', to: 'learn-liberties' }] };
    last = r[0];
    const extra = r.slice(1, 3).filter(x => x.s > r[0].s * 0.45);
    return { text: `${r[0].d.title}: ${r[0].d.text}`, links: links([r[0], ...extra]), title: r[0].d.title };
  }
  function label(to) {
    const [k, ...rest] = to.split('-'), id = rest.join('-');
    if (k === 'learn') return 'Lesson: ' + lessons.find(x => x.id === id).title;
    if (k === 'open') return 'Opening: ' + openings.find(x => x.id === id).name;
    if (k === 'calc') return 'Practise: life and death';
    return 'Go to Play';
  }
  const links = rs => { const seen = new Set(); return rs.map(r => r.d.link).filter(t => !seen.has(t) && seen.add(t)).map(to => ({ label: label(to), to })); };
  return { answer, search, docs, notes: q => search(q).slice(0, 3).map(r => r.d.title + ': ' + r.d.text).join('\n') };
}
if (typeof module !== 'undefined') module.exports = { createTutor, GLOSSARY };
