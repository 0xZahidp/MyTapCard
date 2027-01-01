/** Apps remember preview pictures for a long time, so a changed card gets a new address. */
export const shareImagePath = (card: { username: string | null; updated_at: string }) =>
  `/api/share-image/${card.username}?v=${new Date(card.updated_at).getTime()}`;
