// 「一」「不」的變調，以及這本書人工判斷的讀音（2026-12-26 起稿；書的主人還沒有逐條看過，
// 看過之後若有改動，這裡的期望值要跟著改，並在 README「注音」一節記下是誰、什麼時候定的）
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { annotate, applySandhi, annotateForDisplay } from '../js/zhuyin.js';

const zhuyin = JSON.parse(readFileSync(new URL('../js/data/zhuyin.json', import.meta.url), 'utf8'));
const chapters = JSON.parse(readFileSync(new URL('../js/data/chapters.json', import.meta.url), 'utf8'));
const allRaw = chapters.flatMap((c) => c.blocks.flatMap((b) => (b.type === 'list' ? b.items.map((i) => i.raw) : [b.raw])));

// 找出全書裡含有這幾個字的那一段，回傳這幾個字顯示時的讀音
function shown(phrase) {
  const raw = allRaw.find((r) => r.includes(phrase));
  expect(raw, `原文裡找不到「${phrase}」`).toBeTruthy();
  const at = [...raw].join('').indexOf(phrase);
  const offset = [...raw.slice(0, at)].length;
  return annotateForDisplay(raw, zhuyin).slice(offset, offset + [...phrase].length).join(' ');
}

describe('applySandhi：只改「一」「不」，照課本的標法', () => {
  it('「不」在四聲前面讀二聲，其他時候不變', () => {
    expect(applySandhi('不當', ['ㄅㄨˋ', 'ㄉㄤˋ'])).toEqual(['ㄅㄨˊ', 'ㄉㄤˋ']);
    expect(applySandhi('不欺', ['ㄅㄨˋ', 'ㄑㄧ'])).toEqual(['ㄅㄨˋ', 'ㄑㄧ']);
    expect(applySandhi('不仁', ['ㄅㄨˋ', 'ㄖㄣˊ'])).toEqual(['ㄅㄨˋ', 'ㄖㄣˊ']);
    expect(applySandhi('不履', ['ㄅㄨˋ', 'ㄌㄩˇ'])).toEqual(['ㄅㄨˋ', 'ㄌㄩˇ']);
  });

  it('「一」在四聲前面讀二聲，在一二三聲前面讀四聲', () => {
    expect(applySandhi('一日', ['ㄧ', 'ㄖˋ'])).toEqual(['ㄧˊ', 'ㄖˋ']);
    expect(applySandhi('一千', ['ㄧ', 'ㄑㄧㄢ'])).toEqual(['ㄧˋ', 'ㄑㄧㄢ']);
    expect(applySandhi('一年', ['ㄧ', 'ㄋㄧㄢˊ'])).toEqual(['ㄧˋ', 'ㄋㄧㄢˊ']);
    expect(applySandhi('一起', ['ㄧ', 'ㄑㄧˇ'])).toEqual(['ㄧˋ', 'ㄑㄧˇ']);
    expect(applySandhi('一百', ['ㄧ', 'ㄅㄞˇ'])).toEqual(['ㄧˋ', 'ㄅㄞˇ']);
  });

  it('「一十」的「一」是數字裡十位上的一，讀本調（和「一百」「一千」不同）', () => {
    expect(applySandhi('一十七世', ['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ'])).toEqual(['ㄧ', 'ㄕˊ', 'ㄑㄧ', 'ㄕˋ']);
    expect(applySandhi('一十', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧ', 'ㄕˊ']);
    // 例外只認「十」這個字，不是認二聲：別的二聲字前面照樣變調
    expect(applySandhi('一時', ['ㄧ', 'ㄕˊ'])).toEqual(['ㄧˋ', 'ㄕˊ']);
  });

  it('「一者」是第一項，序數讀本調', () => {
    expect(applySandhi('一者', ['ㄧ', 'ㄓㄜˇ'])).toEqual(['ㄧ', 'ㄓㄜˇ']);
  });

  it('後面不是字（標點、句尾）就讀本調；不會動到別的字，也不會改到傳進來的陣列', () => {
    expect(applySandhi('不，當', ['ㄅㄨˋ', null, 'ㄉㄤˋ'])).toEqual(['ㄅㄨˋ', null, 'ㄉㄤˋ']);
    expect(applySandhi('一', ['ㄧ'])).toEqual(['ㄧ']);
    expect(applySandhi('第一', ['ㄉㄧˋ', 'ㄧ'])).toEqual(['ㄉㄧˋ', 'ㄧ']);
    const base = ['ㄅㄨˋ', 'ㄉㄤˋ'];
    applySandhi('不當', base);
    expect(base).toEqual(['ㄅㄨˋ', 'ㄉㄤˋ']);
  });

  it('連續兩個字都要變的時候，看的是後一個字的本調', () => {
    expect(applySandhi('一不', ['ㄧ', 'ㄅㄨˋ'])).toEqual(['ㄧˊ', 'ㄅㄨˋ']);
  });
});

describe('書裡實際顯示的讀音', () => {
  it('annotate 仍然回傳本調（資料和辭典查證用），顯示用的才變調', () => {
    const raw = allRaw.find((r) => r.includes('終不作惡'));
    expect(annotate(raw, zhuyin)).toContain('ㄅㄨˋ');
    expect(annotateForDisplay(raw, zhuyin)).toHaveLength([...raw].length);
    expect(shown('終不作惡')).toBe('ㄓㄨㄥ ㄅㄨˊ ㄗㄨㄛˋ ㄜˋ');
  });

  it('「一」「不」照變調顯示；清單的項次「一、」和「一者」讀本調', () => {
    expect(shown('一切')).toBe('ㄧˊ ㄑㄧㄝˋ');
    expect(shown('一時')).toBe('ㄧˋ ㄕˊ');
    expect(shown('一法')).toBe('ㄧˋ ㄈㄚˇ');
    expect(shown('同一志樂')).toBe('ㄊㄨㄥˊ ㄧˊ ㄓˋ ㄧㄠˋ');
    expect(shown('一者')).toBe('ㄧ ㄓㄜˇ');
    for (const raw of allRaw.filter((r) => r.startsWith('一、'))) expect(annotateForDisplay(raw, zhuyin)[0], raw).toBe('ㄧ');
    expect(shown('不可')).toBe('ㄅㄨˋ ㄎㄜˇ');
    expect(shown('十八不共')).toBe('ㄕˊ ㄅㄚ ㄅㄨˊ ㄍㄨㄥˋ');
  });

  // 不讀辭典列的第一個讀音的每一處
  const judged = {
    諸相: 'ㄓㄨ ㄒㄧㄤˋ', 隱密藏相: 'ㄧㄣˇ ㄇㄧˋ ㄘㄤˊ ㄒㄧㄤˋ', 梵音聲相: 'ㄈㄢˋ ㄧㄣ ㄕㄥ ㄒㄧㄤˋ', 身相: 'ㄕㄣ ㄒㄧㄤˋ', 相好: 'ㄒㄧㄤˋ ㄏㄠˇ',
    增長: 'ㄗㄥ ㄓㄤˇ', 生長: 'ㄕㄥ ㄓㄤˇ',
    快樂: 'ㄎㄨㄞˋ ㄌㄜˋ', 安樂: 'ㄢ ㄌㄜˋ', 無為樂: 'ㄨˊ ㄨㄟˊ ㄌㄜˋ',
    意樂: 'ㄧˋ ㄧㄠˋ', 愛樂: 'ㄞˋ ㄧㄠˋ', 志樂: 'ㄓˋ ㄧㄠˋ',
    諸難: 'ㄓㄨ ㄋㄢˋ', 處眾無畏: 'ㄔㄨˇ ㄓㄨㄥˋ ㄨˊ ㄨㄟˋ',
    間雜: 'ㄐㄧㄢˋ ㄗㄚˊ', 離間語: 'ㄌㄧˊ ㄐㄧㄢˋ ㄩˇ',
    佛法藏: 'ㄈㄛˊ ㄈㄚˇ ㄗㄤˋ',
    邪行: 'ㄒㄧㄝˊ ㄒㄧㄥˋ', 梵行: 'ㄈㄢˋ ㄒㄧㄥˋ', 法行: 'ㄈㄚˇ ㄒㄧㄥˋ', 諸菩薩行: 'ㄓㄨ ㄆㄨˊ ㄙㄚˋ ㄒㄧㄥˋ',
    優鉢華香: 'ㄧㄡ ㄅㄛ ㄏㄨㄚ ㄒㄧㄤ', 沮壞: 'ㄐㄩˇ ㄏㄨㄞˋ',
    阿耨多羅三藐三菩提: 'ㄚ ㄋㄡˋ ㄉㄨㄛ ㄌㄨㄛˊ ㄙㄢ ㄇㄧㄠˇ ㄙㄢ ㄆㄨˊ ㄊㄧˊ', 阿修羅: 'ㄚ ㄒㄧㄡ ㄌㄨㄛˊ',
    供養: 'ㄍㄨㄥˋ ㄧㄤˇ', // 養讀三聲，書的主人 2026-12-26 定的
  };
  it('人工判斷的二十七個詞', () => {
    for (const [phrase, want] of Object.entries(judged)) expect(shown(phrase), phrase).toBe(want);
    expect(Object.keys(zhuyin.phrases)).toHaveLength(Object.keys(judged).length);
  });

  it('照第一個讀音、但容易想成別的音的幾處', () => {
    expect(shown('敬養')).toBe('ㄐㄧㄥˋ ㄧㄤˇ');
    expect(shown('壽命長遠')).toBe('ㄕㄡˋ ㄇㄧㄥˋ ㄔㄤˊ ㄩㄢˇ');
    expect(shown('長壽無夭')).toBe('ㄔㄤˊ ㄕㄡˋ ㄨˊ ㄧㄠ'); // 《簡編本》「夭」只有ㄧㄠ
    expect(shown('寢覺')).toBe('ㄑㄧㄣˇ ㄐㄩㄝˊ'); // 睡著和醒來；覺是醒，不是睡覺的覺
    expect(shown('蘊、處、界').replace(/ +/g, ' ')).toBe('ㄩㄣˋ ㄔㄨˋ ㄐㄧㄝˋ');
    expect(shown('四念處')).toBe('ㄙˋ ㄋㄧㄢˋ ㄔㄨˋ');
    expect(shown('不更惡道')).toBe('ㄅㄨˋ ㄍㄥ ㄜˋ ㄉㄠˋ'); // 更是「經歷」
    expect(shown('邪倒')).toBe('ㄒㄧㄝˊ ㄉㄠˇ'); // 和「顛倒」的倒一樣
    expect(shown('為非人之所守護')).toBe('ㄨㄟˊ ㄈㄟ ㄖㄣˊ ㄓ ㄙㄨㄛˇ ㄕㄡˇ ㄏㄨˋ');
    expect(shown('而行施')).toBe('ㄦˊ ㄒㄧㄥˊ ㄕ');
    expect(shown('信受奉行')).toBe('ㄒㄧㄣˋ ㄕㄡˋ ㄈㄥˋ ㄒㄧㄥˊ');
    expect(shown('不與取')).toBe('ㄅㄨˋ ㄩˇ ㄑㄩˇ');
    expect(shown('調順')).toBe('ㄊㄧㄠˊ ㄕㄨㄣˋ');
    expect(shown('母及妻子')).toBe('ㄇㄨˇ ㄐㄧˊ ㄑㄧ ㄗˇ'); // 經文不標輕聲
  });
});
