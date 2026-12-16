export type EventOffer = {question: string; answer: string; points: number; slots: number};
export type PublicOffer = Omit<EventOffer, 'answer'> & {used: number; closed: boolean; joined: boolean};
export type PlaceOptions = {features?: string[]; offer?: EventOffer};

export function featureTags(input: unknown): string[] {
  if (input === undefined) return [];
  if (!Array.isArray(input) || input.length > 6 ||
      input.some(t => typeof t !== 'string' || !t.trim() || t.trim().length > 20)) {
    throw Error('특징은 각 20자 이내로 6개까지 선택해 주세요.');
  }
  return [...new Set(input.map(t => t.trim()))];
}
