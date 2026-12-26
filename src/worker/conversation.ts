import type { CatalogReply } from '../shared/catalog';

const greeting = /^(ass?alamu\s*alaikum(?: warahmatullahi wabarakatuh)?|(?:selamat )?(?:pagi|siang|sore|malam)|good (?:morning|afternoon|evening)|halo|hai|hello|hi)(?=$|[\s,.!?:;👋🙏😊🙂])/iu;
const courtesy = /^[\s,.!?:;👋🙏😊🙂]*(?:(?:kak|min|admin)(?=$|[\s,.!?:;👋🙏😊🙂])[\s,.!?:;👋🙏😊🙂]*)?/iu;
const thanks = /^(terima\s*kasih|makasih|trims|thank\s*you|thanks)(?=$|[\s,.!?:;👋🙏😊🙂])/iu;

export async function answerCustomerMessage(
  message: string,
  answer: (question: string) => Promise<CatalogReply>,
): Promise<CatalogReply> {
  const customerMessage = message.trim();
  const gratitude = thanks.exec(customerMessage)?.[0];
  if (gratitude && !customerMessage.slice(gratitude.length).replace(courtesy, '')) {
    return { text: /^thank/iu.test(gratitude) ? 'You’re welcome!' : 'Sama-sama!' };
  }

  const opening = greeting.exec(customerMessage)?.[0];
  if (!opening) return answer(customerMessage);

  const salutation = opening.toLowerCase();
  let response = 'Halo!';
  if (salutation.startsWith('as')) response = 'Waalaikumsalam!';
  if (/^(?:selamat )?(?:pagi|siang|sore|malam)$/u.test(salutation)) response = `Selamat ${salutation.replace(/^selamat /u, '')}!`;
  if (salutation.startsWith('good ')) response = `${salutation[0].toUpperCase()}${salutation.slice(1)}!`;
  if (salutation === 'hi' || salutation === 'hello') response = 'Hello!';

  const question = customerMessage.slice(opening.length).replace(courtesy, '');
  if (!question) {
    const offer = /^(?:good |hi$|hello$)/u.test(salutation) ? 'How can I help?' : 'Ada yang bisa saya bantu?';
    return { text: `${response} ${offer}` };
  }

  const reply = await answer(question);
  return { ...reply, text: `${response} ${reply.text}` };
}
