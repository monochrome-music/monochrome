import { createStaticBotHandler } from '../_shared/botMeta.js';

export const onRequest = createStaticBotHandler({
    title: 'Monochrome Music | About',
    description: 'A minimalist music streaming application',
});
