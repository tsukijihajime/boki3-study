import { describe, it, expect } from 'vitest'
import { validateGlossary, groupByGojuon, searchTerms, type Term } from '../src/lib/glossary'

const mk = (o: Partial<Term> & { id: string; term: string; reading: string }): Term => ({
  category: 'basic',
  definition: 'テスト用の説明です。',
  reviewed: false,
  ...o,
})

const chapters = new Set(['ch-a'])
const accounts = ['架空預金']
const base = (): Term[] => [
  mk({ id: 'fake-deposit', term: '架空預金', reading: 'かくうよきん', category: 'asset', side: 'debit' }),
  mk({ id: 'fake-word', term: '架空語', reading: 'かくうご', related: ['架空預金'], chapter: 'ch-a', note: '注記', example: '例' }),
]
const run = (terms: unknown[]) => validateGlossary({ terms }, chapters, accounts)

describe('validateGlossary', () => {
  it('正常なデータは通る', () => {
    expect(run(base())).toEqual([])
  })
  it('ルート形式が違う', () => {
    expect(validateGlossary([], chapters, accounts)).toHaveLength(1)
    expect(validateGlossary({}, chapters, accounts)).toHaveLength(1)
  })
  it('id の形式と重複', () => {
    const t = base()
    t[1].id = 'Bad_Id'
    expect(run(t).join()).toContain('kebab')
    t[1].id = 'fake-deposit'
    expect(run(t).join()).toContain('重複')
  })
  it('term の空と重複', () => {
    const t = base()
    t[1].term = ''
    expect(run(t).join()).toContain('term が空')
    t[1].term = '架空預金'
    expect(run(t).join()).toContain('term が重複')
  })
  it('reading はひらがなのみ', () => {
    const t = base()
    t[1].reading = 'カクウゴ'
    expect(run(t).join()).toContain('reading はひらがな')
    t[1].reading = 'かくう・ごー'
    expect(run(t)).toEqual([])
    t[1].reading = ''
    expect(run(t).join()).toContain('reading が空')
  })
  it('reading が ー・ だけ、または ゐ ゑ ゔ を含む場合', () => {
    const t = base()
    t[1].reading = 'ー・'
    expect(run(t).join()).toContain('reading')
    t[1].reading = 'ゐゑゔ'
    expect(run(t)).toEqual([])
  })
  it('空白のみの term/definition/example/note を弾く', () => {
    const t = base()
    t[1].term = '  '
    expect(run(t).join()).toContain('term が空')
    t[1].term = '架空語'
    t[1].definition = ' \u3000 '
    t[1].example = ' '
    t[1].note = '  '
    const e = run(t).join()
    expect(e).toContain('definition')
    expect(e).toContain('example')
    expect(e).toContain('note')
  })
  it('related の重複', () => {
    const t = base()
    t[1].related = ['架空預金', '架空預金']
    expect(run(t).join()).toContain('重複')
  })
  it('category が許容値でない', () => {
    const t = base()
    ;(t[1] as any).category = 'xxx'
    expect(run(t).join()).toContain('category')
  })
  it('definition の長さ', () => {
    const t = base()
    t[1].definition = ''
    expect(run(t).join()).toContain('definition')
    t[1].definition = 'あ'.repeat(401)
    expect(run(t).join()).toContain('definition')
    t[1].definition = 'あ'.repeat(400)
    expect(run(t)).toEqual([])
  })
  it('example の長さ', () => {
    const t = base()
    t[1].example = ''
    expect(run(t).join()).toContain('example')
    t[1].example = 'あ'.repeat(201)
    expect(run(t).join()).toContain('example')
  })
  it('side の値', () => {
    const t = base()
    ;(t[1] as any).side = 'left'
    expect(run(t).join()).toContain('side')
  })
  it('related の参照切れと自己参照', () => {
    const t = base()
    t[1].related = ['存在しない語']
    expect(run(t).join()).toContain('存在しない')
    t[1].related = ['架空語']
    expect(run(t).join()).toContain('自分自身')
  })
  it('chapter が無い', () => {
    const t = base()
    t[1].chapter = 'zzz'
    expect(run(t).join()).toContain('chapter')
  })
  it('note と reviewed の型', () => {
    const t = base()
    ;(t[1] as any).note = 1
    ;(t[1] as any).reviewed = 'yes'
    const e = run(t).join()
    expect(e).toContain('note')
    expect(e).toContain('reviewed')
  })
  it('現金過不足・損益は side なし・要素外の分類でもよい（特殊科目）', () => {
    const special = (term: string, reading: string, id: string) => ({
      id,
      term,
      reading,
      category: 'transaction',
      definition: '特殊な勘定科目の説明です。',
      reviewed: false,
    })
    const terms = [special('現金過不足', 'げんきんかぶそくきん', 'genkin-kabusoku'), special('損益', 'そんえき', 'sonneki')]
    expect(validateGlossary({ terms }, chapters, ['現金過不足', '損益'])).toEqual([])
  })
  it('勘定科目の未収録', () => {
    expect(validateGlossary({ terms: [base()[1]] }, chapters, accounts)).toContain('勘定科目が用語集に未収録: 架空預金')
  })
  it('勘定科目は分類と side が必要', () => {
    const t = base()
    t[0].category = 'basic'
    delete t[0].side
    const e = run(t).join()
    expect(e).toContain('category')
    expect(e).toContain('side が必要')
  })
  it('エラーは 用語「名前」: 形式', () => {
    const t = base()
    t[1].reading = ''
    expect(run(t)[0]).toMatch(/^用語「架空語」: /)
    expect(run([{}])[0]).toMatch(/^terms\[0\]: /)
  })
})

