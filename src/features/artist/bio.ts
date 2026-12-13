const WIMP_LINK = /\[wimpLink \w+Id="[^"]*"\](.*?)\[\/wimpLink\]/g;
const LEGACY_LINK = /\[(artist|album|track|playlist):[^\]]*\](.*?)\[\/\1\]/g;
const DOUBLE_BRACKET = /\[\[(.*?)\|.*?\]\]/g;

export const PREVIEW_LENGTH = 200;

export const cleanBio = (text: string): string =>
    text.replace(WIMP_LINK, '$1').replace(LEGACY_LINK, '$2').replace(DOUBLE_BRACKET, '$1').trim();

export const bioPreview = (text: string): string =>
    text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH).trimEnd()}…` : text;
