// @vitest-environment happy-dom
// 「標音」的注音：預設關；打開後原文的每個漢字右邊出現直式注音；其他互動（難詞、寶珠、展開白話、朗讀、複製）照常。
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { loadBookFromDisk, loadZhuyinFromDisk, memoryStorage, brokenStorage } from './helpers/loadBook.js';
import { createApp } from '../js/app.js';
import { createStore } from '../js/state.js';
import { createDaily } from '../js/daily.js';
import { createSpeech } from '../js/speech.js';
import { createPrefs } from '../js/prefs.js';
import { chapterRaw, splitSentences } from '../js/book.js';
import { annotate, annotateForDisplay, isHan } from '../js/zhuyin.js';
import { rawWithTerms } from '../js/ui/gloss.js';
import { PREFS_KEY, SAVE_KEY } from '../js/config.js';

const book = loadBookFromDisk();
const zhuyin = loadZhuyinFromDisk();
const BOPOMOFO = /[ㄅ-ㄩ˙ˊˇˋ]/;
const textsOf = (ch) => ch.blocks.flatMap((b) => (b.type === 'list' ? b.items : [b]));

function fakeSpeech() {
  const spoken = [];
  class U { constructor(t) { this.text = t; } }
  const synth = { getVoices: () => [{ lang: 'zh-TW', name: 'v' }], speak: (u) => spoken.push(u), cancel() {} };
  return { speech: createSpeech({ synth, Utterance: U }), spoken };
}

let root; let store; let app; let prefsStorage;
function boot({ data = zhuyin, storage = memoryStorage(), speech = createSpeech({ synth: undefined, Utterance: undefined }), hash = '' } = {}) {
  app?.destroy();
  window.location.hash = hash;
  document.body.textContent = '';
  root = document.body.appendChild(document.createElement('div'));
  prefsStorage = storage;
  store = createStore(memoryStorage());
  app = createApp({
    root, book, store, speech, zhuyin: data,
    daily: createDaily(memoryStorage(), () => new Date(2026, 10, 18, 12)),
    prefs: createPrefs(storage), win: window,
  });
  app.render();
}
const $ = (sel) => root.querySelector(sel);
const $$ = (sel) => [...root.querySelectorAll(sel)];
const toggle = () => $('[data-action="marks-zhuyin"]');
const isOn = () => toggle().getAttribute('aria-pressed') === 'true';
const hanCount = (s) => [...s].filter(isHan).length;
// 把注音（<rt>）拿掉之後剩下的字
function baseText(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll('rt').forEach((rt) => rt.remove());
  return copy.textContent;
}
const shownReadings = (node) => [...node.querySelectorAll('ruby')].map((r) => [baseText(r), r.querySelector('rt').textContent]);

beforeEach(() => boot());
afterEach(() => { app.destroy(); app = null; vi.restoreAllMocks(); });

