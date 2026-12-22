import { describe, expect, it } from 'vitest';
import { addLine, EMPTY_LOG, logEnd } from '../src/app/log';
import { advance, CHARS_PER_SECOND, reveal } from '../src/app/typewriter';

const log = addLine(addLine(addLine(EMPTY_LOG, 'description', 'x'.repeat(100)), 'echo', '> idź'), 'description', 'y'.repeat(50));
const [first, echo, second] = log.paragraphs;

describe('maszyna do pisania', () => {
  it('pisze ze stałą prędkością, a polecenie gracza pokazuje od razu', () => {
    expect(advance(log.paragraphs, 0, 100)).toBeCloseTo(CHARS_PER_SECOND / 10);
    // Koniec pierwszego akapitu: „> idź” przeskakuje w całości.
    expect(advance(log.paragraphs, 99.5, 10)).toBeGreaterThanOrEqual(echo!.start + echo!.text.length);
  });

  it('dogania tekst, gdy Bielik pisze szybciej niż maszyna', () => {
    const long = addLine(EMPTY_LOG, 'description', 'z'.repeat(2000));
    // 2000 znaków zaległości w pół sekundy: 4000 znaków na sekundę, nie 400.
    expect(advance(long.paragraphs, 0, 100)).toBeCloseTo(400);
  });

  it('nie wychodzi za koniec dziennika', () => {
    expect(advance(log.paragraphs, 0, 60_000)).toBe(logEnd(log.paragraphs));
  });

  it('staje w miejscu, w którym czeka na gracza, i stamtąd nie rusza', () => {
    expect(advance(log.paragraphs, 0, 60_000, 30)).toBe(30);
    expect(advance(log.paragraphs, 30, 1000, 30)).toBe(30);
    expect(advance(log.paragraphs, 30, 100, 130)).toBeGreaterThan(30);
  });

  it('dzieli akapit na widoczną część i niewidoczną resztę', () => {
    expect(reveal(first!, 40, false)).toEqual({ shown: 'x'.repeat(40), rest: 'x'.repeat(60), caret: true });
    expect(reveal(second!, 40, true)).toEqual({ shown: '', rest: 'y'.repeat(50), caret: false });
    expect(reveal(second!, logEnd(log.paragraphs), true)).toEqual({ shown: 'y'.repeat(50), rest: '', caret: true });
  });
});
