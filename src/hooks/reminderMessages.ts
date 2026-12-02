const messages: Record<string, { title: string; body: string }> = {
  vi: {
    title: 'Thú cưng đang nhớ bạn 🐶',
    body: 'Vào chơi và chăm sóc bé nào!',
  },
  en: {
    title: 'Your pet misses you 🐶',
    body: 'Come play and take care of your little friend!',
  },
  ja: {
    title: 'ペットがあなたを待っています 🐶',
    body: '一緒に遊んで、お世話してあげましょう！',
  },
  ko: {
    title: '반려동물이 보고 싶어 해요 🐶',
    body: '함께 놀고 귀여운 친구를 돌봐 주세요!',
  },
  zh: {
    title: '你的宠物想你了 🐶',
    body: '快来陪它玩，照顾它吧！',
  },
  fr: {
    title: 'Tu manques à ton animal 🐶',
    body: 'Viens jouer et prendre soin de ton petit compagnon !',
  },
  es: {
    title: 'Tu mascota te echa de menos 🐶',
    body: '¡Ven a jugar y cuidar de tu pequeño amigo!',
  },
};

/** Use the primary device language, falling back to English. */
export const getReminderMessage = (languageCode?: string) =>
  messages[languageCode?.toLowerCase().split(/[-_]/)[0] ?? 'en'] ?? messages.en;