describe('注音開關', () => {
  it('每一章的「經文」標題列都有，和「朗讀」「白話」放在一起；預設是關的，畫面上沒有任何 ruby', () => {
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(toggle().closest('.sec-tools'), ch.id).toBeTruthy();
      expect(isOn(), ch.id).toBe(false);
      expect($$('ruby, rt'), ch.id).toHaveLength(0);
      expect($$('.sutra .raw').map((n) => n.textContent).join(''), ch.id).toBe(chapterRaw(ch));
    }
  });

  it('打開：十五章的每個漢字都有注音，和資料對得上；標點不加；拿掉注音，原文一字不差', () => {
    app.go('ch/1');
    toggle().click();
    expect(book.chapters).toHaveLength(15);
    let total = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const raws = textsOf(ch).map((t) => t.raw);
      const nodes = $$('.sutra .raw');
      expect(nodes, ch.id).toHaveLength(raws.length);
      nodes.forEach((node, i) => {
        const raw = raws[i];
        expect(baseText(node), raw).toBe(raw);
        const want = annotateForDisplay(raw, zhuyin);
        expect(shownReadings(node), raw).toEqual([...raw].map((c, k) => [c, want[k]]).filter(([c]) => isHan(c)));
      });
      total += $$('.sutra ruby').length;
    }
    expect(total).toBe(2366);
  });

  it('再按一次關掉：ruby 全部拿掉，原文恢復原狀（段落、寶珠清單、展開清單）', () => {
    for (const no of [1, 3, 13, 14]) {
      app.go(`ch/${no}`);
      const before = $('.sutra .raw').innerHTML;
      toggle().click();
      expect($$('ruby').length, `第 ${no} 章`).toBeGreaterThan(0);
      toggle().click();
      expect($$('ruby, rt'), `第 ${no} 章`).toHaveLength(0);
      expect($('.sutra .raw').innerHTML, `第 ${no} 章`).toBe(before);
    }
  });

  it('只有原文加注音：標題、導讀、白話、註解、校勘說明、情境題都不加', () => {
    app.go('ch/3');
    toggle().click();
    $$('.pearl').forEach((p) => p.click());
    $('.passage .term, .pearl-row .term').click();
    $('.scenario .option').click();
    expect($$('ruby').length).toBeGreaterThan(0);
    expect($$('ruby').every((r) => r.closest('.raw'))).toBe(true);
    for (const sel of ['.ch-head', '.lead', '.plain', '.gloss-note', '.scenario', '.takeaway', '.list-head', '.pager']) {
      expect($(sel), sel).toBeTruthy();
      expect($$(sel).some((n) => BOPOMOFO.test(n.textContent)), sel).toBe(false);
    }
  });

  it('不是章節的頁面沒有開關，也沒有注音', () => {
    app.go('ch/1');
    toggle().click();
    for (const route of ['', 'toc', 'match', 'land', 'daily', 'about']) {
      app.go(route);
      expect(toggle(), route).toBeNull();
      expect($$('ruby'), route).toHaveLength(0);
    }
  });
});

describe('「僅供參考」的說明', () => {
  const note = () => $('.sutra .marks-note');
  it('開著注音或拼音才出現，關掉就收起來；換章也一樣', () => {
    app.go('ch/1');
    expect(note().hidden).toBe(true);
    toggle().click();
    expect(note().hidden).toBe(false);
    expect(note().textContent).toBe('注音、拼音僅供參考。');
    $('[data-action="marks-pinyin"]').click();
    expect(note().hidden).toBe(false);
    app.go('ch/4');
    expect(note().hidden).toBe(false);
    $('[data-action="marks-off"]').click();
    expect(note().hidden).toBe(true);
  });
  it('「關於本書」有完整的說明', () => {
    app.go('about');
    expect(root.textContent).toContain('注音和拼音僅供參考');
    expect(root.textContent).toContain('請以他們的讀法為準');
  });
});

