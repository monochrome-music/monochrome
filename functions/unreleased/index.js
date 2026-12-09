import { createStaticBotHandler } from '../_shared/botMeta.js';

export const onRequest = createStaticBotHandler({
    title: 'Monochrome Music | Unreleased',
    description: 'Stream unreleased music on Monochrome. Provided by Artistgrid.',
});