describe('groupByGojuon', () => {
  it('濁音・半濁音・小書き・長音を正規化し、あ〜わ順に並べる', () => {
    const terms = [
      mk({ id: 'a', term: 'A', reading: 'ぱん' }),
      mk({ id: 'b', term: 'B', reading: 'がく' }),
      mk({ id: 'c', term: 'C', reading: 'っつ' }),
      mk({ id: 'd', term: 'D', reading: 'ゃま' }),
      mk({ id: 'e', term: 'E', reading: 'ーあい' }),
      mk({ id: 'f', term: 'F', reading: 'んを' }),
      mk({ id: 'g', term: 'G', reading: 'かい' }),
    ]
    const g = groupByGojuon(terms)
    expect(g.map((x) => x.label)).toEqual(['あ', 'か', 'た', 'は', 'や', 'わ'])
    const by = (l: string) => g.find((x) => x.label === l)!.terms.map((t) => t.term)
    expect(by('か')).toEqual(['G', 'B']) // かい < がく
    expect(by('た')).toEqual(['C'])
    expect(by('は')).toEqual(['A'])
    expect(by('や')).toEqual(['D'])
    expect(by('あ')).toEqual(['E'])
    expect(by('わ')).toEqual(['F'])
  })
  it('検証を通る読みは必ずどこかの行に分類される', () => {
    const chars = Array.from({ length: 0x3096 - 0x3041 + 1 }, (_, i) => String.fromCharCode(0x3041 + i))
    const terms = chars.map((c, i) => mk({ id: `c${i}`, term: `T${i}`, reading: c }))
    const total = groupByGojuon(terms).reduce((n, g) => n + g.terms.length, 0)
    expect(total).toBe(terms.length)
    expect(groupByGojuon([mk({ id: 'w', term: 'W', reading: 'ゐ' })])[0].label).toBe('わ')
  })
  it('空なら空配列', () => {
    expect(groupByGojuon([])).toEqual([])
  })
})

describe('searchTerms', () => {
  const terms = [
    mk({ id: 'x1', term: '架空預金', reading: 'かくうよきん', category: 'asset', definition: 'ダミーの説明A' }),
    mk({ id: 'x2', term: '架空費', reading: 'かくうひ', category: 'expense', definition: '別の説明B', example: 'ＡＢＣ 100' }),
  ]
  it('クエリ空なら全件', () => {
    expect(searchTerms(terms, '')).toHaveLength(2)
    expect(searchTerms(terms, '   ')).toHaveLength(2)
  })
  it('カタカナとひらがなを同一視', () => {
    expect(searchTerms(terms, 'カクウヨキン').map((t) => t.id)).toEqual(['x1'])
    expect(searchTerms(terms, 'だみー')).toHaveLength(1)
  })
  it('NFKC と大文字小文字', () => {
    expect(searchTerms(terms, 'abc').map((t) => t.id)).toEqual(['x2'])
  })
  it('空白区切りは AND', () => {
    expect(searchTerms(terms, '架空 説明A').map((t) => t.id)).toEqual(['x1'])
    expect(searchTerms(terms, '架空 存在しない')).toEqual([])
  })
  it('分類で絞り込み', () => {
    expect(searchTerms(terms, '架空', 'expense').map((t) => t.id)).toEqual(['x2'])
    expect(searchTerms(terms, '架空', 'all')).toHaveLength(2)
  })
})