describe('注音開關的狀態會被記住', () => {
  it('換章、重新開啟都還是開著；關掉也記得', () => {
    app.go('ch/1');
    toggle().click();
    app.go('ch/7');
    expect(isOn()).toBe(true);
    const storage = prefsStorage;
    boot({ storage, hash: '#/ch/3' });
    expect(isOn()).toBe(true);
    toggle().click();
    boot({ storage, hash: '#/ch/3' });
    expect(isOn()).toBe(false);
    expect($$('ruby')).toHaveLength(0);
  });
  it('存在 localStorage 的 shishanPrefs.v1，和閱讀進度分開；沒動過就不寫', () => {
    expect(PREFS_KEY).toBe('shishanPrefs.v1');
    expect(PREFS_KEY).not.toBe(SAVE_KEY);
    app.go('ch/1');
    expect(prefsStorage.getItem(PREFS_KEY)).toBeNull();
    toggle().click();
    expect(JSON.parse(prefsStorage.getItem(PREFS_KEY))).toEqual({ v: 1, marks: 'zhuyin', scenario: false });
  });
  it('「清除閱讀進度」不會把注音關掉（那是顯示的偏好，不是進度）', () => {
    app.go('ch/1');
    toggle().click();
    app.go('about');
    $('[data-action="reset"]').click();
    $('[data-action="reset"]').click();
    app.go('ch/1');
    expect(isOn()).toBe(true);
  });
  it('儲存空間不能用：照樣能開關，換章也記得', () => {
    boot({ storage: brokenStorage() });
    app.go('ch/1');
    expect(() => toggle().click()).not.toThrow();
    app.go('ch/2');
    expect(isOn()).toBe(true);
  });
  it('沒有注音資料（zhuyin.json 讀不到）：沒有這組開關，書照常能讀，情境題的開關還在', () => {
    boot({ data: null, storage: memoryStorage({ [PREFS_KEY]: JSON.stringify({ v: 1, marks: 'zhuyin' }) }) });
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      expect(toggle(), ch.id).toBeNull();
      expect($$('ruby'), ch.id).toHaveLength(0);
      expect($$('.sutra .raw').map((n) => n.textContent).join(''), ch.id).toBe(chapterRaw(ch));
      expect(!!$('[data-action="scenario-on"]'), ch.id).toBe(!!ch.scenario);
    }
  });
});

describe('開著注音時，其他互動照常', () => {
  it('每一章的難詞都在，點得開、收得起來；不會順便點亮寶珠', () => {
    app.go('ch/1');
    toggle().click();
    let total = 0;
    for (const ch of book.chapters) {
      app.go(`ch/${ch.no}`);
      const want = textsOf(ch).flatMap((t) => (t.terms || []).map((key) => book.glossary[key].term));
      expect($$('.sutra .term').map(baseText).sort(), ch.id).toEqual([...want].sort());
      for (const term of $$('.sutra .term')) {
        (term.querySelector('rt') || term).click(); // 點在注音上也算
        expect(term.getAttribute('aria-expanded'), `${ch.id}｜${baseText(term)}`).toBe('true');
        term.click();
        expect(term.getAttribute('aria-expanded')).toBe('false');
      }
      total += want.length;
    }
    expect(total).toBeGreaterThan(50);
    expect(store.totalLit()).toBe(0);
  });
  it('註解開著的時候開關注音：註解不會被關掉，難詞還是同一個節點', () => {
    app.go('ch/1');
    const term = $('.passage .term');
    term.click();
    toggle().click();
    toggle().click();
    expect($('.passage .term')).toBe(term);
    expect(term.getAttribute('aria-expanded')).toBe('true');
    expect($('.passage .gloss-note').hidden).toBe(false);
  });
  it('寶珠：點珠子、點原文的字、點注音都會點亮並顯示白話；開關注音不影響已經點亮的', () => {
    app.go('ch/3');
    toggle().click();
    const plainRuby = (row) => row.querySelector('.phrase > ruby');
    const rows = $$('.pearl-row').filter(plainRuby);
    rows[0].querySelector('.pearl').click();
    plainRuby(rows[1]).click();
    plainRuby(rows[2]).querySelector('rt').click();
    expect(store.litCount('ch03')).toBe(3);
    toggle().click();
    for (const row of rows.slice(0, 3)) {
      expect(row.querySelector('.pearl').classList.contains('lit')).toBe(true);
      expect(row.querySelector('.plain').hidden).toBe(false);
    }
  });
  it('第 13、14 章：點原文的字，照樣展開白話', () => {
    for (const no of [13, 14]) {
      app.go(`ch/${no}`);
      if (!isOn()) toggle().click();
      const row = $('.fold-row');
      [...row.querySelectorAll('.raw ruby')].find((r) => !r.closest('.term')).click();
      expect(row.querySelector('.plain').hidden, `第 ${no} 章`).toBe(false);
    }
  });
  it('朗讀唸的是資料裡的原文，不會把注音也唸出來', () => {
    const { speech, spoken } = fakeSpeech();
    boot({ speech });
    app.go('ch/3');
    toggle().click();
    $('.btn-speak').click();
    expect(spoken.map((u) => u.text)).toEqual(splitSentences(chapterRaw(book.chapters[2])));
  });
  // 注音欄是絕對定位的區塊，瀏覽器把選取的字轉成文字時會在每個字後面多塞一個換行。
  it('複製原文：取文字的那一刻注音是藏著的，貼出去的是乾淨的原文；沒開注音就不插手', () => {
    app.go('ch/1');
    const seen = [];
    vi.spyOn(window, 'getSelection').mockImplementation(() => ({
      toString: () => { seen.push($('.sutra').classList.contains('zhuyin-copy')); return '如是我聞：'; },
    }));
    const fire = () => {
      const copied = {};
      const e = new window.Event('copy', { bubbles: true, cancelable: true });
      e.clipboardData = { setData: (type, text) => { copied[type] = text; } };
      $('.passage .raw').dispatchEvent(e);
      return [copied, e.defaultPrevented];
    };
    expect(fire()).toEqual([{}, false]);
    toggle().click();
    seen.length = 0;
    expect(fire()).toEqual([{ 'text/plain': '如是我聞：' }, true]);
    expect(seen).toEqual([true]);
    expect($('.sutra').classList.contains('zhuyin-copy')).toBe(false);
  });
});

