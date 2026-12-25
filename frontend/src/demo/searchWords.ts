// Word search of the demo: the same table and rule as the backend's SearchWords.java
// (mockApi.test.ts compares them).
const GENTLE = ['예민', '진정', '약산성']

export const SAME_MEANING: Record<string, string[]> = {
  세안제: ['클렌징'],
  세안: ['클렌징'],
  세수: ['클렌징'],
  클렌저: ['클렌징'],
  폼클렌징: ['클렌징'],
  클렌징폼: ['클렌징'],
  민감: GENTLE,
  민감한: GENTLE,
  민감성: GENTLE,
  예민한: GENTLE,
  순한: GENTLE,
  자극없는: GENTLE,
  저자극: GENTLE,
  건성: ['건조', '수분', '보습'],
  지성: ['번들거림'],
  여드름: ['트러블'],
  스킨: ['토너'],
  에센스: ['세럼'],
  앰플: ['세럼'],
  수분크림: ['수분 크림'],
  썬크림: ['선크림'],
  선블록: ['선크림'],
  자외선차단제: ['선크림'],
  마스크시트: ['시트 마스크'],
  팩: ['마스크'],
  립스틱: ['립 틴트'],
  립틴트: ['립 틴트'],
  파데: ['파운데이션'],
  바디클렌저: ['바디워시'],
  손크림: ['핸드크림'],
  핸드크림세트: ['핸드크림'],
  선물: ['세트'],
  선물세트: ['세트'],
  남자: ['남성'],
  아이: ['키즈', '어린이'],
  아기: ['키즈', '어린이'],
}

/** Say nothing about a product, so they never empty a result on their own. */
export const FILLER = ['피부', '피부용', '추천', '제품', '상품', '화장품', '딸', '엄마', '아내', '친구']

const wordsOf = (keyword: string) => keyword.toLowerCase().split(/\s+/).filter(Boolean)

/**
 * How well a product fits, or 0 when a word is missing. `texts` starts with the name, which
 * counts more than the rest; a word itself counts more than one of the same meaning. A single
 * letter hides inside unrelated words, so with one of those only the whole phrase counts.
 */
export function matchScore(keyword: string, texts: string[]): number {
  const words = wordsOf(keyword)
  const telling = words.filter((word) => !FILLER.includes(word))
  const [name, ...rest] = texts.map((text) => text.toLowerCase())
  const used = telling.length > 0 ? telling : words
  if (used.some((word) => word.length === 1 && !Object.hasOwn(SAME_MEANING, word))) {
    const phrase = keyword.trim().toLowerCase()
    return name.includes(phrase) ? 4 : rest.some((text) => text.includes(phrase)) ? 2 : 0
  }
  let total = 0
  for (const word of used) {
    const same = Object.hasOwn(SAME_MEANING, word) ? SAME_MEANING[word] : []
    if (name.includes(word)) total += 4
    else if (same.some((other) => name.includes(other))) total += 3
    else if (rest.some((text) => text.includes(word))) total += 2
    else if (same.some((other) => rest.some((text) => text.includes(other)))) total += 1
    else return 0
  }
  return total
}
