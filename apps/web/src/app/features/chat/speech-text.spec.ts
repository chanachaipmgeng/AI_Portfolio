import { speakableText, speechChunks } from './speech-text';

describe('speakableText', () => {
  it('drops markdown marks a voice should not read', () => {
    const md = '### 1. Sync\n\n* **PostgreSQL** is the `SoT`.\n- See [runbook](https://x.y/z).\n\n```py\nprint(1)\n```';
    expect(speakableText(md)).toBe('Sync\nPostgreSQL is the SoT.\nSee runbook.');
  });

  it('keeps Thai text and collapses whitespace', () => {
    expect(speakableText('ระบบ   ใช้  Redis\n\n\nเพื่อ cache')).toBe('ระบบ ใช้ Redis\nเพื่อ cache');
  });

  it('does not speak citation labels or footnote marks', () => {
    expect(
      speakableText('ดึงบริบทจากกราฟ (โปรเจกต์: AI Portfolio GraphRAG Platform) [2] แล้วตอบ'),
    ).toBe('ดึงบริบทจากกราฟ แล้วตอบ');
    expect(speakableText('Uses Neo4j (Skill: Neo4j) for vectors.')).toBe('Uses Neo4j for vectors.');
  });
});

describe('speechChunks', () => {
  it('splits on sentence punctuation and merges short sentences up to the limit', () => {
    const text = 'One. Two. Three.';
    expect(speechChunks(text, 9)).toEqual(['One. Two.', 'Three.']);
  });

  it('splits Thai prose (no punctuation) on whitespace near the limit', () => {
    const words = Array.from({ length: 40 }, (_, i) => `คำที่${i}`).join(' ');
    const chunks = speechChunks(words, 60);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(60);
    }
    expect(chunks.join(' ')).toBe(words);
  });

  it('treats line breaks as boundaries', () => {
    expect(speechChunks('หัวข้อแรก\nหัวข้อสอง', 12)).toEqual(['หัวข้อแรก', 'หัวข้อสอง']);
  });

  it('stops at the total budget on a chunk boundary', () => {
    const chunks = speechChunks('aaaa. bbbb. cccc. dddd.', 5, 12);
    expect(chunks).toEqual(['aaaa.', 'bbbb.']);
  });

  it('returns nothing for blank input', () => {
    expect(speechChunks('   ')).toEqual([]);
  });
});