describe('rawWithTerms 的注音', () => {
  // 直式注音：符號一個一格由上往下疊；二三四聲的調號另外一格，排在這一欄的右邊；輕聲的點在最上面
  it('注音排成直的，但 <rt> 的文字還是資料裡的寫法', () => {
    const { node, setReadings } = rawWithTerms('你好的啊', [], {});
    setReadings(['ㄋㄧˇ', 'ㄏㄠˇ', '˙ㄉㄜ', 'ㄚ']);
    const [ni, , de, a] = [...node.querySelectorAll('ruby')];
    const cells = (r) => [...r.querySelector('.zy-col').children].map((c) => c.textContent);
    expect(cells(ni)).toEqual(['ㄋ', 'ㄧ']);
    expect(ni.querySelector('.zy').lastElementChild.className).toBe('zy-tone');
    expect(ni.querySelector('.zy-tone').dataset.tone).toBe('3');
    expect(cells(de)).toEqual(['˙', 'ㄉ', 'ㄜ']);
    expect(de.querySelector('.zy-tone')).toBeNull();
    expect(cells(a)).toEqual(['ㄚ']);
    expect([...node.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['ㄋㄧˇ', 'ㄏㄠˇ', '˙ㄉㄜ', 'ㄚ']);
  });
  it('整本書：每個字的注音欄最多三格，調號最多一個', () => {
    let checked = 0;
    for (const t of book.chapters.flatMap(textsOf)) {
      const { node, setReadings } = rawWithTerms(t.raw, t.terms, book.glossary);
      setReadings(annotate(t.raw, zhuyin));
      for (const rt of node.querySelectorAll('rt')) {
        const n = rt.querySelector('.zy-col').children.length;
        expect(n >= 1 && n <= 3, `${t.raw}｜${rt.textContent}`).toBe(true);
        expect(rt.querySelectorAll('.zy-tone').length).toBeLessThanOrEqual(1);
        checked += 1;
      }
    }
    expect(checked).toBe(2366);
  });
  it('某個字沒有讀音（資料缺漏）：那個字照原樣顯示，不加空的 ruby', () => {
    const { node, setReadings } = rawWithTerms('佛說：', [], {});
    setReadings(['ㄈㄛˊ', null, null]);
    expect(node.querySelectorAll('ruby')).toHaveLength(1);
    expect(baseText(node)).toBe('佛說：');
  });
});
