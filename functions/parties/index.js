import { createStaticBotHandler } from '../_shared/botMeta.js';

export const onRequest = createStaticBotHandler({
    title: 'Monochrome Music | Listening Parties',
    description: 'Listen to music with your friends',
});
